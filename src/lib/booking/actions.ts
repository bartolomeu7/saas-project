"use server";

import { getPublicSlots, sendPublicBookingRequest, type PublicSlot } from "@/lib/booking/public";
import {
  bookingErrorMessage,
  cleanBookingName,
  isBookingSlug,
  isIsoDay,
  isUuid,
  MAX_FILL_MS,
  MIN_FILL_MS,
  normalizeBookingPhone,
} from "@/lib/booking/validate";
import type { ActionResult } from "@/lib/auth/actions";

const text = (value: FormDataEntryValue | null) => (typeof value === "string" ? value.trim() : "");

/** Horários livres de um dia (o visitante escolhe serviço, profissional e dia na página). Lista vazia para tudo que for inválido. */
export async function loadBookingSlotsAction(slug: string, serviceId: string, professionalId: string | null, day: string): Promise<PublicSlot[]> {
  if (!isBookingSlug(slug) || !isUuid(serviceId) || !isIsoDay(day) || (professionalId !== null && !isUuid(professionalId))) return [];
  return getPublicSlots(slug, serviceId, professionalId, day);
}

/** Envia o pedido. A empresa ainda vai aprovar: nada fica reservado por causa deste envio. */
export async function submitBookingRequestAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  // Campo-isca: o visitante não o vê; quem preenche é robô. Responde "sucesso" sem registrar nada.
  if (text(formData.get("website"))) return { success: "Pedido enviado." };

  const slug = text(formData.get("slug"));
  const serviceId = text(formData.get("serviceId"));
  const rawPro = text(formData.get("professionalId"));
  const startsAt = text(formData.get("startsAt"));
  const opened = Number(text(formData.get("openedAt")));
  const elapsed = Date.now() - opened;
  if (!Number.isFinite(opened) || elapsed > MAX_FILL_MS) return { error: "A página ficou aberta por muito tempo. Atualize e escolha o horário de novo." };
  if (elapsed < MIN_FILL_MS) return { error: "Aguarde um instante e envie de novo." };

  const name = cleanBookingName(text(formData.get("name")));
  const whatsapp = normalizeBookingPhone(text(formData.get("whatsapp")));
  const notes = text(formData.get("notes")).slice(0, 300) || null;
  const startsAtDate = new Date(startsAt);
  if (!isBookingSlug(slug) || !isUuid(serviceId) || (rawPro !== "" && !isUuid(rawPro)) || Number.isNaN(startsAtDate.getTime())) {
    return { error: "Escolha o serviço e o horário." };
  }
  if (!name || !whatsapp) return { error: bookingErrorMessage("invalid") };
  if (text(formData.get("consent")) !== "on") return { error: bookingErrorMessage("consent") };

  const result = await sendPublicBookingRequest({
    slug,
    serviceId,
    professionalId: rawPro || null,
    startsAt: startsAtDate.toISOString(),
    name,
    whatsapp,
    notes,
    consent: true,
  });
  if (!result.ok) return { error: bookingErrorMessage(result.code) };
  return { success: "Pedido enviado." };
}
