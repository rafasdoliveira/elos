# SPEC-026 · Decidir sobre a entrega mais cara e passar a doação adiante

- **Situação:** implementada
- **Dono:** @rafasdoliveira
- **Autor:** @rafasdoliveira
- **Aprovada por:** @rafasdoliveira, 2026-12-09
- **Data:** 2026-12-09
- **HU:** #55
- **Issue:** #222
- **Tipo:** feat
- **Área:** api (`conexoes`), web (proposta, lista de propostas e contador da instituição), `packages/contratos` (`conexoes.ts`)
- **Origem:** HU #55, segunda e última spec; protótipo, telas 2.9 a 2.11
- **ADRs relacionados:** ADR-008, ADR-014, ADR-015, ADR-018, ADR-019, ADR-026, ADR-027

## Problema

Desde a SPEC-025, a plataforma tenta de novo a entrega que falha, mas para em dois casos. Quando a nova cotação passa do valor confirmado, a instituição só pode esperar ou trocar para a retirada, mesmo que aceitasse pagar mais ou preferisse desistir. E quando nenhuma tentativa dá certo, a doação fica conectada a ela para sempre: vence sem chegar a ninguém, e a necessidade continua contada como atendida.

## Quem usa

- **Responsável pela instituição** (perfil `instituicao`): decide sobre o novo valor e é avisado quando a doação passa adiante, no computador ou no celular.

## Contratos e integrações

| Método | Caminho (api) | Uso |
| ------ | ------------- | --- |
| GET | `/propostas/{id}` | Já existe. A `entrega.falha` ganha o prazo de espera; a proposta ganha a quantidade aceita e o motivo de ter passado adiante |
| GET | `/propostas` | Já existe. Cada item diz se aguarda a decisão sobre o novo valor |
| POST | `/propostas/{id}/entrega/valor` | Novo: `{ valorEmCentavos }` confirma o novo valor. Responde 204 |
| POST | `/propostas/{id}/desistencia` | Novo: desiste da doação. Responde 204 |

As duas rotas novas são só da instituição dona da proposta. O `apps/entregas` e o simulador não mudam.

**Situação `devolvida`.** A proposta aceita que passa adiante ganha essa situação, com o motivo `prazo`, `validade` ou `desistencia`. A `recusada` e a `expirada` não servem: são de antes do aceite. Como a equidade só conta as aceitas (SPEC-010), a devolvida não reduz a pontuação (ADR-018, ADR-027).

**Passar adiante** é, numa gravação só: a proposta fica `devolvida`; o aceito sai do atendido da necessidade, que volta de `atendida` a `aberta` (a `encerrada` continua encerrada); a oferta volta a `disponivel`, ou fica `expirada` se a validade venceu; e o telefone de quem recebe é apagado. A rodada da SPEC-010 já propõe a oferta disponível a outra instituição, sem repetir quem a recebeu.

**Quantidade aceita.** Hoje o aceite soma a quantidade na necessidade e não a guarda na proposta, e sem ela não há o que desfazer. Passa a ser gravada.

**Prazo de espera (ADR-018, "os valores ficam na spec").** Conta da primeira falha da entrega e usa o prazo de resposta que o admin já configura (SPEC-021): 2 horas para o perecível e 24 horas para os demais, por padrão. Um novo pedido não reinicia a contagem. Com a validade vencida, o prazo acaba na hora.

## Critérios de aceite

**Decidir sobre o novo valor**

- **CA-1** · Dado uma entrega que falhou, com nova cotação de R$ 14,00 e R$ 13,08 confirmados, quando a instituição abre a proposta, então vê, além da mensagem da SPEC-025 (CA-9), os botões "Confirmar R$ 14,00", "Trocar para retirada" e "Desistir da doação".
- **CA-2** · Dado a mesma entrega, quando a instituição clica em "Confirmar R$ 14,00", então a api responde 204, R$ 14,00 passa a ser o valor confirmado, e a rodada seguinte, com cotação até esse valor, faz o pedido (SPEC-025, CA-7).
- **CA-3** · Dado a cotação que mudou depois que a tela abriu, quando a instituição confirma o valor antigo, então a api responde 409 com "O valor da entrega mudou. Confira o novo valor.", nada muda, e a tela mostra a mensagem e o valor atual.
- **CA-4** · Dado o valor confirmado no primeiro pedido ou pelo CA-2, quando é gravado, então a proposta guarda cada valor, a conta que confirmou e quando (ADR-027).
- **CA-5** · Dado uma nova cotação acima do confirmado, quando a instituição não responde e uma cotação seguinte cabe no confirmado, então o pedido sai sozinho e os botões do CA-1 somem, menos a troca, que segue a SPEC-025.

**Ser avisada do novo valor**

