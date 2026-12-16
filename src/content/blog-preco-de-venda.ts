/** Texto do artigo "Como calcular o preço de venda" (mesmo formato simples do artigo de lembrete, em blog-lembrete.ts). */
export const PRECO_DE_VENDA_MD = `Muita gente define o preço olhando o do concorrente ou dobrando o que pagou. Às vezes funciona, às vezes o negócio vende o mês inteiro e não sobra nada. Saber como calcular o preço de venda é o que separa um preço que paga as contas de um preço no chute. Este guia mostra a conta passo a passo, explica markup e margem de lucro e traz exemplos em números para produtos e serviços.

## O que entra no preço de venda?

O preço de venda é o valor que o cliente paga. Ele precisa cobrir cinco coisas:

- **Custo do que foi vendido:** o valor da mercadoria, somado ao frete e a outros gastos para ela chegar até você.
- **Impostos:** o que o seu negócio recolhe sobre as vendas, conforme o regime tributário.
- **Taxas da venda:** cartão, maquininha, comissão e o que mais só existe quando você vende.
- **Despesas fixas:** aluguel, energia, internet, salários, sua retirada e outras contas que chegam mesmo num mês fraco.
- **Lucro:** o que sobra para o negócio crescer e atravessar imprevistos.

Se o preço deixa uma dessas partes de fora, alguém paga a diferença. Quase sempre é o dono.

## Como calcular o preço de venda em 5 passos?

### Passo 1: descubra o custo real

Some o preço pago ao fornecedor com frete, embalagem e perdas que já são esperadas. Uma peça comprada por 37 reais, com 3 reais de frete rateado, custa 40 reais, e não 37.

### Passo 2: transforme as despesas fixas em porcentagem

Divida as despesas fixas de um mês pelo faturamento do mesmo mês. Se as despesas somam 4.200 reais e você vende 20.000 reais, elas consomem 21% de cada venda. Use a média de alguns meses para não se guiar por um mês fora do normal.

### Passo 3: anote impostos e taxas

Levante quanto de cada venda vai para impostos e para a forma de pagamento. No exemplo deste guia, 6% de impostos e 3% de taxa do cartão. São números ilustrativos: confira os seus com o contador e no contrato da maquininha.

### Passo 4: defina o lucro que você quer

Escolha uma porcentagem sobre o preço. No exemplo, 20%. Ela precisa ser possível no seu mercado, e isso você confere no fim da conta.

### Passo 5: faça a divisão

Some todas as porcentagens e divida o custo pelo que falta para chegar a 100%:

> Preço de venda = custo ÷ (1 − soma das porcentagens)
> Soma: 6% + 3% + 21% + 20% = 50%
> Preço: 40 ÷ (1 − 0,50) = 40 ÷ 0,50 = 80 reais

Para conferir, veja para onde vai cada real dos 80:

| Parte do preço | % do preço | Valor em reais |
| --- | --- | --- |
| Custo da mercadoria | 50% | 40,00 |
| Impostos | 6% | 4,80 |
| Taxa do cartão | 3% | 2,40 |
| Despesas fixas | 21% | 16,80 |
| Lucro | 20% | 16,00 |
| Preço de venda | 100% | 80,00 |

## Por que somar uma porcentagem ao custo dá errado no preço de venda?

É o erro mais comum. A pessoa pensa: as porcentagens somam 50%, então coloco 50% em cima do custo. O preço fica em 60 reais. Só que impostos, taxas e despesas são calculados sobre os 60, e não sobre os 40:

- Impostos, taxa e despesas: 30% de 60, ou 18 reais.
- Custo: 40 reais.
- Sobra: 2 reais.

Quem esperava ganhar 20% fica com pouco mais de 3%. Qualquer atraso ou perda transforma a venda em prejuízo.

![Somar 50% ao custo deixa 2 reais de lucro; dividir pela conta certa deixa 16](img:2)

## Qual é a diferença entre margem de lucro e markup?

Os dois falam do mesmo dinheiro, medido de pontos diferentes.

- **Markup** é o multiplicador aplicado ao custo para chegar ao preço. No exemplo, 80 ÷ 40 = 2.
- **Margem bruta** é quanto do preço sobra depois do custo da mercadoria. No exemplo, 40 dos 80 reais, ou 50%.
- **Margem de lucro líquida** é o que sobra depois de tudo. No exemplo, 16 dos 80 reais, ou 20%.

Para saber o markup que entrega uma margem bruta, divida 1 por (1 − margem):

| Margem bruta desejada | Markup | Custo de 40 vira |
| --- | --- | --- |
| 20% | 1,25 | 50,00 |
| 30% | 1,43 | 57,14 |
| 40% | 1,67 | 66,67 |
| 50% | 2,00 | 80,00 |
| 60% | 2,50 | 100,00 |

Repare que um markup de 1,5 não dá 50% de margem, e sim cerca de 33%. Confundir os dois faz o preço sair baixo sem ninguém perceber.

## Como calcular o preço de venda de um serviço?

No serviço, o que se vende é principalmente tempo. Primeiro, descubra quanto custa a sua hora: some as despesas fixas, com a sua retirada, e divida pelas horas que você realmente consegue vender no mês. Horas paradas, deslocamento e conversa sem cobrança ficam de fora.

Com 6.000 reais de despesas e 120 horas vendidas, a hora custa 50 reais. Um atendimento de uma hora que usa 10 reais de material custa 60. Como as despesas fixas já estão na hora, na divisão entram só impostos (6%), taxa (3%) e lucro (16%), que somam 25%:

> Preço do serviço = 60 ÷ (1 − 0,25) = 80 reais

Não conte as despesas duas vezes: ou elas entram no custo da hora, ou entram como porcentagem. Para apresentar o valor ao cliente, veja [como montar um orçamento que o cliente aprova](/blog/como-montar-orcamento-que-o-cliente-aprova).

## O que o desconto faz com o preço de venda?

No produto de 80 reais, um desconto de 10% leva o preço para 72. Impostos e taxa acompanham e caem para 6,48 reais. O custo continua 40, e a parte das despesas fixas, 16,80. O lucro, que era de 16 reais, passa a 8,72.

O desconto foi de 10%, mas o lucro caiu cerca de 45%. Como as despesas fixas do mês não mudam, para fechar o mês com o mesmo resultado seria preciso vender quase 30% a mais de unidades. Antes de liberar desconto, saiba qual é o seu limite e combine com quem atende.

![Um desconto de 10% no preço de 80 reais reduz o lucro de 16 para 8,72](img:3)

## Como saber se o preço de venda funciona no mercado?

A conta mostra o menor preço que entrega o resultado desejado. Depois, compare com o que o cliente encontra por aí. Se o seu ficou muito acima, há três caminhos: comprar melhor, reduzir despesas ou mostrar por que vale mais, com prazo, atendimento e qualidade. Se ficou abaixo do mercado, talvez haja espaço para cobrar mais. Copiar o preço do vizinho sem saber o seu custo é assumir a conta de um negócio que você não conhece.

## Como acompanhar preço de venda e margem no Prime Ges?

O Prime Ges é um sistema de gestão online que ajuda a manter os números da precificação em dia:

- Em **Produtos** e **Serviços**, você cadastra o preço de custo e o preço de venda, e o sistema mostra a margem em reais e em porcentagem sobre a venda. Se o custo passar o preço, ele avisa que a margem está negativa.
- Ao receber uma **compra**, o custo do produto é atualizado com o valor daquela compra.
- Em **Relatórios**, a parte de vendas mostra a margem dos itens vendidos e avisa quando houve venda sem custo cadastrado.
- Em **Financeiro**, você acompanha receitas e despesas do período, que servem para calcular o peso das despesas fixas.

A margem mostrada pelo sistema é a bruta: não desconta impostos, taxas nem despesas, e ele não calcula markup nem escolhe o preço por você. A decisão continua sua, com a conta deste guia. Conheça a parte de [produtos e estoque na página de recursos](/recursos#mercadoria) e, se quiser entender o conjunto, leia sobre [ERP para pequenas empresas](/blog/erp-para-pequenas-empresas).

## Quais erros de precificação mais acontecem?

- Esquecer frete, embalagem e perdas no custo.
- Não incluir a própria retirada nas despesas.
- Usar o mesmo markup para tudo, inclusive para item que encalha.
- Não revisar o preço quando o fornecedor aumenta.
- Vender no cartão parcelado sem considerar a taxa maior.
- Olhar só o faturamento e não acompanhar quanto sobra. O [fluxo de caixa em 7 passos](/blog/como-fazer-fluxo-de-caixa-em-7-passos) ajuda nessa parte.

## Perguntas frequentes

### Qual é a margem de lucro ideal?

Não existe um número único. Varia com o ramo, o giro do produto e o tamanho das despesas. Um item que vende todo dia suporta margem menor que um que fica meses parado.

### Posso usar o mesmo preço no dinheiro e no cartão?

Pode. Nesse caso, considere a taxa do cartão na conta, para não ter surpresa quando a maioria pagar assim. Se preferir preços diferentes por forma de pagamento, informe o cliente com clareza.

### Com que frequência devo revisar o preço de venda?

Sempre que o custo, os impostos, as taxas ou as despesas mudarem. Sem mudança visível, uma revisão a cada poucos meses evita que o preço fique velho.

### O frete da compra entra no preço de venda?

Entra. Se você paga para a mercadoria chegar, esse valor faz parte do custo. Divida o frete entre os itens da compra antes de fazer a conta, em vez de tratar como despesa solta.

### Preciso calcular o preço de cada produto?

Comece pelos que mais vendem e pelos mais caros. Os demais podem seguir um markup por grupo, revisto de tempos em tempos.
`;
