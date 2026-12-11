# SPEC-031 · Mostrar a quantidade da doação na proposta

- **Situação:** aprovada
- **Dono:** @rafasdoliveira
- **Autor:** @rafasdoliveira
- **Aprovada por:** @rafasdoliveira, 2026-12-11
- **Data:** 2026-12-11
- **HU:** #290
- **Issue:** —
- **Tipo:** feat
- **Área:** contratos, api e web, módulo `conexoes`: lista, painel e detalhe da proposta, e os e-mails da proposta e do lembrete
- **Origem:** revisão de interface de 2026-12-11, com @rafasdoliveira
- **ADRs relacionados:** ADR-008, ADR-018, ADR-026, ADR-029

## Problema

A instituição responde à proposta sem saber quanto vai receber. A tela e o e-mail dizem "3 itens", que conta os produtos diferentes da oferta: 50 pacotes iguais aparecem como "1 item". Mesmo assim, o aceite pergunta quanto da doação atende a necessidade, em kg, pacotes ou outra unidade, e a resposta vira um chute que fecha ou deixa aberta a necessidade.

## Quem usa

- **Responsável pela instituição** (perfil `instituicao`, conta aprovada), quase sempre no celular, com prazo curto para responder.
- **Doador** não vê nada novo.

## Contratos e integrações

Nenhum endpoint novo: duas respostas de `packages/contratos/src/conexoes.ts` ganham campos, que saem dos itens já gravados na oferta. Sem migration.

| Método | Caminho               | Uso                                                                                             |
| ------ | --------------------- | ----------------------------------------------------------------------------------------------- |
| GET    | `/api/propostas`      | Cada proposta ganha `unidades` (inteiro) e `pesoEmKg` (número), os totais da doação             |
| GET    | `/api/propostas/{id}` | Os mesmos totais e `produtos`, uma lista de `{ quantidade, pesoDaUnidade }`, um por item da oferta |

- **Totais:** `unidades` é a soma das quantidades; `pesoEmKg`, a soma de quantidade × peso da unidade, arredondada para o grama.
- **Ordem de `produtos`:** do maior peso (quantidade × peso da unidade) para o menor; no empate, a maior quantidade primeiro.
- **`itens` continua na resposta**, para não quebrar o app que ficou aberto na versão anterior.
- **Como se escreve:** peso em kg, com vírgula, ponto de milhar e até 3 casas, sem zeros à direita ("0,15 kg", "1.200 kg"); abaixo de 0,001 kg, "menos de 0,001 kg". "1 unidade" no singular.
- O peso é o da unidade como vai embalada (ADR-018), por isso o detalhe diz "com a embalagem".

## Critérios de aceite

Doação usada nos exemplos, salvo quando o critério diz outra: 50 unidades de 1 kg e 20 unidades de 0,5 kg.

**Antes de aceitar**

- **CA-1** · Dado uma proposta `pendente` dessa doação, quando a instituição abre `/instituicao/propostas/{id}`, então a seção "Quanto você vai receber" mostra, acima de "Aceitar", as linhas "50 unidades de 1 kg" e "20 unidades de 0,5 kg" e o total "70 unidades · 60 kg no total, com a embalagem"; o texto "2 itens" não aparece.
- **CA-2** · Dado uma doação com um só produto, 50 unidades de 1 kg, quando a instituição abre a proposta, então a seção mostra só "50 unidades de 1 kg" e "50 kg no total, com a embalagem".
- **CA-3** · Dado a proposta do CA-1, quando a instituição clica em "Aceitar", então a seção "Quanto você vai receber" continua na tela, antes do campo "Quanto desta doação atende a necessidade?", também depois de um erro no campo.
- **CA-4** · Dado uma proposta já respondida, vencida ou devolvida, quando a instituição a abre, então a seção aparece com o título "Quantidade da doação" e as mesmas linhas.

**Na lista e no e-mail**

