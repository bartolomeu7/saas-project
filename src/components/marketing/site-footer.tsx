import Link from "next/link";
import { Logo } from "@/components/shared/logo";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { siteConfig } from "@/config/site";
import { SUPPORT_EMAIL } from "@/config/support";
import { MARKETING_PHOTOS } from "@/config/marketing-photos";

interface FooterLink {
  label: string;
  href: string;
}

interface FooterColumn {
  title: string;
  links: FooterLink[];
}

/**
 * Todos os links do rodapé têm destino real. Operação (Nexora Group) e canal de contato são os definidos pelo dono; nenhum
 * nome ou CPF de pessoa aparece no site, e CNPJ e endereço entram quando existirem (nunca texto inventado).
 */
const COLUMNS: FooterColumn[] = [
  {
    title: "Produto",
    links: [
      { label: "Recursos", href: "/recursos" },
      { label: "Produto", href: "/produto" },
      { label: "Para quem é", href: "/para-quem-e" },
      { label: "Preços", href: "/precos" },
      { label: "Dúvidas", href: "/duvidas" },
      { label: "Conteúdo", href: "/blog" },
    ],
  },
  {
    title: "Conta",
    links: [
      { label: "Entrar", href: siteConfig.links.login },
      { label: "Criar conta", href: siteConfig.links.register },
    ],
  },
  {
    title: "Legal",
    links: [
      { label: "Termos de Uso", href: "/termos-de-uso" },
      { label: "Política de Privacidade", href: "/politica-de-privacidade" },
      { label: "Política de Reembolso", href: "/politica-de-reembolso" },
      { label: "Direitos do Titular (LGPD)", href: "/direitos-do-titular" },
    ],
  },
];

/**
 * Identificação da versão publicada: os 7 primeiros caracteres do commit do deploy (variável de sistema da
 * Vercel). Serve para saber, em qualquer aparelho, qual versão está sendo vista. Fora da Vercel (ou com a
 * variável desligada) nada é exibido.
 */
const BUILD_SHA = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7);
// A modelo das fotos é gerada por IA: o rodapé avisa assim que houver foto publicada.
const HAS_PHOTOS = Object.keys(MARKETING_PHOTOS).length > 0;

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="container flex flex-col gap-10 py-12 sm:py-14">
        <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 lg:grid-cols-[1.6fr_1fr_1fr_1fr]">
          <div className="col-span-2 flex flex-col gap-4 sm:col-span-3 lg:col-span-1">
            <span className="inline-flex items-center gap-2 font-semibold tracking-tight text-foreground">
              <Logo iconSize={22} />
            </span>
            <p className="max-w-[300px] text-sm leading-6 text-muted-foreground">
              Gestão simples para pequenas empresas: vendas, caixa, estoque e financeiro no mesmo lugar.
            </p>
            <Link
              href={siteConfig.links.register}
              className={cn(buttonVariants({ size: "sm" }), "w-fit")}
            >
              Criar conta
            </Link>
          </div>

          {COLUMNS.map((column) => (
            <nav key={column.title} aria-label={column.title} className="flex flex-col gap-3">
              <p className="text-sm font-semibold text-foreground">{column.title}</p>
              <ul className="flex flex-col gap-2">
                {column.links.map((link) => (
                  <li key={link.label}>
                    <Link
                      href={link.href}
                      className="inline-block rounded text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        <p className="text-xs text-muted-foreground">
          Prime Ges é operado pela Nexora Group
          {SUPPORT_EMAIL && (
            <>
              {" · "}
              <a href={`mailto:${SUPPORT_EMAIL}`} className="underline underline-offset-4 hover:text-foreground">
                {SUPPORT_EMAIL}
              </a>
            </>
          )}
        </p>

        <p className="border-t border-border pt-6 text-xs text-muted-foreground">
          © {new Date().getFullYear()} {siteConfig.name}
          {BUILD_SHA && (
            <span data-build-sha={BUILD_SHA}>
              {" · versão "}
              {BUILD_SHA}
            </span>
          )}
          {HAS_PHOTOS && " · Imagens ilustrativas geradas por inteligência artificial."}
        </p>
      </div>
    </footer>
  );
}
