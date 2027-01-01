/** Texto do artigo "Sistema para loja de roupas" (mesmo formato simples dos outros artigos do código). Os valores dos exemplos são ilustrativos: sem "R$" no texto, que a guarda do blog barra. */
export const ROUPAS_MD = `Peça vendida que continua no estoque do caderno, reposição feita no feeling e cliente fiel que ninguém reconhece na porta. Em uma loja de roupas pequena, essa rotina custa venda e dinheiro parado em prateleira. Um sistema para loja de roupas liga a peça ao estoque, à venda e ao cliente. Este guia mostra o que ele precisa controlar, como o Prime Ges faz isso e o que ele não faz, como a grade de tamanho e cor.

## O que um sistema para loja de roupas precisa controlar?

Quatro coisas, nesta ordem:

- **As peças:** o que você vende, por quanto e quanto custou.
- **O estoque:** quantas peças restam e quando repor.
- **As vendas:** à vista, no fiado ou com desconto, baixando o estoque sozinho.
- **Os clientes:** quem compra, quanto e com que frequência.

Quando essas quatro partes conversam entre si, a venda de uma camiseta já baixa o estoque, entra no caixa e aparece no histórico da cliente. Quando cada uma vive em um caderno, você descobre que a peça acabou quando a cliente já está no balcão.

## Como cadastrar as peças da loja?

No Prime Ges, escolha o ramo **Loja de roupas** no cadastro da empresa e o menu passa a usar os nomes da sua rotina: **Peças**, **Estoque de peças** e **Compra de peças**. As categorias sugeridas são Feminino, Masculino, Infantil, Calçados e Acessórios, e você pode criar as suas.

Cada peça guarda:

- nome, código interno (SKU) e código de barras;
- preço de venda e custo;
- estoque mínimo, para o alerta de reposição;
- uma foto, que aparece no catálogo online.

## Como ficam o tamanho e a cor de cada peça?

Este é o limite mais importante: o Prime Ges não tem grade de tamanho e cor. Cada combinação é cadastrada como uma peça separada, por exemplo:

- Camiseta básica P preta;
- Camiseta básica M preta;
- Camiseta básica M branca.

Dá certo para uma loja pequena, que tem poucos modelos e poucas variações. Quem trabalha com muitos modelos e muita variação vai ter uma lista longa e precisa decidir se esse trabalho compensa. Um padrão de nome ajuda: modelo, tamanho e cor, sempre na mesma ordem. Assim a busca na hora da venda encontra a peça pelo nome, pelo código ou pelo código de barras.

![As variações de uma camiseta: cada tamanho e cor é uma peça com o seu estoque](img:2)

## Como saber o lucro de cada peça?

Preço de venda sem custo é achismo. Com o custo cadastrado, o relatório de vendas mostra a margem de cada item vendido.

Exemplo ilustrativo, com valores em reais:

| Item | Valor |
| --- | --- |
| Preço de venda da peça | 90 |
| Custo da peça | 40 |
| Margem por peça | 50 |
| Margem de 10 peças vendidas | 500 |

![Custo, preço de venda e margem de uma peça](img:3)

Se uma peça vende bastante e deixa pouca margem, vale rever o preço ou o fornecedor. Para formar o preço, veja [como calcular o preço de venda](/blog/como-calcular-o-preco-de-venda). O relatório avisa quando há venda de peça sem custo cadastrado, porque a margem dela fica incompleta.

## Como controlar o estoque e saber quando repor?

O estoque de cada peça muda sozinho: a venda baixa, a compra recebida soma. Os outros movimentos você registra à mão, com o motivo.

- **Saldo inicial:** ao começar, lance quanto você tem de cada peça.
- **Compra de peças:** o pedido ao fornecedor entra no estoque quando você marca como recebido e gera a conta a pagar.
- **Ajuste manual:** para peça perdida, defeito ou contagem diferente, com o motivo registrado.
- **Estoque baixo:** a tela de estoque mostra quantas peças estão abaixo do mínimo, e você filtra só essas.

Uma vez por trimestre, confira o que está na prateleira com o que está no sistema. O passo a passo está em [como fazer inventário de estoque](/blog/como-fazer-inventario-de-estoque).

## Como vender à vista, no fiado ou com desconto?

Na **venda**, você escolhe o cliente, busca as peças pelo nome, pelo código ou pelo código de barras, aplica o desconto e registra a forma de pagamento. Concluída a venda, o estoque baixa e o valor entra no caixa.

Para o fiado, a venda aceita pagamento parcial: o sistema guarda o saldo que falta. Exemplo ilustrativo, com valores em reais:

| Item | Valor |
| --- | --- |
| Venda da cliente | 180 |
| Entrada paga na hora | 80 |
| Saldo que falta receber | 100 |

Quando a cliente volta e paga, você registra o pagamento sobre o saldo, e o sistema sugere o valor que está em aberto. O Financeiro mostra o que ainda falta receber, e cada cliente tem o seu extrato.

## E a troca e a devolução?

O Prime Ges não tem um fluxo de troca. O que existe é o cancelamento da venda: ela é cancelada com um motivo, e as peças que a venda baixou voltam ao estoque. Para uma troca, cancele a venda e faça uma nova com a peça escolhida. Se a cliente trocou só uma peça de uma compra grande, avalie se esse caminho não dá mais trabalho do que ajuda.

## Como fazer o cliente voltar à loja?

Quem já comprou compra de novo, se a loja se lembrar dele. O histórico de cada cliente mostra o que ele comprou e quando. O **ranking** de clientes mostra quem mais compra, e a **fidelidade** dá pontos por compra, com níveis e campanhas. A loja decide as regras e as recompensas.

As mensagens de WhatsApp abrem com o texto pronto. Nada é enviado sozinho: você lê e decide cada envio.

## Dá para vender pelo catálogo online?

Dá. Marque as peças que devem aparecer, e o Prime Ges monta uma página pública com fotos, preços e carrinho. A cliente escolhe as peças e envia o pedido, que fica salvo no sistema, e ela também pode mandar o resumo pelo WhatsApp. Você acompanha o pedido por etapas, do novo ao concluído.

Há limites: o catálogo não cobra a cliente pela internet nem confirma pagamento, e o pedido não vira venda sozinho. Você fecha a venda no sistema quando combinar tudo com a cliente. Veja também [catálogo ou cardápio online para receber pedidos](/duvidas/catalogo-ou-cardapio-online-para-receber-pedidos).

## Como escolher um sistema para loja de roupas?

| Pergunta | Por que importa |
| --- | --- |
| A venda baixa o estoque sozinha? | Você deixa de vender peça que acabou. |
| Dá para cadastrar custo e ver a margem? | O preço deixa de ser achismo. |
| Como o sistema trata tamanho e cor? | Decide o tamanho do trabalho de cadastro. |
| Aceita venda parcial e fiado? | Você sabe quem deve e quanto. |
| Avisa quando o estoque está baixo? | Você repõe antes de faltar. |
| Tem fidelidade e histórico do cliente? | A cliente fiel é reconhecida. |
| Como será emitida a nota? | Alguns sistemas não fazem isso. |

O Prime Ges não emite nota fiscal. Se a sua loja precisa emitir, use o emissor indicado pelo contador. O sistema também não tem grade de tamanho e cor, nem etiqueta de preço, nem leitor de código de barras próprio, e funciona pela internet, separando o acesso de proprietário, administrador e funcionário.

## Como começar a usar na sua loja de roupas?

1. Escolha o ramo **Loja de roupas** no cadastro da empresa.
2. Defina o padrão de nome das peças: modelo, tamanho e cor.
3. Cadastre as peças mais vendidas, com preço, custo e estoque mínimo.
4. Lance o saldo inicial de cada peça.
5. Passe a registrar as vendas no sistema, a partir de um dia combinado.
6. Cadastre o resto das peças aos poucos e, depois de um mês, olhe o ranking de clientes e a margem por peça.

Não tente cadastrar a loja inteira de uma vez. Comece pelo que mais sai e vá completando. Veja também a resposta curta sobre [sistema para loja de roupas](/duvidas/sistema-para-loja-de-roupas).

## Perguntas frequentes

### O sistema tem grade de tamanho e cor?

Não. Cada tamanho e cada cor é cadastrado como uma peça separada, com o seu próprio estoque. Um padrão de nome mantém a lista organizada.

### Dá para usar o código de barras das peças?

Dá para cadastrar o código de barras e buscar a peça por ele na hora da venda. O sistema não imprime etiquetas.

### Posso vender fiado?

Pode. A venda aceita pagamento parcial, o sistema guarda o saldo e você registra os pagamentos conforme a cliente paga.

### O sistema avisa quando a peça está acabando?

Sim. Defina o estoque mínimo de cada peça, e a tela de estoque mostra as que estão abaixo dele.

### Preciso instalar algum programa?

Não. O Prime Ges funciona pelo navegador, no celular ou no computador, e pode ser adicionado à tela inicial.
`;
