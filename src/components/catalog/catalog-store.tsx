"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useFormState } from "react-dom";
import { Minus, Plus, Search, Star, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { FormMessage } from "@/components/shared/auth/form-message";
import { SubmitButton } from "@/components/shared/auth/submit-button";
import { useKeepInputOnError } from "@/hooks/use-keep-input-on-error";
import { submitCatalogOrderAction, type CatalogOrderState } from "@/lib/catalog/actions";
import { acceptedPayments, cartKey, ITEM_NOTE_MAX, MAX_ADDONS, money, sectionOf } from "@/lib/catalog/order";
import { discountPercent, livePrice, promoEndsLabel, promoOn } from "@/lib/catalog/promo";
import { nouns, productGender } from "@/config/niche-labels";
import type { storeStatus } from "@/lib/catalog/hours";
import type { CatalogAddon, CatalogInfo } from "@/lib/catalog/public";
import { swatchBackground, type CatalogStyle, type styledLayout } from "@/lib/catalog/styles";

const initialState: CatalogOrderState = {};
const field = "h-11 w-full min-w-0 rounded-md border bg-background px-3 text-base sm:text-sm";
const label = "grid gap-1 text-sm";
// aba virtual: todos os produtos em promoção, de qualquer seção
const PROMO_SECTION = "Promoções";
// "açaí" acha "Acai": sem acento nem maiúscula
const fold = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

// uma linha do carrinho = um produto com os adicionais escolhidos, a quantidade e a observação dela
interface CartLine {
  productId: string;
  addonIds: string[];
  quantity: number;
  note: string;
}

export function CatalogStore({ slug, info, layout, style, status, openedAt }: { slug: string; info: CatalogInfo; layout: ReturnType<typeof styledLayout>; style: CatalogStyle; status: ReturnType<typeof storeStatus>; openedAt: number }) {
  const nn = nouns(info.company.niche);
  const word = layout.service ? "serviço" : nn.product;
  const words = layout.service ? "serviços" : nn.products;
  const um = !layout.service && productGender(info.company.niche).f ? "uma" : "um";
  const { sections } = layout;
  // "agora" da loja: a hora do servidor quando a página abriu + o tempo que ela ficou aberta. Com promoção que tem fim, confere a cada 5 s e,
  // quando ela acaba, o preço volta ao normal sozinho (o banco decide de novo ao finalizar o pedido).
  const router = useRouter();
  const [clock, setClock] = useState(openedAt);
  const hasEnding = info.products.some((product) => product.promo_ends_ms !== null);
  useEffect(() => {
    if (!hasEnding) return;
    const loadedAt = Date.now();
    const id = setInterval(() => setClock(openedAt + (Date.now() - loadedAt)), 5000);
    return () => clearInterval(id);
  }, [hasEnding, openedAt]);
  const promos = info.products.filter((product) => promoOn(product, clock));
  const navSections = sections.length && promos.length ? [PROMO_SECTION, ...sections] : sections;
  const hasItems = (name: string) => (name === PROMO_SECTION ? promos.length > 0 : info.products.some((product) => sectionOf(product.category, sections) === name));
  const [section, setSection] = useState(() => sections.find(hasItems) ?? sections[0]);
  // a última promoção acabou com a aba aberta: volta para a primeira seção
  const current = section === PROMO_SECTION && promos.length === 0 ? (sections.find(hasItems) ?? sections[0]) : section;
  const [query, setQuery] = useState("");
  // a busca olha o catálogo todo; sem busca, só a seção escolhida
  const term = fold(query.trim());
  const shown = term
    ? info.products.filter((product) => fold(`${product.name} ${product.description ?? ""}`).includes(term))
    : current === PROMO_SECTION ? promos
    : sections.length ? info.products.filter((product) => sectionOf(product.category, sections) === current) : info.products;
  // a gaveta do produto abre dentro da loja (e não no <body>) para herdar as cores do estilo
  const [wrap, setWrap] = useState<HTMLElement | null>(null);
  const [state, formAction] = useFormState(submitCatalogOrderAction, initialState);
  const keepInput = useKeepInputOnError(state);
  // o banco recusou porque o preço subiu depois que o cliente viu a página: busca os preços de agora (o carrinho e o aviso ficam)
  useEffect(() => {
    if (state.refresh) router.refresh();
  }, [state, router]);
  const [cart, setCart] = useState<Record<string, CartLine>>({});
  const [neighborhoodId, setNeighborhoodId] = useState("");
  // produto que está com a lista de adicionais aberta e o que o cliente já marcou nela
  const [picking, setPicking] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);

  const productById = new Map(info.products.map((product) => [product.id, product]));
  const addonById = new Map(info.addons.map((addon) => [addon.id, addon]));
  // o preço aqui é só para mostrar; o banco recalcula tudo do cadastro
  const lines = Object.entries(cart).flatMap(([key, line]) => {
    const product = productById.get(line.productId);
    if (!product) return [];
    const chosen = line.addonIds.map((id) => addonById.get(id)).filter((addon): addon is CatalogAddon => Boolean(addon)).sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
    const unit = (Math.round(livePrice(product, clock) * 100) + chosen.reduce((sum, addon) => sum + Math.round(addon.price * 100), 0)) / 100;
    return [{ ...line, key, name: [product.name, ...chosen.map((addon) => addon.name)].join(" + "), unit }];
  });
  // produtos do carrinho cuja promoção acabou com a página aberta
  const endedInCart = [...new Set(lines.flatMap((line) => { const product = productById.get(line.productId); return product && product.list_price !== null && !promoOn(product, clock) ? [product.name] : []; }))];
  const count = lines.reduce((sum, line) => sum + line.quantity, 0);
  const subtotal = lines.reduce((sum, line) => sum + Math.round(line.unit * 100) * line.quantity, 0) / 100;
  // o banco confere de novo o horário, o mínimo e a forma de pagamento; aqui só se avisa antes
  const payments = acceptedPayments(info.payments);
  const minOrder = Number(info.min_order);
  const missing = Math.max(0, Math.round(minOrder * 100) - Math.round(subtotal * 100)) / 100;
  const inCart = (productId: string) => lines.reduce((sum, line) => sum + (line.productId === productId ? line.quantity : 0), 0);
  const { delivery } = info;
  const fee =
    delivery.type === "fixed" ? Number(delivery.value)
    : delivery.type === "by_neighborhood" ? Number(delivery.neighborhoods.find((row) => row.id === neighborhoodId)?.fee ?? 0)
    : 0;

  // o teto de 99 vale para o produto inteiro, somando as linhas com adicionais diferentes
  function adjust(productId: string, addonIds: string[], delta: number) {
    const key = cartKey(productId, addonIds);
    setCart((current) => {
      const line = current[key] ?? { productId, addonIds, quantity: 0, note: "" };
      const others = Object.values(current).reduce((sum, other) => sum + (other.productId === productId && other !== current[key] ? other.quantity : 0), 0);
      const quantity = Math.min(99 - others, line.quantity + delta);
      const next = { ...current };
      if (quantity > 0) next[key] = { ...line, quantity };
      else delete next[key];
      return next;
    });
  }

  function setNote(key: string, note: string) {
    setCart((current) => (current[key] ? { ...current, [key]: { ...current[key], note } } : current));
  }

  function openPicker(productId: string) {
    setPicking(productId);
    setPicked([]);
  }

  function toggleAddon(id: string) {
    setPicked((current) => (current.includes(id) ? current.filter((other) => other !== id) : current.length < MAX_ADDONS ? [...current, id] : current));
  }

  function confirmPicker(productId: string) {
    adjust(productId, picked, 1);
    setPicking(null);
    setPicked([]);
  }

  if (state.order) {
    return (
      <section role="status" className="mx-auto grid w-full max-w-xl gap-4 rounded-2xl border bg-card p-6 text-center">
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

  const stepper = (productId: string, addonIds: string[], name: string, quantity: number) => (
    <div className="flex items-center gap-1">
      <Button type="button" variant="outline" size="icon" aria-label={`Tirar um ${name}`} onClick={() => adjust(productId, addonIds, -1)}>
        <Minus aria-hidden="true" />
      </Button>
      <span className="w-8 text-center text-sm font-medium" aria-live="polite">{quantity}</span>
      <Button type="button" variant="outline" size="icon" aria-label={`Mais um ${name}`} onClick={() => adjust(productId, addonIds, 1)}>
        <Plus aria-hidden="true" />
      </Button>
    </div>
  );

  const pickingProduct = picking ? productById.get(picking) : undefined;

  return (
    <div ref={setWrap} className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
      <div className="grid min-w-0 gap-4">
        {sections.length ? (
          // só as seções ficam presas no topo: com a busca junto, sobra pouca tela no celular
          <nav aria-label="Seções do catálogo" className="sticky top-14 z-20 -mx-4 flex gap-2 overflow-x-auto bg-background/90 px-4 py-2 backdrop-blur sm:flex-wrap sm:overflow-visible [&::-webkit-scrollbar]:hidden [scrollbar-width:none]">
            {navSections.map((name) => (
              <Button key={name} type="button" size="sm" className="shrink-0" variant={name === current && !term ? "default" : "outline"} aria-pressed={name === current && !term} disabled={!hasItems(name)} onClick={() => { setSection(name); setQuery(""); }}>
                {name}
              </Button>
            ))}
          </nav>
        ) : null}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={`Buscar ${words}`} aria-label={`Buscar ${words}`} maxLength={60} className="h-11 rounded-xl pl-9 text-base sm:text-sm" />
        </div>
        {info.products.length === 0 ? <p className="text-sm text-muted-foreground">Ainda não há {words} neste catálogo.</p> : null}
        {term && shown.length === 0 ? <p className="text-sm text-muted-foreground">Nada encontrado para &ldquo;{query.trim()}&rdquo;.</p> : null}
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {shown.map((product) => {
          const withAddons = product.accepts_addons && info.addons.length > 0;
          const plain = cart[cartKey(product.id, [])];
          const total = inCart(product.id);
          const price = livePrice(product, clock);
          const onPromo = promoOn(product, clock) && product.list_price !== null;
          return (
          <li key={product.id} className={`flex min-w-0 flex-col gap-2 rounded-xl border bg-card p-3 ${total ? "border-primary ring-1 ring-primary" : ""}`}>
            <div className="relative flex aspect-square items-center justify-center overflow-hidden rounded-lg text-4xl" style={product.photo ? undefined : { background: swatchBackground(style, 0.25) }}>
              {(onPromo && product.list_price !== null) || product.best_seller ? (
                <div className="absolute left-2 top-2 flex flex-col items-start gap-1">
                  {onPromo && product.list_price !== null ? <span className="rounded-full bg-red-600 px-2 py-0.5 text-xs font-semibold text-white">−{discountPercent(product.list_price, price)}%</span> : null}
                  {product.best_seller ? <span className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-2 py-0.5 text-xs font-semibold text-amber-950"><Star aria-hidden="true" className="h-3 w-3 fill-current" />Mais pedido</span> : null}
                </div>
              ) : null}
              {product.photo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/loja/${slug}/foto/${product.id}?v=${product.photo}`} alt="" loading="lazy" className="h-full w-full object-cover" />
              ) : (
                <span aria-hidden="true">{style.emoji}</span>
              )}
            </div>
            <h2 className="text-sm font-medium [overflow-wrap:anywhere]">{product.name}</h2>
            {product.description ? <p className="line-clamp-2 text-xs text-muted-foreground [overflow-wrap:anywhere]">{product.description}</p> : null}
            <p className="mt-auto text-base font-bold">
              {onPromo && product.list_price !== null ? <span className="sr-only">De {money(product.list_price)} por </span> : null}
              {money(price)}
              {onPromo && product.list_price !== null ? <s aria-hidden="true" className="ml-1.5 text-xs font-normal text-muted-foreground">{money(product.list_price)}</s> : null}
              {product.unit !== "un" ? <span className="font-normal text-muted-foreground"> / {product.unit}</span> : null}
            </p>
            {onPromo && product.promo_ends_ms !== null ? <p className="-mt-1 text-xs font-medium text-destructive">Promoção até {promoEndsLabel(product.promo_ends_ms)}</p> : null}
            {withAddons ? (
              <>
                {total ? <p className="text-xs text-muted-foreground">{total} no carrinho</p> : null}
                <Button type="button" size="sm" onClick={() => openPicker(product.id)} aria-label={`Adicionar ${product.name}`}>
                  Adicionar
                </Button>
              </>
            ) : plain ? (
              stepper(product.id, [], product.name, plain.quantity)
            ) : (
              <Button type="button" size="sm" onClick={() => adjust(product.id, [], 1)} aria-label={`Adicionar ${product.name}`}>
                Adicionar
              </Button>
            )}
          </li>
          );
        })}
        </ul>
      </div>

      <div className="grid gap-6 rounded-2xl border bg-card p-4 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto lg:[scrollbar-width:thin]">
        <section id="carrinho" aria-label="Carrinho" className="grid scroll-mt-20 gap-3">
          <h2 className="text-lg font-semibold">Seu carrinho</h2>
          {endedInCart.length ? (
            <p role="status" className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm">
              {endedInCart.length > 1 ? "As promoções" : "A promoção"} de {endedInCart.join(", ")} {endedInCart.length > 1 ? "acabaram" : "acabou"}. O preço já voltou ao normal no carrinho.
            </p>
          ) : null}
          {lines.length === 0 ? (
            <p className="text-sm text-muted-foreground">Seu carrinho está vazio. Adicione {um} {word} para fazer o pedido.</p>
          ) : (
            <ul className="grid gap-2">
              {lines.map((line) => (
                <li key={line.key} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3">
                  <div className="min-w-0 flex-1 basis-24">
                    <p className="text-sm font-medium [overflow-wrap:anywhere]">{line.name}</p>
                    <p className="text-xs text-muted-foreground">{money(line.unit * line.quantity)}</p>
                  </div>
                  {stepper(line.productId, line.addonIds, line.name, line.quantity)}
                  <Button type="button" variant="ghost" size="icon" aria-label={`Remover ${line.name}`} onClick={() => adjust(line.productId, line.addonIds, -line.quantity)}>
                    <Trash2 aria-hidden="true" />
                  </Button>
                  <Input
                    value={line.note}
                    maxLength={ITEM_NOTE_MAX}
                    placeholder="Observação (opcional)"
                    aria-label={`Observação para ${line.name}`}
                    onChange={(event) => setNote(line.key, event.target.value)}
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
          {lines.length && minOrder > 0 ? (
            <p className={`text-sm ${missing > 0 ? "font-medium" : "text-muted-foreground"}`}>
              Pedido mínimo {money(minOrder)}
              {missing > 0 ? ` · faltam ${money(missing)}` : " · atingido"}
            </p>
          ) : null}
        </section>

        {/* escondido (e não removido) para o que já foi digitado não se perder se o carrinho esvaziar */}
        <form action={formAction} onReset={keepInput} className={lines.length === 0 ? "hidden" : "grid gap-4"}>
          <h2 className="text-lg font-semibold">Finalizar pedido</h2>
          <input type="hidden" name="slug" value={slug} />
          <input type="hidden" name="openedAt" value={openedAt} />
          <input type="hidden" name="items" value={JSON.stringify(lines.map((line) => ({ product_id: line.productId, quantity: line.quantity, note: line.note, addons: line.addonIds, price: line.unit })))} />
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
            {payments.map((method) => (
              <label key={method.id} className="flex items-center gap-2 text-sm">
                <input type="radio" name="payment" value={method.id} required defaultChecked={payments.length === 1} className="h-4 w-4" />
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
          {status && !status.open ? (
            <p role="status" className="rounded-lg border bg-muted/30 p-3 text-sm">
              {status.blocked ? "A loja está fechada agora e não recebe pedidos fora do horário de funcionamento." : "A loja está fechada agora. Você pode enviar o pedido; ele será atendido quando abrir."}
            </p>
          ) : null}
          <FormMessage state={{ error: state.error }} />
          <SubmitButton state={state} pendingLabel="Enviando..." disabled={Boolean(status?.blocked) || missing > 0} className="h-12 w-full">
            {status?.blocked ? "Loja fechada" : missing > 0 ? `Faltam ${money(missing)} para o mínimo` : "Finalizar pedido"}
          </SubmitButton>
          <p className="text-center text-xs text-muted-foreground">O pedido vai direto para {info.company.name}.</p>
        </form>

      </div>

      {count > 0 ? (
        <a href="#carrinho" className="sticky bottom-3 flex h-12 items-center justify-between gap-3 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-lg lg:hidden">
          <span>Ver carrinho ({count})</span>
          <span>{money(subtotal)}</span>
        </a>
      ) : null}

      {/* a lista de adicionais abre numa gaveta, com a foto e a descrição do produto */}
      <Dialog open={Boolean(pickingProduct)} onOpenChange={(open) => { if (!open) setPicking(null); }}>
        <DialogContent container={wrap} className="max-w-md">
          {pickingProduct ? (
            <>
              <DialogTitle className="pr-6 leading-snug [overflow-wrap:anywhere]">{pickingProduct.name}</DialogTitle>
              <DialogDescription className="[overflow-wrap:anywhere]">{pickingProduct.description ?? money(livePrice(pickingProduct, clock))}</DialogDescription>
              {pickingProduct.photo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/loja/${slug}/foto/${pickingProduct.id}?v=${pickingProduct.photo}`} alt="" className="h-40 w-full rounded-lg object-cover" />
              ) : null}
              <fieldset className="grid min-w-0 gap-2 rounded-md border p-2">
                <legend className="px-1 text-xs font-medium">Adicionais</legend>
                {info.addons.map((addon) => (
                  <label key={addon.id} className="flex items-start gap-2 text-sm">
                    <input type="checkbox" checked={picked.includes(addon.id)} disabled={!picked.includes(addon.id) && picked.length >= MAX_ADDONS} onChange={() => toggleAddon(addon.id)} className="mt-0.5 h-4 w-4 shrink-0" />
                    <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{addon.name}</span>
                    <span className="shrink-0">+{money(addon.price)}</span>
                  </label>
                ))}
              </fieldset>
              <div className="flex flex-wrap gap-2">
                <Button type="button" onClick={() => confirmPicker(pickingProduct.id)} aria-label={`Adicionar ${pickingProduct.name} ao carrinho`}>
                  Adicionar ({money((Math.round(livePrice(pickingProduct, clock) * 100) + picked.reduce((sum, id) => sum + Math.round((addonById.get(id)?.price ?? 0) * 100), 0)) / 100)})
                </Button>
                <Button type="button" variant="ghost" onClick={() => setPicking(null)}>
                  Cancelar
                </Button>
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
