# SPEC-019 · Escolher entre entrega e retirada

- **Situação:** implementada
- **Dono:** @rafasdoliveira
- **Autor:** @AMorlin
- **Aprovada por:** @AMorlin, 2026-12-09
- **Data:** 2026-12-09
- **HU:** #54
- **Issue:** #199
- **Tipo:** feat
- **Área:** novo app `apps/entregas` (ADR-018); api (`conexoes`, `ofertas`, `impacto` e a rota interna de eventos); web (proposta da instituição, nova oferta e painel do doador); `packages/contratos` (`entregas.ts`); implantação do `apps/entregas` e do `apps/simulador-entregas` em homologação e produção
- **Origem:** HU #54; protótipo (#42), telas 2.3, 2.8 e 5.3; decisão de 2026-12-09 de fazer como o ADR-018, com implantação
- **ADRs relacionados:** ADR-008, ADR-018, ADR-019, ADR-022, ADR-024

## Problema

Hoje, toda proposta aceita vira retirada: o aceite já sorteia o código e mostra o endereço do doador (SPEC-012). A instituição sem transporte não tem como receber, e o endereço do doador aparece antes de ela decidir como vai receber, o que o ADR-018 não permite. O provedor simulado já cota e aceita pedidos (SPEC-017, #184), mas nada no Elos o chama, e o serviço de entregas do ADR-018, que deveria chamá-lo, não existe.

## Quem usa

- **Responsável pela instituição** (perfil `instituicao`): escolhe, depois do aceite, entre a entrega paga (simulada) e a retirada.
- **Doador** (perfil `empresa`): informa o telefone para a coleta ao publicar a oferta e, na entrega, entrega a doação ao entregador.
- **Serviço de entregas** (`apps/entregas`): cota e pede a entrega ao simulador e avisa a api das mudanças da entrega.

## Contratos e integrações

**Serviço de entregas** (novo, ADR-018): NestJS em `apps/entregas`, com o database `entregas` e schema Prisma próprio, só na rede interna. A api e o serviço se autenticam nas duas direções com `Authorization: Bearer <ENTREGAS_TOKEN>`. Os schemas ficam em `packages/contratos/src/entregas.ts`.

| Quem chama | Método e caminho                          | Uso                                                                                  |
| ---------- | ----------------------------------------- | ------------------------------------------------------------------------------------ |
| api        | `POST /cotacoes` (entregas)               | `{ veiculo, coleta: { cep }, entrega: { cep } }` → cotação do simulador              |
| api        | `POST /entregas` (entregas)               | `{ referencia, cotacao, coleta, entrega, itens }`; `referencia` é o id da proposta, que vale como chave de idempotência |
| entregas   | `POST /interno/entregas/eventos` (api)    | `{ referencia, codigo, situacao, em }` a cada mudança da situação                     |
| entregas   | `POST /cotacoes`, `POST /pedidos`, `GET /pedidos/{id}` (simulador) | SPEC-017                                                              |

O serviço guarda o pedido (referência, id no simulador, situação) e, a cada 15 segundos, consulta no simulador os pedidos que ainda não chegaram a uma situação final. Quando a situação muda, avisa a api e tenta de novo até ela responder 2xx. O endereço e o telefone só passam pelo serviço; ele não os guarda depois do pedido feito.

**Api** (rotas novas, só do perfil `instituicao` dono da proposta):

| Método | Caminho                               | Uso                                                       |
| ------ | ------------------------------------- | --------------------------------------------------------- |
| GET    | `/propostas/{id}/cotacao`             | A cotação da entrega da proposta aceita, ou o motivo de não haver |
| POST   | `/propostas/{id}/entrega`             | `{ cotacao, telefone }`: pede a entrega                    |
| POST   | `/propostas/{id}/retirada/escolha`    | Escolhe a retirada: sorteia o código (SPEC-012)            |

A proposta passa a guardar a forma de chegada (`entrega` ou `retirada`), e na entrega o código (`ENT-XXXX`), o valor, a situação e a hora em que foi entregue. A oferta passa a guardar o telefone para a coleta. O telefone, como o endereço, só sai da api para o serviço de entregas.

## Critérios de aceite

- **CA-1** · Dado uma proposta pendente de oferta de moto ou carro, com CEP no cadastro das duas partes e telefone para a coleta, quando a instituição confirma o aceite, então a proposta fica aceita e a tela mostra a seção "Como a doação chega?", com a cotação "Entrega de moto · R$ 13,08 · cerca de 40 min" e os botões "Pedir entrega" e "Vou buscar (retirada)", sem o endereço nem o código de retirada.
- **CA-2** · Dado uma oferta com item refrigerado, quando a instituição aceita a proposta, então a retirada fica escolhida sozinha, aparecem o endereço e o código (SPEC-012) e o aviso "Item refrigerado: a entrega não é oferecida."; acima do limite do carro, o aviso é "Acima do limite do carro: a entrega não é oferecida.".
- **CA-3** · Dado uma proposta aceita sem CEP no cadastro de uma das partes, ou sem telefone para a coleta, quando a instituição abre a proposta, então só aparece "Vou buscar (retirada)", com o aviso "Esta doação não tem os dados para a entrega: só a retirada.".
- **CA-4** · Dado o serviço de entregas ou o simulador sem responder, quando a instituição abre a proposta aceita, então aparece "Não foi possível cotar a entrega agora. Tente de novo ou escolha a retirada.", com o botão "Tentar de novo", e "Vou buscar (retirada)" continua disponível.
- **CA-5** · Dado a cotação na tela, quando a instituição clica em "Pedir entrega", então abre o diálogo "Pedir a entrega?", com "Valor: R$ 13,08 (pagamento simulado)", o campo "Telefone de quem recebe" e o botão "Confirmar entrega".
- **CA-6** · Dado o diálogo com um telefone válido, quando a instituição confirma, então o pedido é feito no simulador e a tela mostra "Entrega ENT-XXXX", a situação "Pedido recebido" e "Valor: R$ 13,08 (pagamento simulado)", sem o endereço nem o código de retirada.
- **CA-7** · Dado o diálogo, quando o telefone tem menos de 10 ou mais de 13 dígitos, então o campo mostra "Informe um telefone com DDD." e nada é enviado.
- **CA-8** · Dado uma cotação vencida (mais de 15 minutos), quando a instituição confirma a entrega, então a api responde 409 com "A cotação venceu. Confira o novo valor e confirme de novo.", e a tela mostra a cotação nova.
- **CA-9** · Dado uma proposta aceita sem forma escolhida, quando a instituição clica em "Vou buscar (retirada)", então aparecem o endereço e o código de retirada da SPEC-012.
- **CA-10** · Dado uma proposta com a forma de chegada já escolhida, quando chega outro pedido de entrega ou de retirada para ela, então a api responde 409 com "A forma de chegada já foi escolhida.".
- **CA-11** · Dado o pedido de entrega, quando o serviço de entregas o envia ao simulador, então o corpo leva só o endereço, o CEP e o telefone de cada ponta, e os volumes, o peso e o volume em m³ da oferta; nenhum nome, razão social, CNPJ ou id de conta.
- **CA-12** · Dado o doador publicando uma oferta que vai de moto ou de carro, quando ele envia o formulário, então o campo "Telefone para a coleta" é obrigatório, com a legenda "Só o entregador recebe este número.", e telefone inválido mostra "Informe um telefone com DDD.".
- **CA-13** · Dado uma oferta conectada com entrega, quando o doador abre o painel, então a linha mostra "Entrega ENT-XXXX: entregue ao entregador com este código." e não mostra "Confirmar retirada".
- **CA-14** · Dado uma entrega pedida, quando o serviço de entregas avisa a api que ela foi entregue, então a proposta e a oferta ficam concluídas, a instituição vê "Entrega concluída em dd/mm/aaaa HH:MM" e a doação entra nos números de impacto (SPEC-014 a SPEC-016) no mês da entrega.
- **CA-15** · Dado um aviso de evento sem o token de serviço, ou com outro, quando chega a `/interno/entregas/eventos`, então a api responde 401 e nada muda.
- **CA-16** · Dado duas instituições com o mesmo histórico, uma com retirada e outra com entrega nas doações aceitas, quando a pontuação da próxima proposta é calculada, então o componente de equidade é igual para as duas.
- **CA-17** · Dado a proposta de outra instituição, ou o perfil doador ou admin, quando chamam as rotas de cotação, entrega ou escolha da retirada, então a api responde 404 (outra instituição) ou 403 (outro perfil).

## Fora de escopo

- **Acompanhar a entrega com horários, falta de entregador, cancelamento e nova cotação:** HU #55 e #56. Aqui a tela mostra só a situação atual; uma entrega `sem-entregador` ou `cancelado` fica com a situação na tela, sem nova tentativa.
- **Webhook assinado do simulador** (ADR-022): o serviço de entregas consulta o simulador a cada 15 segundos até os webhooks existirem.
- **Painel do operador do simulador:** HU #60.
- **Espera e nova cotação periódica** quando nenhuma entrega é possível (ADR-018, "Espera").
- **Pagamento real** e dividir o custo com o doador, como a HU diz.
- **Telefone no cadastro:** o telefone vem por oferta; as ofertas já publicadas, sem ele, ficam só com a retirada (CA-3).

## Riscos e perguntas

- **Prazo.** Um app novo, com banco próprio, e a implantação dele e do simulador antes do code freeze de 10/12, às 17h. Se o tempo faltar, a implantação em produção vai por último, depois de homologação.
- **Telefone por oferta.** Escolhido para não mudar o cadastro (SPEC-001, SPEC-004) agora; não bloqueia nenhum `CA-N`.
- **Proposta já aceita antes desta spec.** As aceitas sem forma escolhida e já com o código de retirada continuam como retirada; não há migração.

## Pendências de outros times

- Nenhuma: o simulador é do próprio projeto (SPEC-017).

---

Conferência antes de aprovar (ou rode a skill `revisar-spec`):

- [x] O campo **HU** aponta para a issue da história, e todo critério de aceite da HU está coberto por um `CA-N` (ou em "Fora de escopo", com o motivo)
- [x] Todo critério vira um teste automático sem interpretação
- [x] Há pelo menos um caso de erro (recusa, sem permissão, dado inválido) e um de borda (lista vazia, limite, fuso, tela estreita)
- [x] Todo endpoint ou integração citado existe no contrato, ou está em "Pendências de outros times"
- [x] "Fora de escopo" tem pelo menos um item
- [x] Nenhuma pergunta aberta bloqueia o `CA-1`

## Implementação

Branch `199-escolher-entre-entrega-e-retirada`. Testes da api em `apps/api/test/entregas.e2e-spec.ts` (e2e) e `src/modulos/conexoes/propostas.service.spec.ts`; do serviço em `apps/entregas/`; do web em `apps/web/src/modulos/conexoes/conexoes.test.tsx` e `ofertas/ofertas.test.tsx`; dos contratos em `packages/contratos/src/`.

| Critério | Teste | Situação |
| -------- | ----- | -------- |
| CA-1 | e2e (sem endereço nem código; cotação); `propostas.service.spec.ts` (o aceite não sorteia o código); `conexoes.test.tsx` | ✅ |
| CA-2 | e2e (refrigerada); `propostas.service.spec.ts` (`motivoSemEntrega`, refrigerado e limite); `conexoes.test.tsx` | ✅ |
| CA-3 | e2e (sem CEP); `propostas.service.spec.ts` (sem telefone); `conexoes.test.tsx` | ✅ |
| CA-4 | e2e (503); `conexoes.test.tsx` (a mensagem, "Tentar de novo" e a retirada). A api troca a mensagem de todo 5xx pela genérica, por isso o texto da spec é do web | ✅ |
| CA-5 | `conexoes.test.tsx` | ✅ |
| CA-6 | e2e; `propostas.service.spec.ts`; `conexoes.test.tsx` (o corpo enviado e a entrega pedida); `apps/entregas` `entregas.service.spec.ts` (pedido e idempotência) | ✅ |
| CA-7 | e2e (400); `conexoes.test.ts` dos contratos; `conexoes.test.tsx` | ✅ |
| CA-8 | e2e (409 e nada gravado); `simulador.spec.ts` do serviço (409 repassado); `conexoes.test.tsx` (a cotação nova) | ✅ |
| CA-9 | e2e; `propostas.service.spec.ts`; `conexoes.test.tsx` | ✅ |
| CA-10 | e2e; `propostas.service.spec.ts` | ✅ |
| CA-11 | e2e (o que a api manda ao serviço); `entregas.service.spec.ts` do serviço (o que vai ao simulador) | ✅ |
| CA-12 | e2e (400); `ofertas.test.ts` dos contratos; `ofertas.test.tsx` (campo, legenda e oferta refrigerada sem o campo) | ✅ |
| CA-13 | e2e; `ofertas.service.spec.ts`; `ofertas.test.tsx` | ✅ |
| CA-14 | e2e (oferta concluída, data e impacto); `propostas.service.spec.ts`; `acompanhamento.service.spec.ts` do serviço (aviso com o token); `conexoes.test.tsx` (a data) | ✅ |
| CA-15 | e2e (sem token, com outro token e sem token com corpo inválido, todos 401); a borda responde 404 em `/api/interno` (conferido no `pnpm completo`) | ✅ |
| CA-16 | e2e (equidade igual para entrega e retirada) | ✅ |
| CA-17 | e2e (404 de outra instituição e 403 do doador) | ✅ |

Desvios e decisões:

- Sem os webhooks do simulador (ainda planejados no ADR-022), o serviço de entregas consulta a situação de cada entrega a cada 15 s e avisa a api até a situação final.
- Depois do aceite, a tela fica na proposta com o aviso "Proposta aceita.", em vez de voltar à lista (SPEC-011, CA-7), para a escolha do CA-1 aparecer em seguida.
- O simulador roda só na rede interna dos ambientes, sem domínio, enquanto o painel do operador não existe.

