"use client";

import { useState } from "react";
import { useFormState } from "react-dom";
import { ImageIcon, Minus, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { FormMessage } from "@/components/shared/auth/form-message";
import { SubmitButton } from "@/components/shared/auth/submit-button";
import { useKeepInputOnError } from "@/hooks/use-keep-input-on-error";
import { submitCatalogOrderAction, type CatalogOrderState } from "@/lib/catalog/actions";
import { catalogLayout, ITEM_NOTE_MAX, money, PAYMENT_METHODS, sectionOf } from "@/lib/catalog/order";
import { nouns, productGender } from "@/config/niche-labels";
import type { CatalogInfo } from "@/lib/catalog/public";

const initialState: CatalogOrderState = {};
const field = "h-11 w-full min-w-0 rounded-md border bg-background px-3 text-base sm:text-sm";
const label = "grid gap-1 text-sm";

export function CatalogStore({ slug, info, layout, openedAt }: { slug: string; info: CatalogInfo; layout: ReturnType<typeof catalogLayout>; openedAt: number }) {
  const nn = nouns(info.company.niche);
  const word = layout.service ? "serviço" : nn.product;
  const words = layout.service ? "serviços" : nn.products;
  const um = !layout.service && productGender(info.company.niche).f ? "uma" : "um";
  const { sections } = layout;
  const hasItems = (name: string) => info.products.some((product) => sectionOf(product.category, sections) === name);
  const [section, setSection] = useState(() => sections.find(hasItems) ?? sections[0]);
  const shown = sections.length ? info.products.filter((product) => sectionOf(product.category, sections) === section) : info.products;
  const [state, formAction] = useFormState(submitCatalogOrderAction, initialState);
  const keepInput = useKeepInputOnError(state);
  const [cart, setCart] = useState<Record<string, number>>({});
  // uma observação por produto, vale para todas as unidades (shortcut: duas versões do mesmo produto só com as opções da Etapa 3)
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [neighborhoodId, setNeighborhoodId] = useState("");

  const lines = info.products.filter((product) => cart[product.id]).map((product) => ({ ...product, quantity: cart[product.id]! }));
  const count = lines.reduce((sum, line) => sum + line.quantity, 0);
  const subtotal = lines.reduce((sum, line) => sum + Math.round(line.price * 100) * line.quantity, 0) / 100;
  const { delivery } = info;
  const fee =
    delivery.type === "fixed" ? Number(delivery.value)
    : delivery.type === "by_neighborhood" ? Number(delivery.neighborhoods.find((row) => row.id === neighborhoodId)?.fee ?? 0)
    : 0;

  function change(id: string, delta: number) {
    setCart((current) => {
      const next = { ...current };
      const quantity = Math.min(99, (next[id] ?? 0) + delta);
      if (quantity > 0) next[id] = quantity;
      else delete next[id];
      return next;
    });
  }

  if (state.order) {
    return (
      <section role="status" className="grid gap-4 rounded-lg border bg-card/40 p-6 text-center">
        <h2 className="text-xl font-semibold">Pedido recebido!</h2>
        <p>
          Pedido <strong>#{state.order.number}</strong> · Total {money(state.order.total)}
        </p>
        {state.order.whatsappUrl ? (
          <>
            <a href={state.order.whatsappUrl} target="_blank" rel="noopener noreferrer" className="inline-flex h-14 items-center justify-center rounded-md bg-primary px-6 text-base font-semibold text-primary-foreground hover:bg-primary/90">
              Enviar pedido no WhatsApp
            </a>
            <p className="text-sm text-muted-foreground">O pedido já está com a empresa; a mensagem é só para confirmar.</p>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">A empresa ainda não cadastrou WhatsApp. O seu pedido já chegou para ela.</p>
        )}
        <Button type="button" variant="outline" onClick={() => window.location.reload()}>
          Fazer outro pedido
        </Button>
      </section>
    );
  }

  const stepper = (id: string, name: string, quantity: number) => (
    <div className="flex items-center gap-1">
      <Button type="button" variant="outline" size="icon" aria-label={`Tirar um ${name}`} onClick={() => change(id, -1)}>
        <Minus aria-hidden="true" />
      </Button>
      <span className="w-8 text-center text-sm font-medium" aria-live="polite">{quantity}</span>
      <Button type="button" variant="outline" size="icon" aria-label={`Mais um ${name}`} onClick={() => change(id, 1)}>
        <Plus aria-hidden="true" />
      </Button>
    </div>
  );

  return (
    <div className="grid gap-8">
      <div className="grid gap-3">
        {sections.length ? (
          <nav aria-label="Seções do catálogo" className="flex flex-wrap gap-2">
            {sections.map((name) => (
              <Button key={name} type="button" size="sm" variant={name === section ? "default" : "outline"} aria-pressed={name === section} disabled={!hasItems(name)} onClick={() => setSection(name)}>
                {name}
              </Button>
            ))}
          </nav>
        ) : null}
        {info.products.length === 0 ? <p className="text-sm text-muted-foreground">Ainda não há {words} neste catálogo.</p> : null}
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {shown.map((product) => (
          <li key={product.id} className={`flex min-w-0 flex-col gap-2 rounded-lg border bg-card/40 p-3 ${cart[product.id] ? "border-primary ring-1 ring-primary" : ""}`}>
            <div className="flex aspect-square items-center justify-center overflow-hidden rounded-md bg-muted/40">
              {product.photo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/loja/${slug}/foto/${product.id}?v=${product.photo}`} alt="" loading="lazy" className="h-full w-full object-cover" />
              ) : (
                <ImageIcon className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
              )}
            </div>
            <h2 className="text-sm font-medium [overflow-wrap:anywhere]">{product.name}</h2>
            {product.description ? <p className="line-clamp-2 text-xs text-muted-foreground [overflow-wrap:anywhere]">{product.description}</p> : null}
            <p className="mt-auto text-base font-bold">
              {money(product.price)}
              {product.unit !== "un" ? <span className="font-normal text-muted-foreground"> / {product.unit}</span> : null}
            </p>
            {cart[product.id] ? (
              stepper(product.id, product.name, cart[product.id]!)
            ) : (
              <Button type="button" size="sm" onClick={() => change(product.id, 1)} aria-label={`Adicionar ${product.name}`}>
                Adicionar
              </Button>
            )}
          </li>
        ))}
        </ul>
      </div>

      <section id="carrinho" aria-label="Carrinho" className="grid scroll-mt-4 gap-3">
        <h2 className="text-lg font-semibold">Seu carrinho</h2>
        {lines.length === 0 ? (
          <p className="text-sm text-muted-foreground">Seu carrinho está vazio. Adicione {um} {word} para fazer o pedido.</p>
        ) : (
          <ul className="grid gap-2">
            {lines.map((line) => (
              <li key={line.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3">
                <div className="min-w-0 flex-1 basis-24">
                  <p className="text-sm font-medium [overflow-wrap:anywhere]">{line.name}</p>
                  <p className="text-xs text-muted-foreground">{money(line.price * line.quantity)}</p>
                </div>
                {stepper(line.id, line.name, line.quantity)}
                <Button type="button" variant="ghost" size="icon" aria-label={`Remover ${line.name}`} onClick={() => change(line.id, -line.quantity)}>
                  <Trash2 aria-hidden="true" />
                </Button>
                <Input
                  value={notes[line.id] ?? ""}
                  maxLength={ITEM_NOTE_MAX}
                  placeholder="Observação (opcional)"
                  aria-label={`Observação para ${line.name}`}
                  onChange={(event) => setNotes((current) => ({ ...current, [line.id]: event.target.value }))}
                  className="h-9 basis-full text-sm"
                />
              </li>
            ))}
          </ul>
        )}
        {lines.length ? (
          <p className="flex justify-between gap-3 text-base font-semibold">
            <span>Subtotal ({count})</span>
            <span>{money(subtotal)}</span>
          </p>
        ) : null}
      </section>

      {/* escondido (e não removido) para o que já foi digitado não se perder se o carrinho esvaziar */}
      <form action={formAction} onReset={keepInput} className={lines.length === 0 ? "hidden" : "grid gap-4"}>
        <h2 className="text-lg font-semibold">Finalizar pedido</h2>
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="openedAt" value={openedAt} />
        <input type="hidden" name="items" value={JSON.stringify(lines.map((line) => ({ product_id: line.id, quantity: line.quantity, note: notes[line.id] ?? "" })))} />
        <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute -left-[9999px] h-0 w-0" />

        <label className={label}>
          Nome
          <input name="name" required minLength={2} maxLength={80} autoComplete="name" className={field} />
        </label>
        <label className={label}>
          Telefone (com DDD)
          <input name="phone" required inputMode="tel" maxLength={20} autoComplete="tel" className={field} />
        </label>
        <div className="grid grid-cols-[1fr_6rem] gap-3">
          <label className={label}>
            Rua
            <input name="street" required minLength={2} maxLength={120} autoComplete="address-line1" className={field} />
          </label>
          <label className={label}>
            Número
            <input name="number" required maxLength={20} className={field} />
          </label>
        </div>
        {delivery.type === "by_neighborhood" ? (
          <label className={label}>
            Bairro
            <NativeSelect name="neighborhoodId" required value={neighborhoodId} onChange={(event) => setNeighborhoodId(event.target.value)} className={field}>
              <option value="">Escolha o bairro</option>
              {delivery.neighborhoods.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name} — {money(row.fee)}
                </option>
              ))}
            </NativeSelect>
            <input type="hidden" name="neighborhood" value={delivery.neighborhoods.find((row) => row.id === neighborhoodId)?.name ?? ""} />
          </label>
        ) : (
          <label className={label}>
            Bairro
            <input name="neighborhood" required minLength={2} maxLength={80} autoComplete="address-level3" className={field} />
          </label>
        )}
        <label className={label}>
          Complemento (opcional)
          <input name="complement" maxLength={80} autoComplete="address-line2" className={field} />
        </label>
        <label className={label}>
          Ponto de referência (opcional)
          <input name="reference" maxLength={120} className={field} />
        </label>

        <fieldset className="grid gap-2">
          <legend className="mb-1 text-sm font-medium">Forma de pagamento</legend>
          {PAYMENT_METHODS.map((method) => (
            <label key={method.id} className="flex items-center gap-2 text-sm">
              <input type="radio" name="payment" value={method.id} required className="h-4 w-4" />
              {method.label}
            </label>
          ))}
          <p className="text-xs text-muted-foreground">O pagamento é feito direto à empresa; nada é cobrado por este site.</p>
        </fieldset>

        <dl className="grid gap-1 rounded-lg border bg-muted/30 p-3 text-sm">
          <div className="flex justify-between gap-3"><dt>Itens ({count})</dt><dd>{money(subtotal)}</dd></div>
          {delivery.type === "disabled" ? null : (
            <div className="flex justify-between gap-3">
              <dt>Taxa de entrega</dt>
              <dd>{delivery.type === "by_neighborhood" && !neighborhoodId ? "escolha o bairro" : money(fee)}</dd>
            </div>
          )}
          <div className="flex justify-between gap-3 border-t pt-2 text-lg font-bold"><dt>Total</dt><dd>{money(subtotal + fee)}</dd></div>
        </dl>

        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="consent" required className="mt-1 h-4 w-4" />
          <span>
            Autorizo o uso destes dados para atender o meu pedido, conforme a{" "}
            <a href="/politica-de-privacidade" target="_blank" rel="noopener noreferrer" className="underline">Política de Privacidade</a>.
          </span>
        </label>
        <FormMessage state={{ error: state.error }} />
        <SubmitButton state={state} pendingLabel="Enviando..." className="h-12 w-full">
          Finalizar pedido
        </SubmitButton>
        <p className="text-center text-xs text-muted-foreground">O pedido vai direto para {info.company.name}.</p>
      </form>

      {count > 0 ? (
        <a href="#carrinho" className="sticky bottom-3 flex h-12 items-center justify-between gap-3 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-lg">
          <span>Ver carrinho ({count})</span>
          <span>{money(subtotal)}</span>
        </a>
      ) : null}
    </div>
  );
}
