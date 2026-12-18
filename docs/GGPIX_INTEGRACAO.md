# GGPix (GGPIXAPI) — gateway de pagamento (Pix)

Terceiro gateway das assinaturas, ao lado da [MisticPay](MISTICPAY_INTEGRACAO.md) e da [SyncPay](SYNCPAY_INTEGRACAO.md). O super
administrador escolhe qual recebe as **novas** cobranças em **/admin/integrations → Gateway de pagamento ativo**. Publicar este
código **não** troca o gateway ativo. Documentação do provedor: <https://ggpixapi.com/docs>.

## Como funciona

| Etapa | O que acontece |
|---|---|
| Cobrança | `POST https://ggpixapi.com/api/v1/pix/in` (cabeçalho `X-API-Key`) com `amountCents`, `description`, `payerName`, `payerDocument`, `externalId` (= id do pagamento) e `webhookUrl`. Do retorno saem o `id` e o `pixCopyPaste`; o QR Code é gerado no nosso servidor. |
| Aviso | `POST https://primeges.com.br/api/webhooks/ggpix`, evento `PIX_IN`. Exige `X-Webhook-Signature` (HMAC-SHA256, até 5 minutos). |
| Confirmação | O aviso só diz qual pagamento olhar. Estado e valor vêm de `GET /transactions/{id}`; só `COMPLETE` com o valor do plano libera o acesso. |
| Contingência | “Já paguei” (a partir de 30 s, até 30 consultas), “Reverificar” e “Reconciliar pendentes” no admin. |

`COMPLETE` → pago · `PENDING` → pendente · `FAILED` → falhou · `CANCELED` → cancelado · outros → ignorados.

## Configuração (uma vez)

1. Crie a conta na GGPIX e gere a **API Key**.
2. No painel dela, em **Credenciais e Webhooks → aba Webhooks**: cadastre `https://primeges.com.br/api/webhooks/ggpix` e ative a
   **assinatura HMAC** com um segredo de pelo menos 16 caracteres. Sem a assinatura o site recusa o aviso.
3. Em `E:\primeges-local\site.env`, preencha `GGPIX_API_KEY` e `GGPIX_WEBHOOK_SECRET`. Nunca cole em chat, repositório ou print.
4. Recrie o container web (`docker compose up -d web`, em `E:\primeges-local`).
5. Em **/admin/integrations** o cartão da GGPix sai de “Sem credenciais”. Só então troque o gateway.

Domínio reserva oficial, se o principal cair: `GGPIX_API_BASE_URL=https://ggatepixapi.com/api/v1`.

## Homologação (não há sandbox nem chave de teste)

O primeiro teste é com Pix real no valor de um plano:

1. Troque o gateway para GGPix, gere o Pix numa empresa de teste e confira o QR Code e o copia e cola.
2. Pague. Confira em /admin/integrations a entrega “Processado” e, na assinatura, o novo vencimento.
3. Se a entrega não aparecer, use “Já paguei”. Se der “valor divergente”, a consulta não devolve o valor em centavos (ver abaixo).
4. Volte o gateway se algo falhar. Cobranças já criadas seguem no gateway em que nasceram.

## O que a documentação não diz (só um pagamento real prova)

- A unidade de `amount` na consulta (o código assume centavos, pelo exemplo).
- Se a assinatura também vai no aviso enviado ao `webhookUrl` de cada cobrança. A URL do painel é a que garante.
- Valor mínimo/máximo por cobrança além de R$ 1,00, validade do QR Code e a taxa (confira no painel).
- A GGPIX repete o aviso por cerca de 30 s e desiste: se o site estiver reiniciando nessa hora, vale a contingência.

## Banco (migration `20261219000000_ggpix_gateway.sql`)

Acrescenta `ggpix` (só Pix) ao índice de cobrança aberta e às funções de reserva, confirmação, painel, reconciliação e gateway
ativo. Reversão: `supabase/rollback/20261219000000_ggpix_gateway.down.sql`. A Política de Privacidade passa à rc.7
(`20261219010000_legal_rc7.sql`), que **pede novo aceite a todos os usuários**.

Testes: `tests/unit/ggpix.test.mjs`, `tests/sql/ggpix_gateway.sql`.
