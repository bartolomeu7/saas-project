import type { Metadata } from "next";
import Link from "next/link";
import { CustomerImport } from "@/components/app/customer-import";

export const metadata: Metadata = {
  title: "Importar clientes",
};

export default function ImportCustomersPage() {
  return (
    <div className="flex flex-col gap-6 px-4 py-6 sm:px-6">
      <div>
        <Link href="/app/clientes" className="text-sm text-muted-foreground underline-offset-4 hover:underline">
          ← Voltar para Clientes
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">Importar clientes</h1>
        <p className="text-sm text-muted-foreground">Traga os clientes dos contatos do celular ou de uma planilha, sem digitar um por um.</p>
      </div>
      <div className="max-w-3xl">
        <CustomerImport />
      </div>
    </div>
  );
}
