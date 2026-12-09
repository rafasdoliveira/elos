# SPEC-010 · Calcular a conexão e propor a doação

- **Situação:** implementada
- **Dono:** @rafasdoliveira
- **Autor:** @daniazevedo7
- **Aprovada por:** @daniazevedo7, 2026-12-09
- **Data:** 2026-12-09
- **HU:** #52
- **Issue:** #151
- **Tipo:** feat
- **Área:** api, módulo `conexoes` (novo), que lê ofertas (SPEC-007), necessidades (SPEC-006) e instituições (SPEC-004); e-mail em `compartilhado/email/`; web, só a situação nova na lista do doador (SPEC-008)
- **Origem:** HU #52, primeira de duas specs (decidido em 2026-12-09 com @daniazevedo7); protótipo (#42), telas 2.3 e 5.9
- **ADRs relacionados:** ADR-008, ADR-014, ADR-015, ADR-019, ADR-020, ADR-026

## Problema

Doadores publicam ofertas (SPEC-007) e instituições registram necessidades (SPEC-006), mas nada liga uma à outra: a oferta fica "Aguardando conexão" até vencer, e a necessidade nunca é atendida. O ADR-019 decide que a plataforma faz a ligação por pontuação, com equidade, e que a instituição escolhida tem um prazo para aceitar. Sem esse cálculo, o fluxo principal do Elos não fecha.

## Quem usa

- **Ninguém aciona diretamente:** a api faz a conexão sozinha, numa rodada a cada minuto.
- **Responsável pela instituição** (perfil `instituicao`) recebe o e-mail da proposta e o lembrete (ADR-026). As telas da proposta, o aceite e a recusa são da SPEC-011.
- **Doador** (perfil `empresa`) vê só que a oferta está aguardando a resposta de uma instituição, sem saber qual (ADR-008).
- **Admin** não usa esta spec.

## Contratos e integrações

Nenhum endpoint novo: a conexão roda dentro da api. O que muda nos contratos que já existem:

| Método | Caminho                                | Mudança                                                                            |
| ------ | -------------------------------------- | ---------------------------------------------------------------------------------- |
| GET    | `/api/ofertas`                         | A situação da oferta ganha `em-proposta` (`situacaoDaOferta` em `@elos/contratos`) |
| POST   | `/api/ofertas/{id}/cancelamento`       | A oferta `em-proposta` não é cancelada (409, como a expirada)                      |

O e-mail sai pela `EnvioDeEmail` (ADR-015). O link dele aponta para `/instituicao/propostas/{id}`, a tela da SPEC-011; o `{id}` é o id opaco da proposta (ADR-008).

**Pontuação (valores iniciais, fixos no código no MVP; decidido em 2026-12-09 com @daniazevedo7):**

| Componente  | Peso | Como vale de 0 a 100                                                                                                                                                                        |
| ----------- | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridade  | 30   | Alta 100, média 60, baixa 20 (a da necessidade)                                                                                                                                             |
| Urgência    | 25   | Pelos dias até a validade da oferta, no dia de Fortaleza: 0 dia vale 100; 7 dias ou mais, 0; entre eles, `100 × (7 − dias) ÷ 7`, arredondado                                                |
| Proximidade | 20   | Pelo CEP do doador e da instituição: os 5 primeiros dígitos iguais valem 100; 4, 75; 3, 50; 2, 25. Sem CEP de um dos lados, 0                                                               |
| Equidade    | 25   | Média, arredondada, de duas notas da instituição: **tempo** desde a última doação aceita (nunca ou 30 dias ou mais: 100; senão `100 × dias ÷ 30`) e **volume** de doações aceitas nos últimos 30 dias (0: 100; 5 ou mais: 0; senão `100 − 20 × quantidade`) |

A pontuação é `(30 × prioridade + 25 × urgência + 20 × proximidade + 25 × equidade) ÷ 100`, arredondada, de 0 a 100.

