import { NextResponse, type NextRequest } from "next/server";
import { clerkMiddleware } from "@clerk/nextjs/server";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/types/supabase";
import { isMaintenanceExempt, isMaintenanceOn, maintenanceResponse } from "@/lib/maintenance";
import { decideMaintenance, needsRoleToDecide, retryAfterSeconds, type MaintenanceDecision, type MaintenanceRequestInfo } from "@/lib/maintenance-gate";
import { getMaintenanceState } from "@/lib/maintenance-state";
import { getSubscriptionGuardStatus } from "@/lib/billing/guard";
import { isActivePlatformAdmin, isActiveSuperAdmin } from "@/lib/admin/permissions";
import { ACCOUNT_BLOCKED_PATH } from "@/lib/auth/account-status";
import type { UserRole, UserStatus } from "@/types/profile";
import { CONSENT_REQUIRED_CODE, decideConsentGate, isConsentGatedPath } from "@/lib/legal/gate";
import { expectRead, settle, valueOrThrow } from "@/lib/auth/settled";
import { safeAfterConsentPath } from "@/lib/legal/safe-path";
import {
  isMissingFunctionError,
  middlewareSessionAction,
  parseSlotStatus,
  SESSION_LIMIT_CODE,
  SESSION_LIMIT_MESSAGE,
  SESSION_LIMIT_PATH,
  SESSION_UNVERIFIED_CODE,
  SESSION_UNVERIFIED_MESSAGE,
} from "@/lib/auth/session-gate-core";
import {
  decideTwoFactorGate,
  isTwoFactorGatedPath,
  parseTwoFactorGateStatus,
  TWO_FACTOR_PATH,
  TWO_FACTOR_REQUIRED_CODE,
  TWO_FACTOR_REQUIRED_MESSAGE,
} from "@/lib/security/two-factor/gate";
import {
  AUTH_BACKEND_MESSAGES,
  readJwtRole,
  type AuthBackendErrorCode,
} from "@/lib/auth/token-claims";

/**
 * Prefixos de rota que exigem usuário autenticado.
 */
const PROTECTED_PREFIXES = ["/app", "/admin", "/onboarding", "/acesso-sessoes", "/conta", "/blog/previa", TWO_FACTOR_PATH];

/**
 * Prefixo da área administrativa da plataforma — exige, além de
 * autenticação, profiles.role "admin" ou "super_admin" COM status "active"
 * (nunca company_members.role; ver src/lib/admin/guard.ts e permissions.ts).
 */
const ADMIN_PREFIX = "/admin";

/**
 * Seções do /admin exclusivas de super_admin (administradores e configurações
 * críticas). Admin comum é redirecionado para o dashboard do painel. É só a
 * primeira camada: as páginas e as RPCs repetem a checagem no servidor/banco.
 */
const SUPER_ADMIN_ONLY_PREFIXES = ["/admin/administrators", "/admin/settings", "/admin/maintenance"];

/**
 * Rotas de autenticação: se o usuário já está logado, não faz sentido
 * mostrar login/cadastro novamente — redireciona para /app.
 */
const AUTH_ROUTES = ["/login", "/register"];

/**
 * Prefixo isento do guard de assinatura — é justamente onde o usuário
 * paga/renova, então precisa continuar acessível mesmo com assinatura
 * expirada.
 */
const SUBSCRIPTION_EXEMPT_PREFIX = "/app/assinatura";