- **CA-5** · Dado uma proposta dessa doação, quando a instituição abre "Propostas", então o item, pendente ou em "Respondidas", mostra "70 unidades · 60 kg"; o painel `/instituicao` mostra o mesmo em "Precisa de você".
- **CA-6** · Dado uma proposta criada, quando a api envia o e-mail da proposta ou o lembrete, então o texto traz "Quantidade: 70 unidades · 60 kg" no lugar de "Itens: 2".

**Anonimato, permissões e bordas**

- **CA-7** · Dado qualquer proposta, quando a api responde `GET /api/propostas` ou `GET /api/propostas/{id}`, então o que é novo na resposta são só `unidades`, `pesoEmKg` e `produtos`; as medidas, "frágil", "refrigerado", o id do item e todo dado do doador continuam fora (SPEC-011, CA-6).
- **CA-8** · Dado uma doação de 3 unidades de 0,1 kg, quando a instituição abre a proposta, então o total é "0,3 kg"; com 1 unidade de 0,0004 kg, a linha é "1 unidade de menos de 0,001 kg".
- **CA-9** · Dado uma lista de propostas guardada no aparelho antes desta versão, quando a instituição a abre sem conexão, então os itens aparecem sem a quantidade e sem erro (ADR-029).
- **CA-10** · Dado uma proposta de outra instituição, quando a instituição chama `GET /api/propostas/{id}`, então a api responde 404 com "Proposta não encontrada.", sem os campos novos.
- **CA-11** · Dado uma tela de 360 px e uma doação de 20 produtos, quando a instituição abre a proposta, então as 20 linhas aparecem em uma coluna, e a página não tem rolagem horizontal.

## Fora de escopo

- **Nome de cada produto da oferta:** ver "Riscos e perguntas".
- Mostrar à instituição as condições escritas pelo doador, que podem identificá-lo.
- Mudar as medidas pedidas ao publicar a oferta.
- Mudar a pontuação da conexão.
- Preencher ou limitar o aceite pela quantidade oferecida: a doação está em unidades e peso, e a necessidade pode estar em litros, pacotes ou caixas.
- Trocar "3 itens" nas telas do doador, que conhece a própria oferta.

## Riscos e perguntas

- **O produto de cada linha não tem nome.** A oferta guarda um nome só para tudo, e cada item tem apenas quantidade, peso e medidas. A instituição vê as linhas separadas, mas não qual é o arroz e qual é o feijão, a não ser que o doador escreva no nome da oferta. Proposta: entregar assim e, se fizer falta, pedir um nome por item ao publicar, numa HU própria, porque muda o formulário do doador e o banco. Decidido em 2026-12-11 com @rafasdoliveira: entregar sem o nome. Não bloqueia nenhum `CA-N`.
- **E-mail (CA-6).** A HU não cita o e-mail; ele entrou porque traz a mesma contagem enganosa e é o primeiro lugar em que a instituição a vê. Não bloqueia nenhum outro `CA-N`.
- **Specs alteradas.** Na implementação, o CA-4 da SPEC-011 e o CA-10 da SPEC-010 deixam de falar em quantidade de itens e apontam para esta spec.

---

Conferência antes de aprovar (ou rode a skill `revisar-spec`):

- [x] O campo **HU** aponta para a issue da história, e todo critério de aceite da HU está coberto por um `CA-N` (ou em "Fora de escopo", com o motivo)
- [x] Todo critério vira um teste automático sem interpretação (o CA-11, a parte da largura, é conferido em imagem)
- [x] Há pelo menos um caso de erro (recusa, sem permissão, dado inválido) e um de borda (lista vazia, limite, fuso, tela estreita)
- [x] Todo endpoint ou integração citado existe no contrato, ou está em "Pendências de outros times"
- [x] "Fora de escopo" tem pelo menos um item
- [x] Nenhuma pergunta aberta bloqueia o `CA-1`
