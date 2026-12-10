# SPEC-025 · Acompanhar a entrega e tentar de novo quando ela falha

- **Situação:** implementada
- **Dono:** @rafasdoliveira
- **Autor:** @rafasdoliveira
- **Aprovada por:** @rafasdoliveira, 2026-12-09
- **Data:** 2026-12-09
- **HU:** #55
- **Issue:** #219
- **Tipo:** feat
- **Área:** api (`conexoes`), web (proposta da instituição), `packages/contratos` (`conexoes.ts`)
- **Origem:** HU #55, primeira de duas specs; protótipo, telas 2.5, 2.9 e 2.10
- **ADRs relacionados:** ADR-008, ADR-014, ADR-018, ADR-022, ADR-027

## Problema

Depois de pedir a entrega, a instituição vê só a última situação, sem horário nenhum, e não sabe quando se preparar para receber. Quando falta entregador ou ele cancela, o que o simulador provoca em parte dos pedidos, a entrega para ali: ninguém tenta de novo, e a instituição não tem como trocar para a retirada (SPEC-019, "Fora de escopo"). A doação fica conectada e nunca chega.

## Quem usa

- **Responsável pela instituição** (perfil `instituicao`): acompanha a entrega no computador ou no celular, na página da proposta.

## Contratos e integrações

| Método | Caminho | Uso |
| ------ | ------- | --- |
| GET | `/propostas/{id}` (api) | Já existe. A `entrega` ganha o histórico, a próxima tentativa e, quando houver, a nova cotação acima do valor confirmado |
| POST | `/propostas/{id}/entrega/retirada` (api) | Novo, só da instituição dona da proposta: troca a entrega que falhou pela retirada. Responde 204 |
| POST | `/interno/entregas/eventos` (api) | Já existe (SPEC-019), com o mesmo corpo |
| POST | `/cotacoes` e `/entregas` (`apps/entregas`) | Já existem (SPEC-019), chamados também nas novas tentativas |

**Uma referência por pedido.** Hoje a referência do pedido é o id da proposta, e tanto o `apps/entregas` quanto o simulador devolvem o pedido existente quando ela se repete: um segundo pedido voltaria com a entrega que falhou. Cada nova tentativa passa a ter uma referência própria (UUID), gravada antes da chamada, para a repetição da mesma tentativa continuar sem criar dois pedidos. O primeiro pedido continua com o id da proposta.

**Quem tenta de novo é a api**, porque o `apps/entregas` não guarda endereço nem telefone (SPEC-019). O telefone de quem recebe, que hoje só passa pela api, fica guardado na proposta até a entrega terminar ou ser trocada pela retirada.

**Intervalos:** depois de `cancelado`, o novo pedido sai em até 1 minuto. Depois de `sem-entregador`, de uma cotação acima do valor confirmado ou de falha do serviço de entregas, a próxima tentativa é 10 minutos depois.

## Critérios de aceite

**Acompanhar**

- **CA-1** · Dado uma entrega que passou por `recebido`, `entregador-designado` e `coletado`, quando a instituição abre a proposta, então vê "Entrega ENT-XXXX" e, do mais antigo ao mais novo, "Pedido recebido", "Entregador a caminho da coleta" e "Doação coletada", cada um com a data e a hora no fuso de Fortaleza (dd/mm/aaaa HH:MM), sem nada que identifique o doador (ADR-008).
- **CA-2** · Dado a página da proposta aberta com uma entrega que ainda não foi entregue, quando passam 30 segundos, então a tela busca a situação de novo sozinha; entregue, para de buscar.
- **CA-3** · Dado o mesmo aviso de situação recebido duas vezes do serviço de entregas, quando a instituição abre a proposta, então a situação aparece uma vez só no histórico.
- **CA-4** · Dado uma entrega pedida antes desta spec, sem histórico gravado, quando a instituição abre a proposta, então vê a situação atual sem horário, como hoje.

**Tentar de novo**