- **CA-6** · Dado a primeira cotação acima do confirmado, quando a rodada a recebe, então a instituição recebe um e-mail com o assunto "A entrega da sua doação ficou mais cara", o produto, os dois valores, o prazo de espera e o link da proposta, sem nada do doador (ADR-008). As cotações seguintes não mandam outro e-mail, até um valor ser confirmado ou um pedido sair.
- **CA-7** · Dado uma proposta aguardando essa decisão, quando a instituição vê o menu ou o painel, então ela conta no número de "Propostas", e na lista o item mostra "Confirme o novo valor da entrega".

**Desistir**

- **CA-8** · Dado uma entrega aguardando a decisão sobre o novo valor, quando a instituição clica em "Desistir da doação" e confirma no diálogo "Desistir da doação? Ela vai para outra instituição, e isso não reduz a sua pontuação.", então a doação passa adiante com o motivo `desistencia`, e a tela vai a "Propostas" com o aviso "Você desistiu da doação. Ela vai para outra instituição.". Fechar em "Voltar" não muda nada.
- **CA-9** · Dado uma entrega que não aguarda a decisão sobre o novo valor, ou com um novo pedido em envio, quando a rota do valor ou da desistência é chamada, então a api responde 409 com "Esta entrega não está aguardando a sua decisão. Atualize a página." e nada muda.

**Prazo de espera**

- **CA-10** · Dado uma entrega que falhou, dentro do prazo, quando a instituição abre a proposta, então vê também "Se a entrega não sair até dd/mm/aaaa HH:MM, a doação passa para outra instituição.", no fuso de Fortaleza.
- **CA-11** · Dado uma oferta perecível (validade em até 3 dias, contando hoje) cuja entrega falhou pela primeira vez às 10:00, quando a entrega segue em falha às 12:00, então a rodada passa a doação adiante com o motivo `prazo`. Com a oferta não perecível, o prazo é 24 horas depois.
- **CA-12** · Dado uma entrega que falhou, teve um novo pedido e falhou de novo, quando o prazo é calculado, então conta da primeira falha. Dado um pedido em andamento quando o prazo vence, então a doação não passa adiante enquanto ele não falhar.
- **CA-13** · Dado uma entrega em falha e a validade vencida, quando a rodada passa, então a proposta fica `devolvida` com o motivo `validade` e a oferta, `expirada`.
- **CA-14** · Dado uma doação que passou adiante, quando a necessidade é consultada, então o aceito saiu do atendido: a de 60 pacotes com 60 atendidos por ela volta a `aberta` com 0 de 60; a `encerrada` continua encerrada.
- **CA-15** · Dado uma doação devolvida por `prazo` ou `desistencia`, quando a rodada da conexão passa, então a oferta vai para outra instituição, nunca para a mesma, e a equidade de quem devolveu fica como se não tivesse aceitado.
- **CA-16** · Dado um novo pedido enviado e sem resposta do serviço, quando o prazo de espera vence, então a doação só passa adiante depois de se saber se o pedido existe (a tentativa se repete, SPEC-025, CA-10) ou de a validade vencer.
- **CA-17** · Dado uma proposta `devolvida`, quando chega um aviso de situação do serviço de entregas, então nada muda.
- **CA-18** · Dado uma entrega que já estava em falha antes desta spec, quando a primeira rodada passa, então o prazo de espera dela começa ali.

**Ser avisada de que passou adiante**

- **CA-19** · Dado uma doação devolvida por `prazo` ou `validade`, quando isso acontece, então a instituição recebe um e-mail sem nada do doador: por `prazo`, com o texto "A entrega não saiu a tempo, e a doação passou para outra instituição. Isso não reduz a sua pontuação."; por `validade`, "A validade da doação terminou antes da entrega. Isso não reduz a sua pontuação.". Por `desistencia`, não há e-mail.
- **CA-20** · Dado uma proposta `devolvida`, quando a instituição a abre, então vê a frase do CA-19 do motivo, ou "Você desistiu desta doação.", sem botões, código nem endereço; na lista, ela fica em "Respondidas" com "Passou para outra instituição", "Validade vencida" ou "Você desistiu".

**Receber**

- **CA-21** · Dado um aceite de 40 pacotes para a necessidade "Arroz", quando a entrega chega, então a tela mostra, além de "Entrega concluída em...", "Necessidade atualizada: 40 pacotes de Arroz.", e a necessidade continua contando esses 40, uma vez só.

**Acesso, falhas e logs**

- **CA-22** · Dado a proposta de outra instituição, outro perfil, ou ninguém com sessão, quando chama as rotas novas, então a api responde 404, 403 ou 401.
- **CA-23** · Dado uma falha no envio de um e-mail desta spec, quando ela acontece, então a mudança vale do mesmo jeito, e o log registra `email.valor.falhou` ou `email.devolucao.falhou` só com o id da conta (ADR-015).
- **CA-24** · Dado uma confirmação de valor, uma desistência ou uma devolução pela rodada, quando o log é gravado, então ele registra `proposta.valor_confirmado`, `proposta.desistencia` ou `proposta.devolvida`, sem dado das partes; a da rodada, também sem ids (ADR-014).

