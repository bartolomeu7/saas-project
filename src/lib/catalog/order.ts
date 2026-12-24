/**
 * Catálogo público: textos e conferências puras (sem banco, sem imports), usados pela página, pelo servidor e pelos testes.
 * O banco confere tudo de novo e é quem calcula preço, taxa e total.
 */

export const PAYMENT_METHODS = [
  { id: "pix", label: "Pix" },
  { id: "dinheiro", label: "Dinheiro" },
  { id: "cartao_entrega", label: "Cartão na entrega" },
] as const;

/** As formas que a loja aceita, na ordem de sempre. */
export const acceptedPayments = (ids: readonly string[]) => PAYMENT_METHODS.filter((method) => ids.includes(method.id));

export const paymentLabel = (id: string) => PAYMENT_METHODS.find((method) => method.id === id)?.label ?? id;

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const isCatalogSlug = (value: unknown): value is string => typeof value === "string" && value.length >= 3 && value.length <= 60 && SLUG.test(value);

/** Nome da empresa → sugestão de endereço. Nome sem letra nem número vira "loja". */
export function suggestSlug(name: string): string {
  const slug = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50)
    .replace(/-+$/, "");
  return slug.length >= 3 ? slug : `loja-${slug || "online"}`;
}

export const money = (value: number) => Number(value).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export interface OrderAddress {
  street: string;
  number: string;
  neighborhood: string;
  complement?: string | null;
  reference?: string | null;
}

export function formatAddress(address: OrderAddress): string {
  const base = `${address.street}, ${address.number} - ${address.neighborhood}`;
  const complement = address.complement ? ` (${address.complement})` : "";
  const reference = address.reference ? ` | Ref.: ${address.reference}` : "";
  return base + complement + reference;
}

export interface OrderSummary {
  number: number;
  company: string;
  name: string;
  phone: string;
  address: OrderAddress;
  items: { name: string; quantity: number; unit_price: number; note?: string | null }[];
  delivery_type: string;
  delivery_fee: number;
  total: number;
  payment_method: string;
}

/** Texto que o cliente envia ao estabelecimento pelo WhatsApp. */
export function orderMessage(order: OrderSummary): string {
  return [
    `🆕 Novo pedido #${order.number}`,
    `🏪 ${order.company}`,
    "",
    `👤 Cliente: ${order.name}`,
    `📞 Telefone: ${order.phone.replace(/^55/, "")}`,
    `📍 Endereço: ${formatAddress(order.address)}`,
    "",
    "🛒 Itens:",
    ...order.items.flatMap((item) => [
      `• ${item.quantity}x ${item.name} - ${money(item.unit_price * item.quantity)}`,
      ...(item.note ? [`   ↳ Obs.: ${item.note}`] : []),
    ]),
    "",
    ...(order.delivery_type === "disabled" ? [] : [`🚚 Taxa de entrega: ${money(order.delivery_fee)}`]),
    `💰 Total: ${money(order.total)}`,
    "",
    `💳 Forma de pagamento: ${paymentLabel(order.payment_method)}`,
  ].join("\n");
}

/** Etapas do pedido online, na ordem. Cada uma só avança para a seguinte. */
export const ORDER_STATUS = {
  novo: { label: "Novo", next: "visto", action: "Marcar como visto" },
  visto: { label: "Visto", next: "em_producao", action: "Em produção" },
  em_producao: { label: "Em produção", next: "pronto", action: "Pedido pronto" },
  pronto: { label: "Pronto", next: "saiu_entrega", action: "Saiu para entrega" },
  saiu_entrega: { label: "Saiu para entrega", next: "concluido", action: "Concluído" },
  concluido: { label: "Concluído", next: null, action: null },
} as const;

export type OrderStatus = keyof typeof ORDER_STATUS;
/** Aviso pronto para o lojista mandar ao cliente em cada etapa (só abre o WhatsApp, nada sai sozinho). */
const NOTIFY_TEXT: Partial<Record<OrderStatus, (number: number, reviewUrl?: string) => string>> = {
  em_producao: (n) => `🍳 Seu pedido #${n} entrou em produção! Já estamos preparando.`,
  pronto: (n) => `✅ Seu pedido #${n} está pronto! Em breve sairá para entrega.`,
  saiu_entrega: (n) => `🛵 Seu pedido #${n} saiu para entrega! Logo chega aí.`,
  concluido: (n, reviewUrl) => `🎉 Seu pedido #${n} foi concluído. Obrigado pela preferência!${reviewUrl ? `\n\n⭐ Conta pra gente como foi (leva 1 minuto): ${reviewUrl}` : ""}`,
};

/** Link "Avisar cliente"; null quando a etapa não tem aviso ou o telefone não serve (55 + DDD + número). */
export const notifyLink = (status: OrderStatus, number: number, phone: string, reviewUrl?: string) => {
  const text = NOTIFY_TEXT[status];
  return text ? whatsappLink(phone, text(number, reviewUrl)) : null;
};
export const hasNotify = (status: OrderStatus) => status in NOTIFY_TEXT;
export const validPhone = (phone: string) => phone.replace(/\D/g, "").length >= 12;

export const isOrderStatus = (value: unknown): value is OrderStatus => typeof value === "string" && Object.hasOwn(ORDER_STATUS, value);

