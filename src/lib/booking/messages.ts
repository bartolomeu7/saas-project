/** Agendamento online (painel): textos de WhatsApp e formatação de data para a equipe. Funções puras, com teste unitário. */

const WEEKDAYS = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];

const parts = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  weekday: "long",
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** "sexta-feira, 04/12 às 10:00", no horário de São Paulo. */
export function formatWhen(iso: string): string {
  const get = Object.fromEntries(parts.formatToParts(new Date(iso)).map((part) => [part.type, part.value]));
  const weekday = WEEKDAYS.find((day) => day.startsWith(String(get.weekday ?? "").slice(0, 3))) ?? get.weekday;
  return `${weekday}, ${get.day}/${get.month} às ${get.hour}:${get.minute}`;
}

/** Primeiro nome, para a saudação. */
export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? "";

export function bookingWhatsappUrl(digits: string, text: string): string {
  return `https://wa.me/${digits.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
}

interface Context {
  name: string;
  company: string;
  service: string;
  when: string;
}

/** Aviso de confirmação, depois que a equipe aprova o pedido. */
export const approvedMessage = (c: Context) => `Olá, ${firstName(c.name)}! Aqui é ${c.company}. Confirmamos o seu horário de ${c.service}: ${c.when}. Até lá!`;

/** Aviso de recusa, com convite para combinar outro horário. */
export const refusedMessage = (c: Context) =>
  `Olá, ${firstName(c.name)}! Aqui é ${c.company}. Não conseguimos atender o seu pedido de ${c.service} para ${c.when}. Podemos combinar outro horário?`;

/** Conversa sobre um pedido ainda pendente. */
export const askMessage = (c: Context) => `Olá, ${firstName(c.name)}! Aqui é ${c.company}. Recebemos o seu pedido de ${c.service} para ${c.when}.`;

/** "(11) 91234-5678" a partir de 55 + DDD + número. */
export function formatPhone(digits: string): string {
  const local = digits.replace(/^55/, "");
  if (local.length === 11) return `(${local.slice(0, 2)}) ${local.slice(2, 7)}-${local.slice(7)}`;
  if (local.length === 10) return `(${local.slice(0, 2)}) ${local.slice(2, 6)}-${local.slice(6)}`;
  return digits;
}

/** Endereço público completo do link da empresa. */
export const bookingLink = (origin: string, slug: string) => `${origin.replace(/\/$/, "")}/agendar/${slug}`;
