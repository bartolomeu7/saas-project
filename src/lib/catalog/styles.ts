import { catalogLayout } from "./order.ts";

/** [matiz, saturação %, luminosidade %]: o formato das cores do tema (hsl(var(--x))). */
type Hsl = readonly [number, number, number];

export interface CatalogStyle {
  /** Igual ao que o banco aceita (check de catalog_settings.style). */
  id: string;
  label: string;
  /** Desenho da capa e das fotos que faltam. */
  emoji: string;
  accent: Hsl;
  accent2: Hsl;
  /** Seções do catálogo quando o estilo pede outras que as do ramo. */
  sections?: string[];
  /** Ramos que usam este estilo quando a loja não escolheu um. */
  niches: string[];
}

/** O catálogo muda de cara (cores, capa, seções); as palavras (serviço ou produto) continuam as do ramo da empresa. */
export const CATALOG_STYLES: CatalogStyle[] = [
  { id: "acai", label: "Açaí", emoji: "🍇", accent: [262, 83, 74], accent2: [188, 86, 53], niches: ["acai"] },
  { id: "hamburgueria", label: "Hamburgueria", emoji: "🍔", accent: [27, 96, 61], accent2: [48, 96, 53], sections: ["Hambúrgueres", "Combos", "Porções", "Bebidas", "Sobremesas", "Adicionais"], niches: [] },
  { id: "pizzaria", label: "Pizzaria", emoji: "🍕", accent: [0, 90, 70], accent2: [43, 96, 56], sections: ["Pizzas", "Bebidas", "Sobremesas", "Adicionais"], niches: [] },
  { id: "lanchonete", label: "Lanchonete", emoji: "🥪", accent: [38, 95, 56], accent2: [12, 88, 62], niches: ["lanchonete"] },
  { id: "padaria", label: "Padaria", emoji: "🥖", accent: [30, 55, 64], accent2: [14, 60, 56], niches: ["padaria"] },
  { id: "mercadinho", label: "Mercadinho", emoji: "🛒", accent: [142, 65, 55], accent2: [84, 65, 55], niches: ["mercadinho"] },
  { id: "roupas", label: "Loja de roupas", emoji: "👕", accent: [292, 70, 72], accent2: [330, 80, 72], niches: ["loja_roupas"] },
  { id: "salao", label: "Salão e barbearia", emoji: "💇", accent: [330, 86, 70], accent2: [45, 97, 64], niches: ["estetica"] },
  { id: "lava_rapido", label: "Lava-rápido", emoji: "🚿", accent: [190, 90, 55], accent2: [210, 90, 65], niches: ["lava_rapido"] },
  { id: "automotiva", label: "Estética automotiva", emoji: "🚗", accent: [213, 94, 68], accent2: [214, 32, 82], niches: ["estetica_automotiva"] },
  { id: "construcao", label: "Construção civil", emoji: "🏗️", accent: [48, 96, 53], accent2: [215, 20, 65], niches: ["construcao_civil"] },
  { id: "generico", label: "Moderno (padrão)", emoji: "✨", accent: [211, 100, 62], accent2: [185, 90, 60], niches: [] },
];

const GENERIC = CATALOG_STYLES.at(-1)!;

/** O estilo escolhido pela loja; sem escolha (ou id que não existe mais), o do ramo; sem ramo, o genérico. */
export const catalogStyle = (id: string | null, niche: string | null): CatalogStyle =>
  CATALOG_STYLES.find((style) => style.id === id) ?? CATALOG_STYLES.find((style) => niche !== null && style.niches.includes(niche)) ?? GENERIC;

/** Palavras do ramo e seções do estilo (ou, sem as do estilo, as do ramo). */
export function styledLayout(niche: string | null, style: CatalogStyle) {
  const layout = catalogLayout(niche);
  return { ...layout, sections: style.sections ?? layout.sections };
}

const hsl = ([h, s, l]: Hsl, alpha?: number) => `hsl(${h} ${s}% ${l}%${alpha === undefined ? "" : ` / ${alpha}`})`;

/** Cores do tema da loja. Texto sobre a cor de destaque é sempre escuro (--on-accent), por isso o destaque é claro. */
export function styleVars(style: CatalogStyle) {
  const [h, s, l] = style.accent;
  const triple = `${h} ${s}% ${l}%`;
  return {
    "--primary": triple,
    "--primary-solid": triple,
    "--primary-solid-hover": `${h} ${s}% ${l - 7}%`,
    "--ring": triple,
    "--primary-foreground": "222 47% 8%",
    "--on-accent": "222 47% 8%",
  };
}

/** Fundo da capa (use em `background`, não em `background-image`): duas luzes de cor e uma grade fina sobre o fundo da loja. */
export const coverBackground = (style: CatalogStyle) =>
  [
    `radial-gradient(circle at 86% 12%, ${hsl(style.accent, 0.55)}, transparent 55%)`,
    `radial-gradient(circle at 8% 96%, ${hsl(style.accent2, 0.35)}, transparent 50%)`,
    "linear-gradient(hsl(0 0% 100% / 0.06) 1px, transparent 1px) 0 0 / 32px 32px",
    "linear-gradient(90deg, hsl(0 0% 100% / 0.06) 1px, transparent 1px) 0 0 / 32px 32px",
  ].join(", ");

/** Faixa de cor do estilo (miniatura do seletor, logo que falta e foto que falta, esta mais fraca com `alpha`). */
export const swatchBackground = (style: CatalogStyle, alpha?: number) => `linear-gradient(135deg, ${hsl(style.accent, alpha)}, ${hsl(style.accent2, alpha)})`;
