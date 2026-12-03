/**
 * Aviso de lançamento repetido (regras R1 e R2): antes de criar, mostra o que já existe no mesmo horário. É só um aviso;
 * o conflito com atendimento aberto do mesmo profissional continua sendo recusado pelo banco.
 */

export interface BookedAppointment {
  starts_at: string;
  ends_at: string;
  status: string;
  service_id: string;
  professional_id: string | null;
  customer_id: string | null;
  services?: { name: string } | null;
  customers?: { name: string } | null;
}

export interface NewSlot {
  start: number;
  end: number;
}

export interface Who {
  serviceId: string;
  professionalId?: string;
  customerId?: string;
}

export interface Repeated {
  row: BookedAppointment;
  why: "mesmo profissional" | "mesmo cliente" | "mesmo serviço";
}

const OPEN = new Set(["scheduled", "confirmed"]);

/** Mesmo profissional ou mesmo cliente; sem os dois, o mesmo serviço. Cancelado não conta. */
export function findRepeated(slots: readonly NewSlot[], who: Who, existing: readonly BookedAppointment[]): Repeated[] {
  return existing.flatMap((row): Repeated[] => {
    if (row.status === "cancelled") return [];
    const start = Date.parse(row.starts_at);
    const end = Date.parse(row.ends_at);
    if (!slots.some((slot) => slot.start < end && slot.end > start)) return [];
    if (who.professionalId && row.professional_id === who.professionalId) {
      // aberto: o banco já recusa; avisar antes só ofereceria um "criar mesmo assim" que falharia
      return OPEN.has(row.status) ? [] : [{ row, why: "mesmo profissional" }];
    }
    if (who.customerId) return row.customer_id === who.customerId ? [{ row, why: "mesmo cliente" }] : [];
    return !who.professionalId && row.service_id === who.serviceId ? [{ row, why: "mesmo serviço" }] : [];
  });
}

const STATUS: Record<string, string> = { scheduled: "agendado", confirmed: "confirmado", completed: "concluído", no_show: "não compareceu" };
const when = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

export function describeRepeated(found: readonly Repeated[]): string {
  const lines = [...found]
    .sort((a, b) => a.row.starts_at.localeCompare(b.row.starts_at))
    .slice(0, 3)
    .map(({ row, why }) =>
      [when.format(new Date(row.starts_at)).replace(",", ""), row.services?.name, row.customers?.name, `${STATUS[row.status] ?? row.status}, ${why}`]
        .filter(Boolean)
        .join(" · ")
    );
  const rest = found.length - lines.length;
  return `Já existe atendimento neste horário: ${lines.join("; ")}${rest > 0 ? `; e mais ${rest}` : ""}.`;
}
