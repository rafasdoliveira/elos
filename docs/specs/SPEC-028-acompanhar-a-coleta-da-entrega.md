# SPEC-028 · Acompanhar a coleta da entrega

- **Situação:** implementada
- **Dono:** @rafasdoliveira
- **Autor:** @daniazevedo7
- **Aprovada por:** @daniazevedo7, 2026-12-10
- **Data:** 2026-12-10
- **HU:** #56
- **Issue:** #231
- **Tipo:** feat
- **Área:** api (`ofertas`, `conexoes`), web (`ofertas`, `navegacao`), `apps/entregas` (eventos e acompanhamento), `apps/simulador-entregas` (pedidos e webhooks), `packages/contratos` (`ofertas.ts`, `entregas.ts`, `simulador-entregas.ts`)
- **Origem:** HU #56, spec única; protótipo, tela 3.5 e ajuste D7 ("Retiradas" vira "Entregas e retiradas"). Decisões do dono de 2026-12-10: a previsão da coleta vem do simulador, como numa plataforma real; o aviso de que o entregador não vem mais sai na tela e por e-mail; o doador ganha o item "Entregas e retiradas" no menu.
- **ADRs relacionados:** ADR-008, ADR-014, ADR-015, ADR-018, ADR-022, ADR-027

## Problema

Quando a instituição escolhe a entrega, o doador vê na lista de ofertas só a situação "conectada" e o código da entrega (SPEC-019). Ele não sabe quando o entregador vem, nem se a coleta ainda vai acontecer: se o entregador cancela, se a instituição troca para a retirada (SPEC-025) ou se a doação passa para outra instituição (SPEC-026), nada muda na tela dele, e ele pode ficar esperando com a doação separada no balcão. A previsão da coleta também não existe em parte nenhuma do sistema: o simulador não a informa, e o serviço de entregas e a api não a guardam.

## Quem usa

- **Responsável pelo estabelecimento doador** (perfil `empresa`): acompanha a coleta no computador ou no celular, enquanto separa a doação.
- **Operador da simulação:** não usa nada novo; a previsão sai do tempo "até a coleta" que ele já configura (SPEC-027).

## Contratos e integrações

| Método | Caminho | Uso |
| ------ | ------- | --- |
| GET | `/ofertas/chegadas` (api) | Novo, só do doador: a lista de "Entregas e retiradas", uma linha por oferta |
| GET | `/ofertas/{id}/entrega` (api) | Novo, só do doador dono da oferta: a entrega da oferta, tela 3.5 |
| POST | `/interno/entregas/eventos` (api) | Já existe (SPEC-019). O corpo ganha `coletaPrevistaEm`, opcional |
| POST | `/provedor/eventos` (`apps/entregas`) | Já existe (SPEC-023). O evento do simulador ganha `coletaPrevistaEm`, opcional |
| GET | `/pedidos/{id}` (simulador) | Já existe (SPEC-017), usado pela consulta de 5 min do `apps/entregas`. A resposta ganha `coletaPrevistaEm`, opcional |

**A previsão da coleta.** Quando o pedido passa a `entregador-designado`, o simulador grava a previsão: a hora da mudança mais o tempo "até a coleta" da configuração daquele momento (SPEC-027), também no modo manual e quando o operador avança o pedido pelo painel. Ela vai no evento dessa mudança e na resposta do `GET /pedidos/{id}` enquanto o pedido estiver em `entregador-designado`; nas outras situações, o campo não vem. O `apps/entregas` só a repassa à api, como faz com a situação (ADR-018). Na api, ela fica na proposta, ligada à referência do pedido atual (SPEC-025): o aviso de um pedido anterior não a muda, e um novo pedido começa sem previsão.

**A linha de cada oferta.** "Entregas e retiradas" mostra as ofertas do doador cuja proposta aceita mais recente tem a forma de chegada escolhida (entrega ou retirada, SPEC-019), inclusive a que foi devolvida (SPEC-026), da mais recente para a mais antiga. Se a oferta devolvida for aceita de novo por outra instituição, a linha passa a mostrar a proposta nova.

