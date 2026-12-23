/** Máximo de adicionais numa linha (a descrição do item aceita 200 caracteres). */
export const MAX_ADDONS = 8;
const DESCRIPTION_MAX = 200;

const round2 = (value: number) => Math.round(value * 100) / 100;

interface Priced {
  name: string;
  sale_price: number;
  cost_price: number;
}

/** Linha de venda com adicionais: "Açaí 500ml + Granola", preço e custo somados. Tudo vem do cadastro, nunca do navegador. */
export function withAddons(product: Priced, addons: Priced[]): { description: string; unitPrice: number; unitCost: number } | { error: string } {
  if (addons.length > MAX_ADDONS) return { error: `No máximo ${MAX_ADDONS} adicionais por item.` };
  const description = [product.name, ...addons.map((addon) => addon.name)].join(" + ");
  if (description.length > DESCRIPTION_MAX) return { error: "Adicionais demais para este item. Tire algum." };
  return {
    description,
    unitPrice: round2(addons.reduce((sum, addon) => sum + Number(addon.sale_price), Number(product.sale_price))),
    unitCost: round2(addons.reduce((sum, addon) => sum + Number(addon.cost_price), Number(product.cost_price))),
  };
}