**Prazo para responder (ADR-026):** 2 horas para a oferta perecível e 24 horas para as demais. É perecível a oferta cuja validade vence em até 3 dias, contando hoje, no dia de Fortaleza.

## Critérios de aceite

**Propor**

- **CA-1** · Dado uma oferta `disponivel` de alimentos e uma necessidade aberta compatível (CA-2), quando a rodada da conexão roda (a cada minuto), então a api cria uma proposta `pendente` para a necessidade de maior pontuação, com o prazo para responder; a oferta passa a `em-proposta` e a necessidade, a `em-andamento`.
- **CA-2** · Dado necessidades de várias instituições, quando a rodada escolhe, então só concorrem as necessidades `aberta` da mesma categoria da oferta, de instituição com a conta `aprovada`, cuja frente aceita a categoria (tabela da SPEC-006) e cujo CEP tem os 2 primeiros dígitos iguais aos do CEP do doador; sem CEP de um dos lados, a necessidade concorre com a proximidade 0.
- **CA-3** · Dado uma oferta `disponivel` sem nenhuma necessidade compatível, quando a rodada roda, então nenhuma proposta é criada, a oferta continua `disponivel` e volta a concorrer nas rodadas seguintes, inclusive quando uma necessidade compatível for registrada depois.
- **CA-4** · Dado uma necessidade de prioridade alta, uma oferta com a validade para daqui a 1 dia, CEPs com os 5 primeiros dígitos iguais e uma instituição que nunca recebeu doação, quando a rodada calcula, então os componentes são prioridade 100, urgência 86, proximidade 100 e equidade 100, e a pontuação é 97.
- **CA-5** · Dado uma instituição cuja última doação aceita foi há 15 dias e que aceitou 2 doações nos últimos 30 dias, quando a rodada calcula, então a equidade dela é 55 (tempo 50 e volume 60).
- **CA-6** · Dado duas necessidades compatíveis com a mesma pontuação, quando a rodada escolhe, então a proposta vai para a necessidade registrada primeiro.
- **CA-7** · Dado uma proposta criada, quando se consulta o banco, então ela guarda a pontuação, os quatro componentes e os pesos usados, sem nome, CNPJ, endereço nem CEP de nenhuma das partes (ADR-019, "Explicável").
- **CA-8** · Dado uma oferta com a validade em até 3 dias, contando hoje no dia de Fortaleza, quando a proposta é criada, então o prazo para responder é de 2 horas; com a validade mais distante, é de 24 horas.
- **CA-9** · Dado uma oferta `em-proposta` ou uma necessidade `em-andamento`, quando a rodada roda, então nenhuma das duas recebe outra proposta: cada oferta e cada necessidade tem no máximo uma proposta `pendente`.

**Avisar (ADR-026)**

- **CA-10** · Dado uma proposta criada, quando a api grava, então envia um e-mail para o e-mail de acesso da instituição com o assunto "Nova proposta de doação no Elos" e um texto com a categoria, o produto, a quantidade de itens, "Responda até dd/mm/aaaa HH:MM" (no horário de Fortaleza) e o link `<WEB_URL>/instituicao/propostas/<id>`; o e-mail não traz nome, CNPJ, endereço, CEP nem distância do doador.
- **CA-11** · Dado que o envio do e-mail da proposta falha, quando a api cria a proposta, então a proposta continua criada com o mesmo prazo, e o log registra `email.proposta.falhou` com o id opaco da conta da instituição.
- **CA-12** · Dado uma proposta `pendente` quando resta um quarto do prazo, quando a rodada roda, então a instituição recebe um e-mail de lembrete com o assunto "Lembrete: proposta de doação aguardando resposta" e o mesmo prazo; o lembrete sai uma vez só, e não sai para a proposta que já foi respondida.

**Prazo vencido**