**O que o doador nunca vê (ADR-008, ADR-018):** nada da instituição (nome, endereço de entrega, telefone, CNPJ), nem o valor da entrega, que é da instituição. O destino aparece só como "Instituição atendida pelo Elos", e o identificador na rota é o da oferta, que já é dele.

## Critérios de aceite

**A previsão no simulador e no serviço de entregas**

- **CA-1** · Dado o tempo "até a coleta" de 10 minutos, quando um pedido passa a `entregador-designado` às 10:00 (pelo relógio ou pelo painel), então o evento dessa mudança e o `GET /pedidos/{id}` trazem `coletaPrevistaEm` às 10:10; em `recebido`, `coletado` e depois, o `GET` não traz o campo.
- **CA-2** · Dado um evento do simulador com `coletaPrevistaEm`, quando o `apps/entregas` o recebe pelo webhook ou o encontra na consulta de 5 minutos, então o aviso à api leva o mesmo `coletaPrevistaEm`; sem ele no evento, o aviso vai sem o campo, como hoje.

**A lista "Entregas e retiradas"**

- **CA-3** · Dado o doador com sessão, quando abre o menu, então vê o item "Entregas e retiradas", que leva a `/doador/entregas`; o item não aparece para a instituição nem para o admin.
- **CA-4** · Dado uma oferta que vai por entrega e outra por retirada, quando o doador abre "Entregas e retiradas", então vê uma linha para cada, da mais recente para a mais antiga, com o produto, "Entrega ENT-XXXX" ou "Retirada", e a situação atual pelos rótulos da SPEC-025 ("Pedido recebido", "Entregador a caminho da coleta", "Doação coletada", "A caminho da instituição", "Entregue", "Sem entregador disponível", "Entrega cancelada"), sem nada da instituição.
- **CA-5** · Dado uma linha de entrega, quando o doador clica nela, então vai a `/doador/ofertas/{id}/entrega`; a linha de retirada leva à tela da retirada que já existe (`/doador/ofertas/{id}/retirada`, SPEC-013).
- **CA-6** · Dado um doador sem nenhuma oferta com a forma de chegada escolhida, quando abre "Entregas e retiradas", então vê "Nenhuma entrega ou retirada ainda. Elas aparecem aqui depois que uma instituição aceita a sua doação.".

**A entrega da oferta (tela 3.5)**

- **CA-7** · Dado uma entrega em `entregador-designado` com previsão às 10:10 de 10/12/2026, quando o doador abre a entrega, então vê "Entrega ENT-XXXX", "Confira este código com o entregador.", "Destino: Instituição atendida pelo Elos", e "Previsão de chegada do entregador: 10/12/2026 10:10", no fuso de Fortaleza.
- **CA-8** · Dado uma entrega em `recebido`, quando o doador abre a entrega, então vê "Procurando um entregador." no lugar da previsão; em `coletado` ou depois, a previsão não aparece.
- **CA-9** · Dado uma entrega que passou por várias situações, quando o doador abre a entrega, então vê o histórico com os rótulos do CA-4, do mais antigo ao mais novo, cada um com a data e a hora no fuso de Fortaleza (dd/mm/aaaa HH:MM), como a instituição vê na SPEC-025 (CA-1), e com os dois pedidos quando houve uma nova tentativa.
- **CA-10** · Dado a entrega aberta e ainda não entregue, quando passam 30 segundos, então a tela busca a entrega de novo sozinha, também durante uma nova tentativa (CA-12 e CA-13); entregue, trocada pela retirada (CA-14) ou devolvida (CA-15), para de buscar.
- **CA-11** · Dado uma entrega `entregue` às 11:05, quando o doador abre a entrega, então vê "Entregue em 10/12/2026 11:05. Obrigado pela doação!".

**O entregador não vem mais**

