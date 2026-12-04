<!-- A HU não é um arquivo do repositório: é uma issue com a label historia (ADR-006). Copie para o corpo da issue o trecho de "## História" até antes da linha "---", troque os textos entre < > e apague os comentários. Título da issue: "historia: <resumo>", em minúsculas e sem ponto final. Com agente, use a skill escrever-historia. -->

## História

Como <perfil>, quero <ação>, para <benefício>.

<!-- Um perfil e um benefício. O perfil é quem usa de fato ("cliente que faz pedido pelo celular"), não "usuário". A ação diz o que a pessoa quer conseguir, não a tela ou o botão. O benefício diz por que isso importa para ela; se ele repete a ação, ainda não é o benefício. -->

## Contexto

<Como se sabe que a necessidade existe (pedido do cliente, conversa com data, reclamação, dado de uso) e o que a pessoa faz hoje sem isso.>

<!-- Cite as HUs relacionadas (#N) e, se a HU for gerar mais de uma spec, diga como ela se divide. -->

## Critérios de aceite

- [ ] <o que quem usa consegue fazer ou ver, em linguagem de negócio>
- [ ] <inclua o que acontece quando dá errado: o que a pessoa vê se faltar dado, se não puder, se não houver nada>

<!-- Do ponto de vista de quem usa ("vejo o total do pedido antes de pagar"), sem tela, endpoint, campo ou tabela: isso é da spec, que detalha cada critério em CA-N (Dado / Quando / Então). Três a sete critérios; mais que isso costuma ser duas HUs. -->

## Fora do escopo

- <o que parece fazer parte desta história e não entra agora>

---

Conferência antes de criar a issue (INVEST):

- [ ] **Independente:** pode ser entregue sem esperar outra HU; a dependência que existir está no Contexto
- [ ] **Negociável:** diz a necessidade, não a solução; nada de tela, tecnologia ou campo
- [ ] **Valiosa:** o benefício é de quem usa, não do time ou do sistema
- [ ] **Estimável:** dá para dizer o tamanho (XS a XL); se não dá, falta informação no Contexto
- [ ] **Pequena:** cabe numa iteração e tem até sete critérios; maior que isso, divida
- [ ] **Testável:** cada critério tem um resultado que alguém consegue conferir
- [ ] "Fora do escopo" tem pelo menos um item