- **CA-13** · Dado uma proposta `pendente` com o prazo vencido, quando a rodada roda, então a proposta passa a `expirada`, a necessidade volta a `aberta`, a oferta volta a `disponivel`, e na mesma rodada a oferta concorre de novo sem as necessidades da instituição que deixou vencer.
- **CA-14** · Dado uma instituição que deixou uma proposta vencer, quando a rodada calcula a equidade dela para outras ofertas, então a nota não muda: só doações aceitas contam.
- **CA-15** · Dado uma proposta `pendente` cuja oferta passa da validade, quando a rodada roda, então a proposta passa a `expirada`, a necessidade volta a `aberta` e a oferta fica `expirada`, sem concorrer de novo.

**Doador e anonimato**

- **CA-16** · Dado uma oferta `em-proposta`, quando o doador abre "Minhas ofertas", então ela mostra a situação "Aguardando resposta da instituição" e não tem o botão "Cancelar oferta"; um `POST /api/ofertas/{id}/cancelamento` para ela responde 409 com "Só ofertas aguardando conexão podem ser canceladas.".
- **CA-17** · Dado uma proposta criada, vencida ou com lembrete, quando a api registra no log, então registra `proposta.criada`, `proposta.expirada` ou `proposta.lembrete` sem conta (`registrarSemConta`), sem id de oferta, de necessidade, de instituição nem de doador.

## Fora de escopo

- **Telas da proposta, aceite e recusa, frases que explicam cada componente, contador no painel e o que acontece com a quantidade no aceite:** SPEC-011, a segunda spec da HU #52.
- **Dividir a oferta:** a oferta vai inteira para uma necessidade, mesmo maior que o que falta. O restante voltar para nova rodada (ADR-019, "Quantidade") fica para depois do MVP.
- **Pesos e prazos configuráveis pelo admin, com histórico** (ADR-019): ficam fixos no código no MVP e entram numa HU própria.
- **Distância em km e geocodificação:** a proximidade usa o CEP no MVP.
- **Entrega e retirada depois do aceite** (ADR-018): HUs próprias.
- **Situação "conectada" da oferta** para o doador: entra com o aceite, na SPEC-011.
- Notificação push e outros canais (ADR-026).

## Riscos e perguntas

- **Pesos fixos contra o ADR-019.** O ADR pede pesos configurados pelo admin; aqui ficam fixos (decidido em 2026-12-09 com @daniazevedo7). Não contraria o ADR: a configuração pelo admin fica para depois, com os valores desta spec como iniciais. Não bloqueia nenhum `CA-N`.
- **Proximidade pelo CEP.** Decidido em 2026-12-09 com @daniazevedo7. Os 2 primeiros dígitos iguais fazem o papel da "distância máxima de entrega" do ADR-019; dígitos iguais do CEP não garantem distância pequena em toda cidade. Não bloqueia nenhum `CA-N`.
- **Quantidade da oferta.** A oferta tem itens com a quantidade de unidades, e a necessidade tem quantidade numa unidade (kg, litros, pacotes...). Esta spec não compara as duas: a oferta vai inteira (ver "Fora de escopo"). Como somar o atendido no aceite fica na SPEC-011.
- **Rodada a cada minuto.** Com muitas ofertas, a rodada pode demorar; ela não se sobrepõe à seguinte (como o `OfertasVencidas`). Não bloqueia nenhum `CA-N`.
- **Textos dos e-mails.** Falta conferir com o protótipo. Bloqueia só os textos do CA-10 e do CA-12.

---

Conferência antes de aprovar (ou rode a skill `revisar-spec`):

- [x] O campo **HU** aponta para a issue da história, e todo critério de aceite da HU está coberto por um `CA-N` (ou em "Fora de escopo", com o motivo)
- [x] Todo critério vira um teste automático sem interpretação
- [x] Há pelo menos um caso de erro (recusa, sem permissão, dado inválido) e um de borda (lista vazia, limite, fuso, tela estreita)
- [x] Todo endpoint ou integração citado existe no contrato, ou está em "Pendências de outros times"
- [x] "Fora de escopo" tem pelo menos um item
- [x] Nenhuma pergunta aberta bloqueia o `CA-1`

