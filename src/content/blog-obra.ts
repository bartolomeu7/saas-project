/** Texto do artigo "Controle financeiro de obra e reforma" (mesmo formato simples dos outros artigos do código). Os valores do exemplo são ilustrativos: sem "R$" no texto, que a guarda do blog barra. */
export const OBRA_MD = `Orçamento combinado no WhatsApp, material comprado no balcão sem anotar e a diária da turma lembrada só na sexta-feira. Em obra pequena e reforma, muita gente trabalha assim, e é assim que o lucro some sem ninguém ver. Este guia mostra como fazer o controle financeiro de uma obra, do orçamento ao pagamento da turma, com um exemplo de conta e com o que o Prime Ges ajuda a organizar (e o que ele não faz).

## Por que a obra pequena perde dinheiro sem ninguém perceber?

Obra e reforma têm muitas saídas pequenas e poucas anotações. Os vazamentos mais comuns são quatro:

- **Orçamento sem registro.** O cliente diz que combinou outro valor ou outro serviço, e não há papel para conferir.
- **Material sem conta.** Cimento, areia e tinta são comprados em lojas diferentes, e metade nunca entra na conta da obra.
- **Diária de cabeça.** Quem trabalhou, quantos dias e quanto já foi adiantado viram lembrança.
- **Cliente que pagou uma parte.** Ninguém sabe ao certo quanto já entrou e quanto falta receber.

Nenhum deles pede um programa complicado. Pedem um hábito: registrar cada valor no dia em que ele acontece.

## O que entra no orçamento de uma obra ou reforma?

Um bom orçamento separa o preço em partes que você consegue conferir depois:

- **Mão de obra:** quem faz o serviço, quantos dias e o valor da diária ou do serviço fechado.
- **Material:** o que será comprado, em que quantidade e a que preço.
- **Transporte e descarte:** frete, caçamba de entulho, ferramenta alugada.
- **Imprevistos:** uma reserva para o que aparece depois que a parede é aberta.
- **Margem:** o que sobra para a empresa depois de pagar tudo.
- **Validade:** por quantos dias o preço vale, porque o material muda de preço.

No Prime Ges, o **Orçamento de obra** aceita serviços, materiais e itens livres, mostra o total e gera um PDF para você enviar ao cliente. Cada orçamento guarda a situação: rascunho, enviado, aprovado ou recusado, e o enviado que passou da validade aparece como vencido. Para uma obra parecida com outra, dá para duplicar o orçamento e ajustar os valores. Veja mais em [como montar um orçamento que o cliente aprova](/blog/como-montar-orcamento-que-o-cliente-aprova).

## Como chegar ao preço de uma reforma sem chutar?

Some os custos, acrescente a reserva de imprevistos e só então aplique a margem. A margem faz parte do preço final, por isso a conta é uma divisão, não a soma de uma porcentagem. A diferença está explicada em [como calcular o preço de venda](/blog/como-calcular-o-preco-de-venda).

Exemplo ilustrativo: a reforma de um banheiro, com dois pedreiros por sete dias e diária de 300 reais cada um. Os valores abaixo são em reais.

| Item | Valor |
| --- | --- |
| Mão de obra (2 pedreiros x 7 dias x 300) | 4.200 |
| Material | 5.300 |
| Transporte e descarte de entulho | 300 |
| Custo direto | 9.800 |
| Imprevistos (8%) | 784 |
| Custo com imprevistos | 10.584 |
| Preço de venda (margem de 20%) | 13.230 |
| Lucro esperado | 2.646 |

O preço de 13.230 sai de 10.584 dividido por 0,80, que é 100% menos a margem de 20%. Se você apenas somasse 20% ao custo, chegaria a 12.700,80, e a margem de verdade ficaria perto de 17%.

Os números mudam com a região, o tipo de obra e a época: troque as linhas pelos seus valores.

## Como receber em etapas sem perder a conta?

Obra longa raramente é paga de uma vez. Combine as parcelas antes de começar e ligue cada uma a uma etapa concluída. Com o mesmo preço do exemplo:

| Etapa | Percentual | Valor |
| --- | --- | --- |
| Entrada | 40% | 5.292 |
| Meio da obra | 30% | 3.969 |
| Entrega | 30% | 3.969 |
| Total | 100% | 13.230 |

A entrada de 40% quase cobre o material (5.300). Assim você não financia a obra do próprio bolso.

No Prime Ges, a **Cobrança** guarda o serviço feito e o que já foi recebido. A cada pagamento, registre o valor que entrou: a tela já sugere o que falta, e o saldo mostra quanto ainda precisa receber. O orçamento aprovado não vira cobrança sozinho: você lança a cobrança quando começa a receber.

![Entrada, meio da obra e entrega: o mesmo preço dividido em três recebimentos](img:2)

O sistema registra o dinheiro, não o andamento da obra. Ele não monta cronograma nem faz medição: quem decide que uma etapa terminou é você.

## Como controlar o material da obra?

Material é a maior parte do custo e a que mais escapa. Para não perder o controle:

1. Cadastre os materiais que mais compra (cimento, areia, tijolo, tinta) com o preço de cada um, em **Materiais**.
2. Faça o pedido na loja de material pelo sistema, em **Compra de material**.
3. Ao receber, confirme o que chegou: a quantidade entra no **Estoque de material** e a conta a pagar à loja é criada.
4. O que sobrar ou sumir na obra você acerta com um ajuste manual, com o motivo anotado.

O estoque mostra o saldo de cada material e avisa quando ele está acabando, para você comprar antes de a obra parar.

![Do pedido à loja de material até a conta a pagar: pedido, recebimento, estoque e conta a pagar](img:3)

## Como pagar a turma sem se perder nas diárias?

Quem trabalha por diária precisa de três registros: os dias trabalhados, os adiantamentos e o que já foi pago. Em **Funcionários e diárias**, o Prime Ges guarda o cadastro de cada pessoa, a presença, os vales e o fechamento do pagamento. Quando o pagamento é por diária, o valor sai de valor da diária vezes dias trabalhados, e os vales em aberto aparecem no fechamento.

O sistema organiza o pagamento do dia a dia. Ele não substitui holerite, eSocial nem o contador.

## Como saber se a obra deu lucro?

Compare três números de cada obra: o que você orçou, o que recebeu do cliente e o que gastou em material e diárias. O **Financeiro** mostra contas a pagar e a receber, o **Caixa do dia** mostra o que entrou e saiu hoje e os **Resultados** mostram o resultado da empresa no período. Para a rotina do dinheiro como um todo, veja [como fazer fluxo de caixa em 7 passos](/blog/como-fazer-fluxo-de-caixa-em-7-passos).

Há um limite importante: o resultado não sai separado por obra. Ele junta tudo o que a empresa vendeu e gastou no período. Quem toca várias obras ao mesmo tempo pode guardar o orçamento de cada uma e, no fim, somar à mão o que gastou com material e diárias daquele cliente.

## Como escolher um sistema para controle financeiro de obra?

| Pergunta | Por que importa |
| --- | --- |
| O orçamento sai em PDF, com serviço e material? | O cliente confere, e você tem o registro. |
| Dá para registrar o pagamento em partes? | Obra é paga em etapas. |
| A compra de material cria a conta a pagar? | Evita esquecer a loja de material. |
| Controla diária e vale da turma? | A folha da obra é quase toda diária. |
| Funciona no celular? | Você está na obra, não no escritório. |
| Há controle de quem acessa o quê? | O encarregado não precisa ver o lucro. |
| Como será emitida a nota? | Alguns sistemas não fazem isso. |

O Prime Ges não emite nota fiscal. Se a sua empresa precisa emitir, use o emissor indicado pelo contador. O sistema funciona pela internet e separa o acesso de proprietário, administrador e funcionário.

## Como começar a usar na sua empresa de obras?

1. Escolha o ramo **Construção civil** no cadastro da empresa: o menu passa a usar nomes da obra, como Orçamento de obra, Compra de material e Funcionários e diárias.
2. Cadastre os serviços que você vende e os materiais que mais compra.
3. Cadastre a turma e o valor da diária de cada pessoa.
4. Faça o próximo orçamento no sistema e envie o PDF ao cliente.
5. Lance cada pagamento do cliente no dia em que ele entra.

Comece pelo próximo orçamento e vá completando conforme aparece. Para ver o que muda no menu, leia [para quem o Prime Ges serve](/para-quem-e) e a resposta curta sobre [sistema para construção civil](/duvidas/sistema-para-construcao-civil).

## Perguntas frequentes

### O Prime Ges faz medição de obra ou cronograma?

Não. Ele cuida do orçamento, do dinheiro, do material e da turma. O andamento físico da obra continua com você.

### Serve para quem faz reforma sozinho, sem equipe?

Serve. O orçamento em PDF, a cobrança com saldo e o controle de material ajudam mesmo com uma pessoa só.

### O orçamento aprovado vira cobrança sozinho?

Não. Você lança a cobrança quando começa a receber. O orçamento guarda o que foi combinado, e a cobrança guarda o que foi recebido.

### O sistema emite as notas da obra?

Não. O Prime Ges não emite nota fiscal e não substitui o contador. Use o emissor que ele indicar.

### Preciso instalar algum programa ou ter internet na obra?

Não precisa instalar: o Prime Ges funciona pelo navegador, no celular ou no computador, e pode ser adicionado à tela inicial. Ele depende de conexão com a internet para abrir e salvar.
`;
