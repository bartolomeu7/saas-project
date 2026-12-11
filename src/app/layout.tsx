import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Inter } from "next/font/google";
import { ogImage, siteConfig } from "@/config/site";
import "./globals.css";
import "./site.css";
import { Toaster } from "@/components/ui/sonner";
import { SiteBeacon } from "@/components/site-beacon";

const inter = Inter({ subsets: ["latin"], variable: "--font-sans" });

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  title: { default: siteConfig.name, template: `%s | ${siteConfig.name}` },
  description: siteConfig.description,
  // Padrões de compartilhamento herdados pelas páginas públicas. A imagem (public/) tem URL absoluta resolvida por
  // `metadataBase`, ou seja, pelo domínio de siteConfig.url.
  openGraph: { type: "website", siteName: siteConfig.name, locale: "pt_BR", images: [ogImage] },
  twitter: { card: "summary_large_image", images: [ogImage] },
  // Aplicativo instalável (PWA): o manifesto fica em src/app/manifest.ts. No iPhone/iPad o "Adicionar à Tela de Início"
  // usa estes metadados e o apple-icon.
  applicationName: siteConfig.name,
  appleWebApp: { capable: true, title: siteConfig.name, statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
};

// Cor da barra do navegador/sistema: o fundo escuro do produto (--background do tema escuro).
export const viewport: Viewport = {
  themeColor: "#111820",
};

export default function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <html lang="pt-BR" className={`dark ${inter.variable}`} suppressHydrationWarning>
      <body className="min-h-screen font-sans antialiased">
        {children}
        <Toaster />
        <SiteBeacon />
      </body>
    </html>
  );
}