## Implementação

Branch `151-calcular-a-conexao-e-propor`. Arquivos de teste: funções da pontuação em `apps/api/src/modulos/conexoes/pontuacao.spec.ts`; service em `apps/api/src/modulos/conexoes/conexoes.service.spec.ts`; banco real em `apps/api/test/conexoes.e2e-spec.ts`; contrato em `packages/contratos/src/ofertas.test.ts`; web em `apps/web/src/modulos/ofertas/ofertas.test.tsx`.

| Critério | Teste | Situação |
| -------- | ----- | -------- |
| CA-1 | pontuação (maior pontuação ganha); service (prazo); e2e (proposta pendente, situações, maior pontuação) | ✅ |
| CA-2 | pontuação (frente, CEP longe, sem CEP de cada lado); e2e (conta pendente, frente, CEP, data-limite vencida, categoria, sem CEP) | ✅ |
| CA-3 | pontuação; e2e (continua disponível e concorre quando surge a necessidade) | ✅ |
| CA-4 | pontuação (exemplo da spec, pesos e cada nota) | ✅ |
| CA-5 | pontuação; e2e (doação aceita há 15 dias) | ✅ |
| CA-6 | pontuação; e2e | ✅ |
| CA-7 | e2e (os pesos e as colunas gravadas, sem dados das partes) | ✅ |
| CA-8 | pontuação (hoje, amanhã, depois de amanhã e o quarto dia); service (2 horas); e2e (24 horas) | ✅ |
| CA-9 | service (corrida na gravação); e2e (oferta e necessidade) | ✅ |
| CA-10 | service (prazo em Fortaleza e link); e2e (destinatário, assunto, texto e nada do doador) | ✅ |
| CA-11 | service (proposta e lembrete) | ✅ |
| CA-12 | service (lembrete já mandado por outra rodada); e2e (um só e com o mesmo prazo, antes do quarto e proposta respondida) | ✅ |
| CA-13 | service (proposta respondida no meio do caminho); e2e (próxima instituição na mesma rodada e volta a disponível) | ✅ |
| CA-14 | e2e (a vencida não conta; a aceita conta) | ✅ |
| CA-15 | e2e | ✅ |
| CA-16 | contrato; e2e (lista e 409 no cancelamento); web | ✅ |
| CA-17 | service (criada, expirada e lembrete) | ✅ |

- **A rodada:** a `RodadaDaConexao` roda a cada minuto com `@Interval`, como o `OfertasVencidas`, e o agendamento não é testado. A ordem é: expirar as vencidas, mandar os lembretes e propor as ofertas disponíveis, das mais antigas para as mais novas.
- **Banco:** o modelo `Proposta` guarda também os dias sem doação e as aceitas em 30 dias da hora do cálculo, para as frases da SPEC-011. A oferta ganhou a situação `em_proposta` (no contrato, `em-proposta`).
- **Testes e2e:** passam a rodar um arquivo de cada vez (`fileParallelism: false`), porque a rodada olha todas as ofertas e necessidades do banco. O e2e da conexão desliga o agendador. Como o banco do e2e é o mesmo do `pnpm dev`, rodar o e2e com dados de desenvolvimento no banco pode criar ou expirar propostas desses dados.
- **CA-2, a data-limite:** a necessidade com a data-limite vencida não concorre, mesmo antes de o `NecessidadesVencidas` encerrá-la (achado da revisão).
- **Risco, o produto no e-mail:** o produto é texto livre do doador e pode trazer o nome do estabelecimento ("Pão da Padaria X"), o que o identificaria (ADR-008). A spec pede o produto; o risco vale também para a SPEC-011.
- **CA-5 e CA-14, a doação aceita:** o aceite é da SPEC-011. Até ela, o teste marca a proposta como aceita direto no banco.
- **CA-10, os itens:** o e-mail mostra quantos itens a oferta tem, como a lista do doador (SPEC-008).
