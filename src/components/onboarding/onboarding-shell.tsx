import type { ReactNode } from "react";
import { siteConfig } from "@/config/site";

export function OnboardingShell({ step, title, description, children }: { step: 1 | 2 | 3; title: string; description: string; children: ReactNode }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-4 py-10 sm:px-6">
      <div className="w-full max-w-xl">
        <p className="mb-6 text-center text-lg font-semibold tracking-tight">{siteConfig.name}</p>
        <div className="rounded-lg border border-border bg-card p-5 shadow-sm sm:p-6">
          <div className="mb-5 flex flex-col gap-1">
            <p className="text-xs text-muted-foreground">Passo {step} de 3</p>
            <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
            <p className="text-sm text-muted-foreground">{description}</p>
          </div>
          {children}
        </div>
      </div>
    </main>
  );
}