- **CA-12** · Dado uma entrega `cancelada` pelo entregador, antes do novo pedido (SPEC-025, CA-6), quando o doador abre a entrega, então vê "O entregador cancelou a coleta. Estamos chamando outro entregador, com um código novo.". Com o novo pedido feito, a tela mostra o código novo e a situação dele.
- **CA-13** · Dado uma entrega em `sem-entregador`, quando o doador abre a entrega, então vê "Ainda sem entregador. Vamos tentar de novo em dd/mm/aaaa HH:MM.", com a hora da próxima tentativa da SPEC-025.
- **CA-14** · Dado uma entrega trocada pela retirada (SPEC-025, CA-14), quando o doador abre a entrega, então vê "A entrega foi trocada pela retirada: o entregador não vem mais. Quem buscar a doação vai informar o código de retirada." e o link "Ver a retirada", que leva a `/doador/ofertas/{id}/retirada`.
- **CA-15** · Dado uma proposta devolvida (SPEC-026), quando o doador abre a entrega, então vê, sem código nem previsão: pelo motivo `prazo` ou `desistencia`, "Esta entrega não vai mais acontecer: o entregador não vem. A doação volta a ficar disponível para outra instituição."; pelo motivo `validade`, "Esta entrega não vai mais acontecer: a validade da doação terminou.". Na lista, a linha mostra "Não vai mais acontecer".

**O aviso por e-mail**

- **CA-16** · Dado uma entrega que o doador acompanhava, quando o entregador cancela, a instituição troca para a retirada ou a proposta é devolvida, então o doador recebe um e-mail com o assunto "O entregador não vem mais buscar a sua doação", o produto, o código da entrega que não vem, a frase do CA-12, CA-14 ou CA-15 do caso, e o link da entrega, sem nada da instituição (ADR-008).
- **CA-17** · Dado uma entrega que fica `sem-entregador` antes de algum entregador ser designado, quando isso acontece, então nenhum e-mail sai para o doador; um segundo aviso do mesmo cancelamento também não manda outro e-mail.
- **CA-18** · Dado uma falha no envio do e-mail do CA-16, quando ela acontece, então a mudança vale do mesmo jeito, e o log registra `email.coleta.falhou` só com o id da conta (ADR-015).

**Acesso, borda e logs**

- **CA-19** · Dado a oferta de outro doador, uma oferta sem entrega, o perfil `instituicao` ou `admin`, ou ninguém com sessão, quando chama `GET /ofertas/{id}/entrega`, então a api responde 404 (outro doador ou sem entrega), 403 (outro perfil) ou 401 (sem sessão); e `GET /ofertas/chegadas` responde 403 ou 401 nos mesmos perfis.
- **CA-20** · Dado uma proposta com um novo pedido em andamento, quando chega um aviso atrasado do pedido anterior com `coletaPrevistaEm`, então a previsão da entrega atual não muda (SPEC-025, CA-11).
- **CA-21** · Dado uma entrega pedida antes desta spec, sem previsão gravada, quando o doador a abre em `entregador-designado`, então vê a situação sem a linha da previsão.
- **CA-22** · Dado a lista e a entrega abertas pelo doador, quando a api responde, então o corpo não tem nome, CNPJ, endereço, telefone nem id da instituição ou da necessidade, nem o valor da entrega.
- **CA-23** · Dado um e-mail do CA-16 enviado, quando o log é gravado, então ele registra `email.coleta.enviado` só com o id da conta e o motivo (`cancelado`, `retirada` ou `devolvida`), sem produto, código nem endereço (ADR-014).

## Fora de escopo

- **Falar com o entregador pela plataforma:** fora da HU #56.
- **Previsão de chegada à instituição:** a instituição continua vendo só as situações com horário (SPEC-025). Fica para outra HU, se ela pedir.
- **Mapa ou posição do entregador em tempo real:** o simulador não tem posição.
- **Aviso por e-mail das outras mudanças** (entregador designado, coletado, entregue): só a tela. O e-mail é para quando o doador pode estar esperando à toa.
- **Notificação no celular (push):** o PWA ainda não tem notificações.
- **Retirada:** a tela dela já existe (SPEC-012 e SPEC-013); esta spec só a lista em "Entregas e retiradas".

## Riscos e perguntas

- **Contrato do provedor muda** (ADR-022): o campo novo é opcional nos três contratos, para um evento sem ele (de antes desta spec, ou de um pedido em outra situação) continuar válido. Os três apps sobem juntos no mesmo deploy.
- **Previsão no modo manual:** é só uma previsão; com o modo manual ligado, o entregador "chega" quando o operador avança o pedido, que pode ser antes ou depois. Aceito para a demonstração.
- **Doação dividida** entre propostas (protótipo, "uma linha por parte"): hoje a oferta tem uma proposta aceita por vez. Se isso mudar, a lista passa a ter uma linha por proposta, numa spec própria.