- **CA-5** · Dado uma entrega que chega a `sem-entregador`, quando a instituição abre a proposta, então vê "Sem entregador disponível. Vamos tentar de novo em dd/mm/aaaa HH:MM.", com a hora 10 minutos depois do aviso.
- **CA-6** · Dado uma entrega que chega a `cancelado`, quando a instituição abre a proposta antes do novo pedido, então vê "O entregador cancelou a entrega. Estamos fazendo um novo pedido.".
- **CA-7** · Dado uma entrega em `sem-entregador` ou `cancelado` com a hora da próxima tentativa vencida, quando a rodada da api passa, então ela cota de novo e, com o valor igual ou menor que o confirmado pela instituição, pede a entrega com uma referência nova, sem perguntar nada (ADR-027).
- **CA-8** · Dado um novo pedido feito pelo CA-7, quando a instituição abre a proposta, então vê o código novo, o valor novo e o histórico com as situações dos dois pedidos, em ordem.
- **CA-9** · Dado uma nova cotação maior que o valor confirmado, quando a rodada a recebe, então o pedido não é feito, a próxima tentativa fica para 10 minutos depois, e a instituição vê "A nova cotação saiu por R$ X, acima dos R$ Y que você confirmou. Vamos tentar de novo em dd/mm/aaaa HH:MM." (ADR-027). O valor confirmado continua sendo o do pedido da instituição, mesmo que um pedido posterior tenha saído mais barato.
- **CA-10** · Dado o serviço de entregas fora do ar na hora da tentativa, quando a rodada falha, então a próxima fica para 10 minutos depois, com a mesma referência se o pedido já tinha sido enviado, e as outras entregas da rodada seguem normalmente.
- **CA-11** · Dado uma proposta com um novo pedido em andamento, quando chega um aviso atrasado do pedido anterior, então a situação atual não muda.
- **CA-12** · Dado uma entrega que falhou e uma oferta com a validade vencida (dia de Fortaleza), quando a rodada passa, então ela não tenta de novo, e a instituição vê "A validade da doação terminou. Não vamos tentar a entrega de novo.".
- **CA-13** · Dado uma entrega que falhou e foi pedida antes desta spec, sem o telefone guardado, quando a rodada passa, então ela não tenta de novo, e a instituição vê só a situação e o botão do CA-14.

**Trocar para a retirada**

- **CA-14** · Dado uma entrega em `sem-entregador` ou `cancelado`, com a oferta dentro da validade, quando a instituição clica em "Trocar para retirada" e confirma no diálogo "Trocar a entrega pela retirada? Você busca a doação no endereço do doador.", então a proposta passa a `retirada`, as tentativas param, e a tela mostra o endereço e o código como na SPEC-012. Fechar o diálogo em "Voltar" não muda nada.
- **CA-15** · Dado uma entrega em qualquer outra situação, uma oferta vencida ou uma nova tentativa já em envio, quando a instituição abre a proposta ou chama a rota da troca, então o botão não aparece e a rota responde 409 com "A entrega não pode mais ser trocada. Atualize a página.", sem mudar nada.
- **CA-16** · Dado a proposta de outra instituição, o perfil `empresa` ou `admin`, ou ninguém com sessão, quando chama a rota da troca, então a api responde 404 (outra instituição), 403 (outro perfil) ou 401 (sem sessão).

**Dados e logs**

- **CA-17** · Dado uma entrega que chega a `entregue` ou é trocada pela retirada, quando a mudança é gravada, então o telefone de quem recebe é apagado da proposta.
- **CA-18** · Dado uma nova tentativa, um valor acima do confirmado ou uma troca, quando o log é gravado, então ele registra `entrega.nova_tentativa`, `entrega.acima_do_valor` ou `proposta.trocada_por_retirada`, sem telefone, endereço nem CEP (ADR-014).

## Fora de escopo

