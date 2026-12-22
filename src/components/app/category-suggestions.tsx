"use client";

/** Sugestões de texto (categoria do ramo, motivo de ajuste): um clique preenche o campo. */
export function CategorySuggestions({ items, onPick, label = "Sugestões para o seu ramo (clique para usar, ou escreva a sua):" }: { items: string[]; onPick: (name: string) => void; label?: string }) {
  if (items.length === 0) return null;
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-muted-foreground">{label}</p>
      <div className="flex flex-wrap gap-2">
        {items.map((name) => (
          <button
            key={name}
            type="button"
            onClick={() => onPick(name)}
            className="rounded-full border border-border bg-card px-3 py-1 text-sm hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {name}
          </button>
        ))}
      </div>
    </div>
  );
}