function isProtectedRoute(pathname: string) {
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

function isAuthRoute(pathname: string) {
  return AUTH_ROUTES.includes(pathname);
}

function requiresActiveSubscription(pathname: string) {
  return (
    (pathname === "/app" || pathname.startsWith("/app/")) &&
    pathname !== SUBSCRIPTION_EXEMPT_PREFIX &&
    !pathname.startsWith(`${SUBSCRIPTION_EXEMPT_PREFIX}/`)
  );
}

function isAdminRoute(pathname: string) {
  return pathname === ADMIN_PREFIX || pathname.startsWith(`${ADMIN_PREFIX}/`);
}

function isAppRoute(pathname: string) {
  return pathname === "/app" || pathname.startsWith("/app/");
}

function isOnboardingRoute(pathname: string) {
  return pathname === "/onboarding" || pathname.startsWith("/onboarding/");
}

function isSuperAdminOnlyRoute(pathname: string) {
  return SUPER_ADMIN_ONLY_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

/** Cliente tipado só para a RPC de consentimento (ela ainda não está no types/supabase.ts gerado). */
type ConsentRpcClient = {
  rpc(fn: "get_my_legal_consent_status"): Promise<{
    data: { complete?: unknown } | null;
    error: { message: string } | null;
  }>;
};

/** Cliente tipado só para a leitura do estado da vaga de sessão (RPC da migration 20261014000000). */
type SessionSlotRpcClient = {
  rpc(fn: "session_slot_status", args: { p_session_id: string }): Promise<{
    data: unknown;
    error: { message: string; code?: string } | null;
  }>;
};

/** Dados da requisição que importam para a manutenção programada (ver src/lib/maintenance-gate.ts). */
function maintenanceRequestInfo(request: NextRequest): MaintenanceRequestInfo {
  return {
    pathname: request.nextUrl.pathname,
    method: request.method,
    isServerAction: request.headers.has("next-action"),
    isRsc: request.headers.has("rsc") || request.nextUrl.searchParams.has("_rsc"),
  };
}

/** Resposta do site em manutenção: tela de manutenção (páginas) ou 503 em JSON (gravações, APIs, navegação interna). */
function maintenanceResponseFor(decision: MaintenanceDecision, request: NextRequest, expectedEndAt: string): NextResponse | null {
  const headers = { "cache-control": "no-store", "retry-after": String(retryAfterSeconds(expectedEndAt)) };
  if (decision.action === "deny") {
    return NextResponse.json({ error: "O sistema está em manutenção. Tente novamente em alguns minutos.", code: "MAINTENANCE" }, { status: 503, headers });
  }
  if (decision.action === "page") {
    return NextResponse.rewrite(new URL("/manutencao", request.url), { status: 503, headers });
  }
  return null;
}

/** Resposta 503 (fail closed) quando a autenticação no banco está indisponível/mal configurada. */
function authBackendUnavailable(code: AuthBackendErrorCode) {
  const message = AUTH_BACKEND_MESSAGES[code];
  return new NextResponse(
    `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Serviço indisponível</title></head><body style="font-family:system-ui,sans-serif;max-width:32rem;margin:4rem auto;padding:0 1rem"><h1>Serviço de autenticação indisponível</h1><p>${message}</p></body></html>`,
    {
      status: 503,
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
    }
  );
}

/**
 * Middleware raiz da aplicação (Clerk é a única autenticação).
 *
 * 1. Bloqueia /app, /admin e /onboarding para quem não tem sessão Clerk,
 *    redirecionando para /login.
 * 2. Evita que um usuário já autenticado veja /login ou /register.
 * 3. Em /admin e /admin/*, além de autenticado, exige profiles.role igual a
 *    "admin" ou "super_admin" — nunca company_members.role. Qualquer falha
 *    ao confirmar a role nega o acesso (fail closed).
 * 4. Guard de assinatura (/app/*, exceto /app/assinatura).
 * 5. profiles.status: conta inactive/suspended não acessa /app, /onboarding nem
 *    /admin — é redirecionada para ACCOUNT_BLOCKED_PATH (a mesma regra vale no
 *    banco: current_profile_user_id() só reconhece perfil ativo).
 * 5b. Verificação em duas etapas própria (TOTP): quem ativou precisa cumpri-la uma vez por sessão do Clerk (ver
 *    src/lib/security/two-factor/gate.ts). Páginas redirecionam para /verificacao-2fa; Server Actions/APIs recebem 403.
 * 6. Consentimento legal vigente (Termos + Política): barreira CENTRAL para páginas, Server
 *    Actions e APIs do usuário (ver src/lib/legal/gate.ts). Páginas redirecionam para
 *    /aceite-termos; Server Actions/APIs/POST recebem 403 LEGAL_CONSENT_REQUIRED. Se o banco não
 *    responder, falha FECHADO (503). Quem ainda não tem perfil (primeiro acesso) passa: o layout cria o
 *    perfil e o próprio layout/onboarding repetem a checagem.
 *
 * Os guards de role/assinatura leem o banco com o token da própria sessão
 * Clerk (Third-Party Auth do Supabase), então rodam sob as mesmas políticas
 * RLS do restante do app: profiles_select_own devolve só o perfil do
 * usuário atual, o que dá o UUID interno (profiles.user_id) e a role numa
 * única consulta.
 */
const clerkHandler = clerkMiddleware(async (auth, request) => {
  const { userId, getToken, sessionId } = await auth();
  const { pathname } = request.nextUrl;
  const isAuthenticated = Boolean(userId);

  // Manutenção programada (painel admin): estado com cache e falha aberta. Rotas que não dependem de saber quem é o usuário
  // (APIs, /conta etc.) decidem já; as do produto (/app, /admin, /onboarding) esperam a leitura do perfil mais abaixo,
  // porque o super administrador continua entrando durante a manutenção.
  const maintenance = (await getMaintenanceState()).active;
  const maintenanceInfo = maintenanceRequestInfo(request);
  if (maintenance && !needsRoleToDecide(pathname)) {
    const early = maintenanceResponseFor(decideMaintenance(maintenance, maintenanceInfo, false), request, maintenance.expectedEndAt);
    if (early) return early;
  }

  if (isProtectedRoute(pathname) && !isAuthenticated) {
    const redirectUrl = new URL("/login", request.url);
    redirectUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(redirectUrl);
  }

  if (isAuthRoute(pathname) && isAuthenticated) {
    return NextResponse.redirect(new URL("/app", request.url));
  }

  const needsAdminGuard = isAuthenticated && isAdminRoute(pathname);
  const needsSubscriptionGuard = isAuthenticated && requiresActiveSubscription(pathname);

  // profiles.status vale para TODO o produto autenticado: /app (inclusive
  // /app/assinatura), /onboarding e /admin. Uma única leitura do perfil serve
  // aos três guards (status, admin e assinatura).
  const needsStatusGuard =
    isAuthenticated && (isAppRoute(pathname) || isOnboardingRoute(pathname) || isAdminRoute(pathname));
  const needsConsentGate = isAuthenticated && isConsentGatedPath(pathname);
  // Segunda etapa própria do Prime Ges (TOTP): barreira central, como o consentimento e o limite de sessões.
  const needsTwoFactorGate = isAuthenticated && isTwoFactorGatedPath(pathname);
  const isApiRoute = pathname.startsWith("/api/");

  if (!needsStatusGuard && !needsConsentGate && !needsTwoFactorGate) {
    return NextResponse.next();
  }

  const token = await getToken();

  // Sem role=authenticated no token, o PostgREST roda como `anon`: o SELECT em
  // profiles devolve 200 vazio (RLS) e pareceria "primeiro acesso". Isso é
  // erro de configuração do Clerk, não ausência de perfil.
  if (token && readJwtRole(token) !== "authenticated") {
    return authBackendUnavailable("AUTH_ROLE_MISSING");
  }

  const supabase = createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { accessToken: async () => token }
  );

  // As quatro leituras de proteção não dependem umas das outras: são disparadas JUNTAS (antes eram quatro idas ao banco
  // em fila, e o middleware roda longe do banco). As DECISÕES abaixo continuam na mesma ordem de antes:
  // perfil (conta inativa) -> vaga de sessão -> 2FA -> admin -> consentimento -> assinatura.
  // Só se usa o resultado de vaga/2FA/consentimento quando existe perfil (como antes); sem token nada é consultado.
  const readsSlot = Boolean(token && sessionId && isConsentGatedPath(pathname));
  const readsTwoFactor = Boolean(token && sessionId && needsTwoFactorGate);
  const readsConsent = Boolean(token && needsConsentGate);

  const [profileResult, slotResult, gateResult, consentResult] = await Promise.all([
    settle(
      Promise.resolve(
        token
          ? supabase.from("profiles").select("user_id, role, status").maybeSingle()
          : { data: null, error: null }
      )
    ),
    readsSlot && sessionId
      ? settle((supabase as unknown as SessionSlotRpcClient).rpc("session_slot_status", { p_session_id: sessionId }))
      : null,
    readsTwoFactor && sessionId ? settle(supabase.rpc("two_factor_gate_status", { p_session_id: sessionId })) : null,
    readsConsent ? settle((supabase as unknown as ConsentRpcClient).rpc("get_my_legal_consent_status")) : null,
  ]);

  const { data: profile, error: profileError } = valueOrThrow(profileResult);

  // Erro do Supabase (401/5xx...) não é "sem perfil": não segue para o onboarding.
  if (profileError) {
    console.error("[middleware] leitura de profiles falhou:", profileError.message);
    return authBackendUnavailable("AUTH_RPC_FAILED");
  }

  // Conta inativa ou suspensa: sem produto e sem painel, qualquer que seja o papel.
  // Perfil inexistente = primeiro acesso (segue para o onboarding, que o cria).
  // O Clerk só prova a identidade; quem libera o acesso é profiles.status.
  // (/conta entra aqui só por causa da segunda etapa: o direito de excluir os próprios dados NÃO depende do status da conta.)
  if (profile && profile.status !== "active" && (needsStatusGuard || needsConsentGate)) {
    // APIs (billing/presença) tratam a conta inativa por conta própria (AccountInactiveError => 403).
    if (isApiRoute) return NextResponse.next();
    return NextResponse.redirect(new URL(ACCOUNT_BLOCKED_PATH, request.url));
  }

  // Manutenção em modo somente leitura ou bloqueio: só o super administrador (profiles.role) passa; o resto vê a tela de
  // manutenção (páginas) ou recebe 503 (gravações e navegação interna). Sem perfil (primeiro acesso) também é bloqueado.
  if (maintenance && needsRoleToDecide(pathname)) {
    const isSuper = Boolean(profile && isActiveSuperAdmin(profile.role as UserRole, profile.status as UserStatus));
    const blocked = maintenanceResponseFor(decideMaintenance(maintenance, maintenanceInfo, isSuper), request, maintenance.expectedEndAt);
    if (blocked) return blocked;
  }

  // Limite de sessões simultâneas (páginas, Server Actions e APIs do produto; /acesso-sessoes não é protegido por ele).
  // Aqui só se LÊ o estado da vaga (barato); a verificação completa com o Clerk acontece no layout. Sem perfil = primeiro
  // acesso (o layout cria o perfil e verifica). Falha ao ler o estado = mesma resposta 503 do restante da autenticação.
  if (profile && sessionId && isConsentGatedPath(pathname)) {
    const { data: slotRaw, error: slotError } = valueOrThrow(expectRead(slotResult, "session_slot_status"));
    if (slotError && !isMissingFunctionError(slotError)) {
      console.error("[middleware] leitura da vaga de sessão falhou:", slotError.message);
      return authBackendUnavailable("AUTH_RPC_FAILED");
    }
    if (!slotError) {
      const method = request.method.toUpperCase();
      const isPage = (method === "GET" || method === "HEAD") && !request.headers.has("next-action") && !pathname.startsWith("/api/");
      const action = middlewareSessionAction(parseSlotStatus(slotRaw), isPage);
      if (action === "redirect_limit") return NextResponse.redirect(new URL(SESSION_LIMIT_PATH, request.url));
      if (action === "deny_limit") {
        return NextResponse.json({ error: SESSION_LIMIT_MESSAGE, code: SESSION_LIMIT_CODE }, { status: 403, headers: { "cache-control": "no-store" } });
      }
      if (action === "deny_unverified") {
        return NextResponse.json({ error: SESSION_UNVERIFIED_MESSAGE, code: SESSION_UNVERIFIED_CODE }, { status: 403, headers: { "cache-control": "no-store" } });
      }
    }
  }

  // Verificação em duas etapas própria: quem ativou precisa cumpri-la uma vez por sessão do Clerk. Aqui só se LÊ o estado
  // (com o token do próprio usuário); quem grava a verificação é a Server Action, com a chave de serviço.
  if (profile && sessionId && needsTwoFactorGate) {
    const { data: gateRaw, error: gateError } = valueOrThrow(expectRead(gateResult, "two_factor_gate_status"));
    if (gateError && !isMissingFunctionError(gateError)) {
      console.error("[middleware] leitura da segunda etapa falhou:", gateError.message);
      return authBackendUnavailable("AUTH_RPC_FAILED");
    }
    if (!gateError) {
      const decision = decideTwoFactorGate({
        pathname,
        search: request.nextUrl.search,
        method: request.method,
        isServerAction: request.headers.has("next-action"),
        status: parseTwoFactorGateStatus(gateRaw),
      });
      if (decision.action === "redirect") {
        return NextResponse.redirect(new URL(`${TWO_FACTOR_PATH}?next=${encodeURIComponent(decision.from)}`, request.url));
      }
      if (decision.action === "deny") {
        return NextResponse.json(
          { error: TWO_FACTOR_REQUIRED_MESSAGE, code: TWO_FACTOR_REQUIRED_CODE },
          { status: 403, headers: { "cache-control": "no-store" } }
        );
      }
    }
  }

  if (needsAdminGuard) {
    const role = profile?.role as UserRole | undefined;
    const status = profile?.status as UserStatus | undefined;

    // Mesma regra do banco (is_platform_admin()): role admin|super_admin E status
    // active. Admin/super_admin suspenso ou inativo não entra — fail closed.
    if (!profile || !isActivePlatformAdmin(role, status)) {
      return NextResponse.redirect(new URL("/app", request.url));
    }

    // Seções exclusivas de super_admin: admin comum volta para o dashboard do painel.
    if (isSuperAdminOnlyRoute(pathname) && !isActiveSuperAdmin(role, status)) {
      return NextResponse.redirect(new URL("/admin", request.url));
    }
  }

  // Consentimento legal vigente: sem ele nenhuma ação do produto passa, por nenhum caminho HTTP.
  if (needsConsentGate && profile) {
    const { data: consent, error: consentError } = valueOrThrow(expectRead(consentResult, "get_my_legal_consent_status"));
    if (consentError) {
      console.error("[middleware] verificação de consentimento falhou:", consentError.message);
      return authBackendUnavailable("AUTH_RPC_FAILED");
    }
    const decision = decideConsentGate({
      pathname,
      search: request.nextUrl.search,
      method: request.method,
      isServerAction: request.headers.has("next-action"),
      complete: consent?.complete,
    });
    if (decision.action === "redirect") {
      const target = `/aceite-termos?next=${encodeURIComponent(safeAfterConsentPath(decision.from))}`;
      return NextResponse.redirect(new URL(target, request.url));
    }
    if (decision.action === "deny") {
      return NextResponse.json(
        { error: "Aceite os Termos de Uso e a Política de Privacidade vigentes para continuar.", code: CONSENT_REQUIRED_CODE },
        { status: 403, headers: { "cache-control": "no-store" } }
      );
    }
  }

  // Sem perfil ainda = primeiro acesso: o onboarding cria perfil e empresa.
  if (needsSubscriptionGuard && profile) {
    const { hasCompany, isActive } = await getSubscriptionGuardStatus(supabase, profile.user_id);
    if (hasCompany && !isActive) {
      return NextResponse.redirect(new URL("/app/assinatura", request.url));
    }
  }

  return NextResponse.next();
});

/** Porta de entrada: o modo manutenção (MAINTENANCE_MODE=1) responde antes de qualquer outra coisa. */
export const middleware: typeof clerkHandler = (request, event) => {
  if (isMaintenanceOn(process.env.MAINTENANCE_MODE) && !isMaintenanceExempt(request.nextUrl.pathname)) {
    const res = maintenanceResponse();
    return new NextResponse(res.body, { status: res.status, headers: res.headers });
  }
  return clerkHandler(request, event);
};

export const config = {
  matcher: [
    /*
     * Roda em todas as rotas, exceto:
     * - arquivos estáticos e de imagem
     * - favicon
     */
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