- **Confirmar a cotação mais cara ou desistir da doação** (HU #55, terceiro critério; ADR-027). Fica para a segunda spec da HU. Aqui a instituição é avisada do valor e pode trocar para a retirada.
- **Prazo de espera e passagem para outra instituição** (HU #55, quarto critério; ADR-018). Segunda spec da HU.
- **Atualizar a necessidade quando a entrega chega** (HU #55, quinto critério). Hoje o recebido é somado no aceite (SPEC-011, CA-8); mudar o momento e desfazê-lo quando a doação passa adiante ficam juntos, na segunda spec.
- **O que o doador vê da entrega:** HU #56.
- **E-mail a cada mudança de situação:** a HU pede só o acompanhamento na plataforma.
- Mapa com a posição do entregador e avaliação, como na HU.

## Riscos e perguntas

- **Prazo.** A SPEC-019 cita o code freeze de 10/12, às 17h. O acompanhamento (CA-1 a CA-4) e a troca (CA-14 a CA-17) já destravam a doação sem as novas tentativas.
- **Intervalos de 10 e 1 minuto.** São uma proposta; não bloqueiam nenhum `CA-N`.
- **Entrega sem fim até a segunda spec.** Depois da validade vencida (CA-12), a doação continua conectada, porque a passagem para outra instituição ainda não existe. Não bloqueia nenhum `CA-N`.
- **Telefone guardado.** É o da própria instituição, e só enquanto a entrega dura (CA-17). Não bloqueia nenhum `CA-N`.
- **Textos das telas** são uma proposta; falta conferir com as telas 2.5, 2.9 e 2.10 do Figma. Não bloqueia o `CA-1`.

---

Conferência antes de aprovar (ou rode a skill `revisar-spec`):

- [x] O campo **HU** aponta para a issue da história, e todo critério de aceite da HU está coberto por um `CA-N` (ou em "Fora de escopo", com o motivo)
- [x] Todo critério vira um teste automático sem interpretação
- [x] Há pelo menos um caso de erro (recusa, sem permissão, dado inválido) e um de borda (lista vazia, limite, fuso, tela estreita)
- [x] Todo endpoint ou integração citado existe no contrato, ou está em "Pendências de outros times"
- [x] "Fora de escopo" tem pelo menos um item
- [x] Nenhuma pergunta aberta bloqueia o `CA-1`

## Implementação

Branch `219-acompanhar-a-entrega`. Testes: e2e em `apps/api/test/entregas.e2e-spec.ts`; unitários em `propostas.service.spec.ts` e `tentativas-de-entrega.service.spec.ts` (`apps/api/src/modulos/conexoes/`); web em `apps/web/src/modulos/conexoes/conexoes.test.tsx`.

| Critério | Teste | Situação |
| -------- | ----- | -------- |
| CA-1 | e2e; web | ✅ |
| CA-2 | web | ✅ |
| CA-3 | e2e | ✅ |
| CA-4 | e2e; web | ✅ |
| CA-5 | e2e; web | ✅ |
| CA-6 | e2e; web | ✅ |
| CA-7 | e2e | ✅ |
| CA-8 | e2e; web | ✅ |
| CA-9 | e2e; unitário; web | ✅ |
| CA-10 | e2e; unitário | ✅ |
| CA-11 | e2e | ✅ |
| CA-12 | e2e; web | ✅ |
| CA-13 | e2e; web | ✅ |
| CA-14 | e2e; web | ✅ |
| CA-15 | e2e; unitário; web | ✅ |
| CA-16 | e2e | ✅ |
| CA-17 | e2e | ✅ |
| CA-18 | unitário | ✅ |

Desvios e decisões:

- Se a resposta de um novo pedido se perde, o primeiro aviso dele é aceito como o pedido atual, para a entrega não ficar sem dono. A cotação vencida, que garante que nenhum pedido foi feito, solta a referência.
- O botão que confirma a troca no diálogo é "Confirmar troca"; a spec não dava o texto.
- O teste do CA-7 da SPEC-010, que trava os campos da proposta para não guardar dado das partes, passou a aceitar o telefone de quem recebe, como o CA-17 pede. Ele fica vazio até a entrega ser pedida.