---

Conferência antes de aprovar (ou rode a skill `revisar-spec`):

- [x] O campo **HU** aponta para a issue da história, e todo critério de aceite da HU está coberto por um `CA-N` (ou em "Fora de escopo", com o motivo)
- [x] Todo critério vira um teste automático sem interpretação
- [x] Há pelo menos um caso de erro (recusa, sem permissão, dado inválido) e um de borda (lista vazia, limite, fuso, tela estreita)
- [x] Todo endpoint ou integração citado existe no contrato, ou está em "Pendências de outros times"
- [x] "Fora de escopo" tem pelo menos um item
- [x] Nenhuma pergunta aberta bloqueia o `CA-1`

## Implementação

Branch `231-acompanhar-a-coleta-da-entrega`. Os testes de cada critério vieram antes do código. Os contratos do doador ficam em `packages/contratos/src/coletas.ts`, e não em `ofertas.ts`, porque `conexoes.ts` já importa de `ofertas.ts` e o import seria circular.

| Critério | Teste | Situação |
| -------- | ----- | -------- |
| CA-1 | `apps/simulador-entregas/test/avanco.e2e-spec.ts`, `operador.e2e-spec.ts` e `webhooks.e2e-spec.ts`; contratos | ✅ |
| CA-2 | `apps/entregas/src/modulos/entregas/eventos.service.spec.ts` e `acompanhamento.service.spec.ts`; contratos | ✅ |
| CA-3 | `apps/web/src/modulos/navegacao/navegacao.test.tsx` | ✅ |
| CA-4 | `apps/api/src/modulos/ofertas/ofertas.service.spec.ts`, `apps/api/test/entregas.e2e-spec.ts`, `apps/web/src/modulos/ofertas/entregas.test.tsx` | ✅ |
| CA-5 | `entregas.test.tsx` | ✅ |
| CA-6 | `ofertas.service.spec.ts`, `entregas.test.tsx` | ✅ |
| CA-7 | `ofertas.service.spec.ts`, `propostas.service.spec.ts`, `entregas.e2e-spec.ts`, `entregas.test.tsx` | ✅ |
| CA-8 | `ofertas.service.spec.ts`, `entregas.test.tsx` | ✅ |
| CA-9 | `entregas.test.tsx` | ✅ |
| CA-10 | `entregas.test.tsx` | ✅ |
| CA-11 | `ofertas.service.spec.ts`, `entregas.test.tsx` | ✅ |
| CA-12 | `entregas.test.tsx` | ✅ |
| CA-13 | `ofertas.service.spec.ts`, `entregas.test.tsx` | ✅ |
| CA-14 | `ofertas.service.spec.ts`, `entregas.test.tsx` | ✅ |
| CA-15 | `ofertas.service.spec.ts`, `entregas.test.tsx` | ✅ |
| CA-16 | `avisos-ao-doador.service.spec.ts`, `propostas.service.spec.ts`, `devolucao.service.spec.ts`, `entregas.e2e-spec.ts` | ✅ |
| CA-17 | `propostas.service.spec.ts` | ✅ |
| CA-18 | `avisos-ao-doador.service.spec.ts` | ✅ |
| CA-19 | `ofertas.service.spec.ts`, `entregas.e2e-spec.ts` | ✅ |
| CA-20 | `entregas.e2e-spec.ts` | ✅ |
| CA-21 | `propostas.service.spec.ts`, `ofertas.service.spec.ts`, `entregas.test.tsx` | ✅ |
| CA-22 | `ofertas.service.spec.ts`, `entregas.e2e-spec.ts`; contratos | ✅ |
| CA-23 | `avisos-ao-doador.service.spec.ts` | ✅ |

Notas:

- A linha da retirada em "Entregas e retiradas" mostra "Aguardando retirada" ou "Retirada concluída": a spec não fixa esses textos.
- O e2e da SPEC-026 CA-19 ("por desistência, não há e-mail") passou a conferir só o e-mail à instituição, que é o que aquele critério diz: com esta spec, o doador recebe o aviso do CA-16 também na desistência.