const SERVICE_NICHES = ["estetica", "lava_rapido", "estetica_automotiva"];
/** A primeira seção recebe tudo que não tem categoria com o nome de outra. */
const SECTIONS: Record<string, string[]> = {
  lanchonete: ["Lanches", "Bebidas", "Porções", "Sobremesas", "Adicionais"],
  acai: ["Açaí", "Adicionais", "Bebidas", "Sobremesas"],
  ...Object.fromEntries(SERVICE_NICHES.map((niche) => [niche, ["Serviços", "Pacotes", "Adicionais"]])),
};

/** Como o catálogo fala e se divide em cada ramo. */
export const catalogLayout = (niche: string | null) => ({
  service: SERVICE_NICHES.includes(niche ?? ""),
  sections: SECTIONS[niche ?? ""] ?? [],
});

// "Porção", "porções" e "PORCOES" são a mesma seção
const sectionKey = (name: string) =>
  name.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/oes$/, "ao").replace(/ais$/, "al").replace(/s$/, "");

export const sectionOf = (category: string | null, sections: string[]) =>
  sections.find((section) => sectionKey(section) === sectionKey(category ?? "")) ?? sections[0] ?? "";

/** Cores de fundo do catálogo. Lista fechada para o texto continuar legível; `hsl` é o formato das cores do tema. */
export const CATALOG_BACKGROUNDS = [
  { hex: "", label: "Azul marinho (padrão)", hsl: "212 31% 10%", light: false },
  { hex: "#0a0a0a", label: "Preto", hsl: "0 0% 4%", light: false },
  { hex: "#222428", label: "Grafite", hsl: "220 8% 15%", light: false },
  { hex: "#0f2a1d", label: "Verde escuro", hsl: "151 47% 11%", light: false },
  { hex: "#2b0f18", label: "Vinho", hsl: "341 48% 11%", light: false },
  { hex: "#22103a", label: "Roxo", hsl: "266 57% 15%", light: false },
  { hex: "#2b1a10", label: "Café", hsl: "22 46% 12%", light: false },
  { hex: "#ffffff", label: "Branco", hsl: "0 0% 100%", light: true },
  { hex: "#fdf6e3", label: "Creme", hsl: "44 87% 94%", light: true },
];

export const catalogBackground = (hex: string | null) => CATALOG_BACKGROUNDS.find((option) => option.hex === hex) ?? CATALOG_BACKGROUNDS[0]!;

/** `digits` já vem com o 55 (é como o banco guarda). */
export const whatsappLink = (digits: string, text: string) => `https://wa.me/${digits.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;

export const CATALOG_ERRORS: Record<string, string> = {
  closed: "Este catálogo não está recebendo pedidos agora.",
  outside_hours: "A loja está fechada agora e não recebe pedidos fora do horário de funcionamento.",
  payment: "A loja não aceita essa forma de pagamento. Escolha outra.",
  min_order: "O pedido não chegou ao valor mínimo da loja.",
  invalid: "Confira o nome, o telefone (com DDD) e o endereço.",
  consent: "Marque o aceite para enviar o pedido.",
  empty: "Adicione pelo menos um item ao carrinho.",
  product_unavailable: "Um item do carrinho não está mais disponível. Atualize a página e monte o pedido de novo.",
  neighborhood: "Escolha o bairro da entrega.",
  rate_limit: "Muitos pedidos em pouco tempo. Aguarde alguns minutos e tente de novo.",
};

export const catalogError = (code: unknown) => CATALOG_ERRORS[String(code)] ?? "Não foi possível enviar o pedido. Tente de novo em instantes.";

/** Itens do carrinho como chegam do formulário: só id e quantidade inteira de 1 a 99. null = não dá para ler. */
export const ITEM_NOTE_MAX = 120;

export const MAX_ADDONS = 8;

/** A mesma linha do carrinho = o mesmo produto com os mesmos adicionais, em qualquer ordem. */
export const cartKey = (productId: string, addonIds: string[]) => `${productId}|${[...addonIds].sort().join(",")}`;

// type (e não interface): precisa caber no Json da chamada ao banco
export type CartItem = {
  product_id: string;
  quantity: number;
  note?: string;
  addons?: string[];
  /** Preço de uma unidade que o cliente viu (com os adicionais); o banco recusa o pedido se o de agora for maior. */
  price?: number;
};

export function parseCart(raw: string): CartItem[] | null {
  let list: unknown;
  try {
    list = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!Array.isArray(list) || list.length > 50) return null;
  const items: CartItem[] = [];
  for (const entry of list) {
    const { product_id, quantity, note, addons, price } = (entry ?? {}) as Record<string, unknown>;
    if (typeof product_id !== "string" || !Number.isInteger(quantity) || (quantity as number) < 1 || (quantity as number) > 99) return null;
    // a observação é opcional; o banco limpa e confere de novo
    const cleanNote = typeof note === "string" ? note.trim() : "";
    if (cleanNote.length > ITEM_NOTE_MAX) return null;
    // adicionais: só os códigos (opcional); preço e validade o banco confere
    if (addons !== undefined && (!Array.isArray(addons) || addons.length > MAX_ADDONS || addons.some((id) => typeof id !== "string"))) return null;
    const addonIds = (addons as string[] | undefined) ?? [];
    // preço visto: opcional (a página antiga não manda), em reais com até 2 casas; o banco compara com o de agora
    if (price !== undefined && (typeof price !== "number" || !Number.isFinite(price) || price < 0 || price > 9_999_999)) return null;
    items.push({ product_id, quantity: quantity as number, ...(cleanNote && { note: cleanNote }), ...(addonIds.length > 0 && { addons: addonIds }), ...(price !== undefined && { price: Math.round(price * 100) / 100 }) });
  }
  return items;
}