## Fora de escopo

- **Prazo para quem aceitou e não escolheu como a doação chega, ou escolheu a retirada e não buscou.** O ADR-018 também prevê, mas a HU #55 é só da entrega. Precisa de uma HU própria.
- **Desistir em outros momentos.** Sem cotação mais cara, as saídas são a retirada e o prazo, como na HU.
- **O que o doador vê** quando a entrega é cancelada ou troca de instituição: HU #56. Até lá, a oferta dele volta às situações que já existem.
- **Prazo de espera próprio na configuração do admin:** usa o prazo de resposta.
- **Cancelar o pedido no provedor:** só passa adiante a entrega já encerrada.
- **Pagamento real** (ADR-018).

## Riscos e perguntas

- **A necessidade é contada no aceite, não na chegada.** Decidido em 2026-12-09: fica no aceite. A HU pede a atualização "quando a entrega chega". Mudar a contagem deixaria a necessidade recebendo outras propostas durante a entrega. A proposta é manter o aceite como reserva, desfazê-la se a doação passar adiante (CA-14) e confirmá-la na tela na chegada (CA-21). Não bloqueia o `CA-1`.
- **Duração do prazo de espera.** Decidido em 2026-12-09: 2 e 24 horas. Duas horas para perecível são curtas, mas dão perto de 12 tentativas. Não bloqueia o `CA-1`.
- **Aceites antigos sem a quantidade gravada.** Quando a necessidade só tem um aceite, a quantidade é o atendido dela, e a migration a preenche. Com mais de um, não dá para saber: a doação passa adiante sem mexer na necessidade.
- **Code freeze de 10/12, às 17h** (SPEC-019). Se faltar tempo, o prazo de espera (CA-10 a CA-20) vem antes da decisão sobre o valor, porque é ele que destrava a doação presa.
- **Textos** são uma proposta; falta conferir com as telas 2.9 a 2.11 do Figma.

---

Conferência antes de aprovar (ou rode a skill `revisar-spec`):

- [x] O campo **HU** aponta para a issue da história, e todo critério de aceite da HU está coberto por um `CA-N` (ou em "Fora de escopo", com o motivo)
- [x] Todo critério vira um teste automático sem interpretação
- [x] Há pelo menos um caso de erro (recusa, sem permissão, dado inválido) e um de borda (lista vazia, limite, fuso, tela estreita)
- [x] Todo endpoint ou integração citado existe no contrato, ou está em "Pendências de outros times"
- [x] "Fora de escopo" tem pelo menos um item
- [x] Nenhuma pergunta aberta bloqueia o `CA-1`

## Implementação

Branch `222-decidir-e-encerrar-a-entrega`. Testes: e2e em `apps/api/test/entregas.e2e-spec.ts`; unitário em `apps/api/src/modulos/conexoes/avisos-da-entrega.service.spec.ts`; web em `apps/web/src/modulos/conexoes/conexoes.test.tsx`.

| Critério | Teste | Situação |
| -------- | ----- | -------- |
| CA-1 | web | ✅ |
| CA-2 | e2e; web | ✅ |
| CA-3 | e2e; web | ✅ |
| CA-4 | e2e | ✅ |
| CA-5 | e2e; web | ✅ |
| CA-6 | e2e | ✅ |
| CA-7 | e2e; web | ✅ |
| CA-8 | e2e; web | ✅ |
| CA-9 | e2e | ✅ |
| CA-10 | e2e; web | ✅ |
| CA-11 | e2e | ✅ |
| CA-12 | e2e | ✅ |
| CA-13 | e2e | ✅ |
| CA-14 | e2e | ✅ |
| CA-15 | e2e | ✅ |
| CA-16 | e2e | ✅ |
| CA-17 | e2e | ✅ |
| CA-18 | e2e | ✅ |
| CA-19 | e2e | ✅ |
| CA-20 | e2e; web | ✅ |
| CA-21 | e2e; web | ✅ |
| CA-22 | e2e | ✅ |
| CA-23 | e2e; unitário | ✅ |
| CA-24 | e2e | ✅ |

Desvios e decisões:

- Quando o serviço de entregas fica fora do ar, a cotação mais cara continua guardada, e a instituição ainda pode decidir. Na SPEC-025, a tentativa seguinte a apagava; o teste unitário dela acompanhou a mudança.
- A tentativa de entrega confere, ao gravar, se a proposta continua aceita e com o mesmo valor confirmado: a instituição pode desistir ou confirmar enquanto a cotação não responde.
- O aceite confere se o atendido da necessidade mudou entre a leitura e a gravação: uma devolução ao mesmo tempo faria o total ficar errado. Nesse caso, a instituição recebe a mensagem de proposta já respondida.
- Nos aceites anteriores a esta spec, a migration só preenche a quantidade quando a necessidade teve um aceite só. Nos demais, a doação passa adiante sem mudar a necessidade.
