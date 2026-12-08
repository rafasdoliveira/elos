---
name: escrever-spec
description: Escreve uma spec em docs/specs/ a partir de uma história de usuário (HU, issue com a label historia), no modelo docs/modelos/spec.md, com critérios de aceite CA-N verificáveis, e abre o PR da spec. Use quando pedirem para escrever, criar, rascunhar ou detalhar uma spec, ou quando uma HU ou funcionalidade nova com várias regras chegar sem spec.
---

# Escrever spec

A spec diz **o que** a funcionalidade faz, em critérios que viram testes sem interpretação. Ela não diz como implementar. Toda spec nasce de uma HU e detalha os critérios dela (ADR-006). O agente escreve o rascunho e abre o PR; aprova qualquer membro da equipe, inclusive o autor (ADR-030, ADR-031).

## Entradas

- A HU (número da issue com a label `historia`) ou o pedido, e quem é o dono da decisão.

## 1. Entender

1. **HU primeiro.** Com o número, confira com `gh issue view <N>` que a issue tem a label `historia`. Sem número, procure: `gh issue list --state all --label historia --search "<palavras-chave>"`. Sem HU, escreva-a antes com a skill `escrever-historia`: spec sem HU não começa. Mova a HU para "em andamento": `node scripts/quadro.mjs mover <HU> em-andamento --iteracao atual --inicio hoje`.
2. Leia a HU inteira, o pedido e o `docs/agentes/estado-atual.md` do assunto.
3. Confira o que já existe: o código da área, as specs de `docs/specs/README.md` (não duplique uma spec) e os ADRs de `docs/adr/README.md` que o assunto toca.
4. Confira no contrato (OpenAPI, schema, código do outro sistema) cada endpoint ou integração de que a funcionalidade precisa. O que não existe vai para "Pendências de outros times", nunca para um critério como se existisse.
5. Liste o que o pedido não responde. Pergunte ao usuário o que bloqueia o comportamento principal; o resto vai para "Riscos e perguntas", com os `CA-N` que cada pergunta bloqueia.

## 2. Escrever

1. Copie `docs/modelos/spec.md` para `docs/specs/SPEC-NNN-<slug>.md`, com o próximo número livre de `docs/specs/README.md` (nunca reaproveite um número), e acrescente a linha no índice com **Situação: rascunho**.
2. Preencha o cabeçalho; **HU** é `#<N>` da história; escolha um só **Tipo** (`feat` ou `fix`). **Issue** fica `—`: o workflow cria a issue quando a spec aprovada chegar à `develop`, como sub-issue da HU.
3. **Problema:** de quem é e como se sabe que existe, sem falar de solução.
4. **Critérios de aceite**, um comportamento por critério, no formato Dado / Quando / Então:
   - o "então" é observável: texto exato da tela ou da mensagem, rota, dado enviado ou gravado, status da resposta, item visível ou escondido. "Funciona corretamente", "mostra um erro" ou "exibe os dados" não servem;
   - comece pelo caminho principal (`CA-1`), depois as variações, os erros (recusa, sem permissão, dado inválido, falha de rede) e as bordas (lista vazia, limite, fuso, tela estreita);
   - textos da interface escritos como devem aparecer;
   - todo critério de aceite da HU vira um ou mais `CA-N`. O que a HU pede e esta spec não cobre vai para "Fora de escopo", dizendo se fica para outra spec da mesma HU.
5. **Fora de escopo:** pelo menos um item, o que parece fazer parte e não entra agora.
6. Se a spec exige uma decisão que vale além dela (padrão novo, contorno de lacuna de outro sistema, regra que contraria a especificação), indique o ADR a escrever com a skill `registrar-decisao`.

## 3. Conferir

Rode a skill `revisar-spec` na spec e corrija os bloqueantes.

## 4. Abrir o PR da spec

A spec vai para a `develop` num PR só de `docs/` (ADR-004), que é onde a equipe a revisa:

1. Trabalhe na branch `spec/NNN-<slug>`, saída da `develop` atualizada (`git switch develop`, `git pull`, `git switch -c spec/NNN-<slug>`).
2. Commit só dos arquivos de `docs/`: `docs(spec-NNN): <descrição>`.
3. `git push -u origin spec/NNN-<slug>` e `gh pr create --draft --base develop --title "docs(spec-NNN): <descrição>" --body-file <arquivo>`. O corpo diz `Refs #<HU>` (não `Closes`: a HU só fecha com a implementação), o veredito da revisão e as perguntas abertas.
4. Não troque a **Situação** para "aprovada" por conta própria. Preencha **Autor** com o login de quem pediu a spec. Quando um membro da equipe, que pode ser o autor, aprovar o PR ou disser que aprovou (confira o login com `gh api user --jq .login` e a lista em `docs/README.md`, seção "Equipe"; ADR-030, ADR-031), preencha **Aprovada por** com o login e a data, troque a **Situação** (na spec e em `docs/specs/README.md`), faça o commit `docs(spec-NNN): aprova a spec`, o push e `gh pr ready <PR>`. O merge é do dono; com ele, o workflow cria a issue da implementação.

## Saída

O caminho da spec, a HU, o número de critérios, as perguntas abertas com os `CA-N` que bloqueiam, as pendências de outros times, o veredito da revisão e o link do PR da spec.
