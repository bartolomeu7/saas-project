/**
 * Breadcrumb da área autenticada (/app), derivado da rota — mesmo padrão do header do admin (`ADMIN_ROUTE_LABELS`).
 *
 * Função pura (sem React nem aliases) para poder ser testada em Node. Regras:
 * - o primeiro item é o módulo do menu lateral (rótulo vem de `nav-items.ts`, nunca duplicado aqui);
 * - segmentos conhecidos (novo, editar, categorias…) têm rótulo fixo; qualquer outro segmento é um identificador
 *   dinâmico e vira "Detalhes" — nunca exibimos o id na tela;
 * - um item só é link se o caminho acumulado for uma página que existe (`APP_ROUTE_PATTERNS`); caso contrário é
 *   texto, para o breadcrumb nunca apontar para um 404. O teste `app-breadcrumbs.test.mjs` confere a lista com o
 *   sistema de arquivos.
 */

export interface BreadcrumbModule {
  label: string;
  href: string;
}

export interface AppCrumb {
  label: string;
  /** Presente só quando o item é um link válido; o último item (página atual) nunca tem href. */
  href?: string;
}

/** Páginas existentes em `src/app/(app)/app`, com `[id]` no lugar dos identificadores. */
export const APP_ROUTE_PATTERNS: readonly string[] = [
  "/app",
  "/app/agenda",
  "/app/agenda/imprimir",
  "/app/agenda/pedidos",
  "/app/assinatura",
  "/app/assinatura/checkout/[id]",
  "/app/assinatura/historico",
  "/app/assinatura/pagamento/[id]",
  "/app/assinatura/planos",
  "/app/caixa",
  "/app/chat",
  "/app/clientes",
  "/app/clientes/[id]",
  "/app/clientes/[id]/editar",
  "/app/clientes/aniversariantes",
  "/app/clientes/importar",
  "/app/clientes/novo",
  "/app/clientes/ranking",
  "/app/clientes/sorteio",
  "/app/clientes/sorteio/[id]",
  "/app/compras",
  "/app/compras/[id]",
  "/app/compras/nova",
  "/app/configuracoes",
  "/app/configuracoes/aparencia",
  "/app/configuracoes/anamnese",
  "/app/configuracoes/aplicativo",
  "/app/configuracoes/empresa",
  "/app/configuracoes/agendamento-online",
  "/app/configuracoes/catalogo",
  "/app/configuracoes/mensagens",
  "/app/configuracoes/perfil",
  "/app/configuracoes/seguranca",
  "/app/equipe",
  "/app/equipe/[id]",
  "/app/estoque",
  "/app/fidelidade",
  "/app/financeiro",
  "/app/financeiro/extrato/[id]",
  "/app/fornecedores",
  "/app/fornecedores/[id]",
  "/app/fornecedores/novo",
  "/app/pedidos",
  "/app/produtos",
  "/app/orcamentos",
  "/app/orcamentos/[id]",
  "/app/orcamentos/[id]/editar",
  "/app/orcamentos/novo",
  "/app/produtos/[id]",
  "/app/produtos/[id]/editar",
  "/app/produtos/categorias",
  "/app/produtos/categorias/[id]/editar",
  "/app/produtos/categorias/nova",
  "/app/produtos/novo",
  "/app/relatorios",
  "/app/rh",
  "/app/rh/[id]",
  "/app/rh/[id]/editar",
  "/app/rh/configuracoes",
  "/app/rh/novo",
  "/app/rh/folha-lote",
  "/app/rh/pagamentos",
  "/app/rh/pagamentos/[id]",
  "/app/servicos",
  "/app/servicos/[id]",
  "/app/servicos/[id]/editar",
  "/app/servicos/categorias",
  "/app/servicos/categorias/[id]/editar",
  "/app/servicos/categorias/nova",
  "/app/servicos/novo",
  "/app/servicos/pacotes",
  "/app/vendas",
  "/app/vendas/[id]",
  "/app/vendas/nova",
];

const SEGMENT_LABELS: Record<string, string> = {
  novo: "Novo",
  nova: "Nova",
  editar: "Editar",
  categorias: "Categorias",
  pacotes: "Pacotes",
  pedidos: "Pedidos online",
  "agendamento-online": "Agendamento online",
  catalogo: "Catálogo online",
  importar: "Importar",
  anamnese: "Anamnese",
  ranking: "Ranking",
  aniversariantes: "Aniversariantes",
  extrato: "Extrato",
  sorteio: "Sorteio",
  historico: "Histórico",
  planos: "Planos",
  pagamento: "Pagamento",
  checkout: "Finalizar assinatura",
  perfil: "Perfil",
  seguranca: "Segurança",
  aparencia: "Aparência",
  aplicativo: "Aplicativo",
  imprimir: "Imprimir",
  empresa: "Empresa",
  pagamentos: "Pagamentos",
  "folha-lote": "Folha em lote",
  configuracoes: "Configurações",
  mensagens: "Mensagens",
};

const DYNAMIC_LABEL = "Detalhes";

function patternMatches(pattern: string, path: string): boolean {
  const p = pattern.split("/");
  const s = path.split("/");
  return p.length === s.length && p.every((part, i) => part === "[id]" || part === s[i]);
}

export function isKnownAppRoute(path: string): boolean {
  return APP_ROUTE_PATTERNS.some((pattern) => patternMatches(pattern, path));
}

/** Retorna [] quando a rota não pertence a nenhum módulo do menu (o header então não mostra breadcrumb). */
export function buildAppBreadcrumbs(pathname: string, modules: readonly BreadcrumbModule[]): AppCrumb[] {
  const path = pathname.replace(/\/+$/, "") || "/";

  const root = modules.find((m) => m.href === "/app");
  if (path === "/app") return root ? [{ label: root.label }] : [];

  // Módulo = maior prefixo do menu que contém a rota (exceto o próprio "/app").
  const owner = modules
    .filter((m) => m.href !== "/app" && (path === m.href || path.startsWith(`${m.href}/`)))
    .sort((a, b) => b.href.length - a.href.length)[0];
  if (!owner) return [];

  const crumbs: AppCrumb[] = [{ label: owner.label, href: owner.href }];
  const rest = path.slice(owner.href.length).split("/").filter(Boolean);

  let acc = owner.href;
  for (const segment of rest) {
    acc = `${acc}/${segment}`;
    crumbs.push({ label: SEGMENT_LABELS[segment] ?? DYNAMIC_LABEL, href: isKnownAppRoute(acc) ? acc : undefined });
  }

  // A página atual não é link.
  const last = crumbs[crumbs.length - 1];
  if (last) delete last.href;
  return crumbs;
}
