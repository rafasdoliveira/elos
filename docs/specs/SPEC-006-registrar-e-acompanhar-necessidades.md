# SPEC-006 · Registrar e acompanhar necessidades

- **Situação:** implementada
- **Dono:** @rafasdoliveira
- **Autor:** @daniazevedo7
- **Aprovada por:** @daniazevedo7, 2026-12-08
- **Data:** 2026-12-08
- **HU:** #49
- **Issue:** #137
- **Tipo:** feat
- **Área:** api e web, módulo `necessidades` (novo); lê a frente da instituição do módulo `instituicoes` (SPEC-004)
- **Origem:** HU #49 e protótipo (#42), telas 2.2, 2.6, 5.10 e 5.11, e os ajustes D1 e D4
- **ADRs relacionados:** ADR-008, ADR-012, ADR-014, ADR-019, ADR-020

## Problema

As instituições aprovadas (SPEC-004 e SPEC-005) ainda não conseguem dizer à plataforma o que precisam receber. Sem necessidades registradas, a conexão por pontuação (ADR-019) não tem com o que comparar as ofertas dos doadores, e nenhuma doação chega. A instituição também não tem onde acompanhar quanto de cada pedido já foi atendido.

## Quem usa

- **Responsável pela instituição** (perfil `instituicao`, conta aprovada), no computador ou no celular. Registra as necessidades quando surgem e acompanha algumas vezes por semana.
- **Doadores** nunca veem necessidades (ajuste D4 do protótipo e ADR-008): a conexão é feita pela plataforma.
- **Admin** não usa estas telas.

## Contratos e integrações

Nenhum destes endpoints existe: eles nascem com esta spec, todos com `@Perfis('instituicao')`, e os schemas ficam em `packages/contratos/src/necessidades.ts`. O `{id}` é um id opaco (ADR-008).

| Método | Caminho                                       | Uso                                                                                 |
| ------ | --------------------------------------------- | ----------------------------------------------------------------------------------- |
| GET    | `/api/necessidades?situacao=<situação>`       | Necessidades da própria instituição numa situação: `aberta`, `em-andamento`, `atendida` ou `encerrada` |
| POST   | `/api/necessidades`                           | Registrar                                                                           |
| GET    | `/api/necessidades/{id}`                      | Uma necessidade da própria instituição                                              |
| PUT    | `/api/necessidades/{id}`                      | Editar                                                                              |
| POST   | `/api/necessidades/{id}/encerramento`         | Encerrar                                                                            |

A frente da instituição vem do cadastro (SPEC-004, #130).

**Categorias aceitas por frente** (decidido em 2026-12-08 com @daniazevedo7):

| Frente             | Categorias                                                        |
| ------------------ | ----------------------------------------------------------------- |
| Alimentação        | Alimentos, Outros                                                 |
| Saúde              | Produtos de higiene, Materiais de limpeza, Outros (e Medicamentos, fechada) |
| Assistência social | Alimentos, Produtos de higiene, Materiais de limpeza, Outros      |

**Unidades:** "kg", "litros", "unidades", "pacotes" e "caixas".

## Critérios de aceite

**Registrar (telas 2.2 e 5.11, "Nova necessidade")**

- **CA-1** · Dado uma instituição aprovada da frente de alimentação, quando ela preenche "O que precisamos" com "Arroz", escolhe a categoria "Alimentos", a quantidade 60, a unidade "pacotes" e a prioridade "Alta", e clica em "Registrar necessidade", então a api responde 201, a necessidade fica `aberta` com 0 atendido, e o web leva à lista "Abertas" com o aviso "Necessidade registrada." e o item "Arroz" mostrando "0 de 60 pacotes" e "Prioridade alta".
- **CA-2** · Dado a tela "Nova necessidade", quando a instituição abre a lista "Categoria", então só aparecem as categorias da frente dela, na tabela de "Contratos e integrações"; na frente de saúde, "Medicamentos" aparece desabilitada, com o texto "Em breve".
- **CA-3** · Dado um `POST /api/necessidades` com uma categoria que a frente da instituição não aceita, quando a api recebe, então responde 422 com "Esta categoria não é aceita pela frente da instituição." e nada é gravado.
- **CA-4** · Dado um `POST /api/necessidades` com a categoria "medicamentos", de qualquer frente, quando a api recebe, então responde 422 com "Esta categoria ainda não está aberta." e nada é gravado (ADR-020).
- **CA-5** · Dado o formulário com "O que precisamos" vazio, a quantidade vazia, zero ou negativa, ou sem categoria, unidade ou prioridade, quando a instituição clica em "Registrar necessidade", então o campo com problema mostra "Campo obrigatório." ou, na quantidade, "Informe uma quantidade maior que zero.", e nada é enviado; a api valida com o mesmo schema e responde 400.
- **CA-6** · Dado o campo "O que precisamos" com mais de 120 caracteres ou a quantidade acima de 100000, quando a instituição envia, então o campo mostra "Use até 120 caracteres." ou "Informe uma quantidade até 100000.", e a api responde 400.

**Data-limite (ajuste D1)**

- **CA-7** · Dado o campo opcional "Precisamos até", quando a instituição o vê, então ele tem a legenda "Depois dessa data a necessidade é encerrada."; registrar sem ele é aceito, e a necessidade fica sem data-limite.
- **CA-8** · Dado "Precisamos até" com uma data anterior a hoje no horário de Fortaleza (`America/Fortaleza`), quando a instituição envia, então o campo mostra "Escolha hoje ou uma data futura." e a api responde 400.
- **CA-9** · Dado uma necessidade `aberta` com "Precisamos até" igual a 10/12/2026, quando a hora de Fortaleza passa de 23:59 de 10/12/2026, então em até 15 minutos ela fica `encerrada`, com a data do encerramento gravada e o motivo "data-limite".
- **CA-10** · Dado uma necessidade `em-andamento` com a data-limite vencida, quando passa a data, então ela continua `em-andamento`: a proposta em curso segue até o fim (ADR-019).

**Acompanhar (tela 2.6, "Necessidades")**

- **CA-11** · Dado necessidades nas quatro situações, quando a instituição abre `/instituicao/necessidades`, então a tela "Necessidades" mostra as abas "Abertas", "Em andamento", "Atendidas" e "Encerradas", com "Abertas" escolhida, e cada aba lista só as necessidades daquela situação, as mais novas primeiro.
- **CA-12** · Dado uma necessidade de 60 pacotes com 40 atendidos, quando a instituição a vê em qualquer aba, então o item mostra "40 de 60 pacotes", a categoria, a prioridade ("Prioridade alta", "Prioridade média" ou "Prioridade baixa") e, se houver, "Até dd/mm/aaaa".
- **CA-13** · Dado uma aba sem necessidades, quando a instituição a abre, então a tela mostra "Nenhuma necessidade aqui."; na aba "Abertas", mostra também o botão "Nova necessidade".
- **CA-14** · Dado uma necessidade encerrada, quando a instituição abre a aba "Encerradas", então o item mostra "Encerrada pela instituição em dd/mm/aaaa" ou "Encerrada pela data-limite em dd/mm/aaaa".

**Editar e encerrar**

- **CA-15** · Dado uma necessidade `aberta`, quando a instituição clica em "Editar", muda a quantidade para 80 e clica em "Salvar", então a api responde 200, a necessidade passa a "0 de 80 pacotes", e o web volta à lista com o aviso "Necessidade atualizada.".
- **CA-16** · Dado uma necessidade `aberta` com 40 atendidos, quando a instituição tenta salvar a quantidade 30, então o campo mostra "A quantidade não pode ser menor que o já atendido (40 pacotes)." e a api responde 400.
- **CA-17** · Dado uma necessidade `aberta`, quando a instituição clica em "Encerrar" e confirma em "Encerrar necessidade", então a api responde 204, ela vai para a aba "Encerradas" com "Encerrada pela instituição em <data>", e o web mostra "Necessidade encerrada.".
- **CA-18** · Dado uma necessidade `em-andamento`, `atendida` ou `encerrada`, quando a instituição a vê, então os botões "Editar" e "Encerrar" não aparecem; um `PUT` ou `POST .../encerramento` para ela responde 409 com "Só necessidades abertas podem ser alteradas.".

**Permissões, dados e bordas**

- **CA-19** · Dado uma necessidade de outra instituição, quando a instituição chama `GET`, `PUT` ou `POST .../encerramento` com o id dela, então a api responde 404 com "Necessidade não encontrada.", sem dizer que ela existe.
- **CA-20** · Dado uma sessão de doador ou de admin, quando ela chama qualquer endpoint de `/api/necessidades`, então a api responde 403; sem sessão, responde 401.
- **CA-21** · Dado o registro, a edição ou o encerramento de uma necessidade, quando a api grava, então o log registra pelo `RegistroDeAcoes` a ação `necessidade.registrada`, `necessidade.editada` ou `necessidade.encerrada`, com o id opaco e o perfil da conta, sem o texto de "O que precisamos".
- **CA-22** · Dado uma tela de 360 px de largura, quando a instituição abre "Necessidades" e "Nova necessidade", então o conteúdo fica em uma coluna e a página não tem rolagem horizontal.

## Fora de escopo

- **Cartões do painel com o que a instituição já recebeu** (por categoria e número de doações, no mês e no total, e a mensagem de quem ainda não recebeu nada; critérios da HU #49): dependem de conexões concluídas, que ainda não existem. Entram numa segunda spec da HU #49, escrita quando as conexões existirem; a HU só fecha com ela.
- **Mudar a situação para "em andamento" e "atendida" e somar o atendido:** é feito pela conexão (ADR-019), na spec das conexões. Aqui as duas situações só são mostradas.
- Necessidade recorrente e texto livre de observações (fora do escopo da HU; ajuste D4).
- Abrir a categoria "Medicamentos": spec de medicamentos (ADR-020).
- Busca, filtros e paginação das listas.

## Riscos e perguntas

- **Categorias por frente.** Decidido em 2026-12-08 com @daniazevedo7 (tabela de "Contratos e integrações"). Não bloqueia nenhum `CA-N`.
- **Ordem com a SPEC-004.** A implementação começa depois que a #130 (cadastro de instituição) entrar na `develop`: a frente vem dela. A spec pode ser aprovada antes. Não bloqueia nenhum `CA-N`.
- **Quantidade inteira.** A quantidade é um número inteiro (de 1 a 100000), também em kg e litros. Se a equipe quiser casas decimais ("2,5 kg"), o CA-5 e o CA-6 mudam. Não bloqueia o `CA-1`.
- **Lista de unidades.** As cinco unidades são uma proposta; mudar a lista não muda os critérios. Não bloqueia nenhum `CA-N`.
- **Aba "Encerradas".** A HU cita abertas, em andamento e atendidas; esta spec acrescenta "Encerradas" para a necessidade encerrada não sumir da tela (CA-11 e CA-14).
- **Textos das telas.** Falta conferir com as telas 2.2, 2.6, 5.10 e 5.11 do Figma. Bloqueia só os textos, não o comportamento.

---

Conferência antes de aprovar (ou rode a skill `revisar-spec`):

- [x] O campo **HU** aponta para a issue da história, e todo critério de aceite da HU está coberto por um `CA-N` (ou em "Fora de escopo", com o motivo)
- [x] Todo critério vira um teste automático sem interpretação
- [x] Há pelo menos um caso de erro (recusa, sem permissão, dado inválido) e um de borda (lista vazia, limite, fuso, tela estreita)
- [x] Todo endpoint ou integração citado existe no contrato, ou está em "Pendências de outros times"
- [x] "Fora de escopo" tem pelo menos um item
- [x] Nenhuma pergunta aberta bloqueia o `CA-1`

## Implementação

Branch `137-registrar-e-acompanhar-necessidades`. Arquivos de teste: contratos em `packages/contratos/src/necessidades.test.ts`; api em `apps/api/src/modulos/necessidades/necessidades.service.spec.ts` e `apps/api/test/necessidades.e2e-spec.ts`; web em `apps/web/src/modulos/necessidades/necessidades.test.tsx` e `apps/web/src/compartilhado/horario.test.ts`.

| Critério | Teste | Situação |
| -------- | ----- | -------- |
| CA-1 | contratos; service; e2e; web (aviso, item e corpo enviado) | ✅ |
| CA-2 | contratos; service e e2e (`GET /necessidades/frente`); web (alimentação e medicamentos fechada na saúde) | ✅ |
| CA-3 | contratos; service; e2e; web (mensagem da api) | ✅ |
| CA-4 | service; e2e | ✅ |
| CA-5 | contratos; e2e; web | ✅ |
| CA-6 | contratos; e2e; web | ✅ |
| CA-7 | contratos; service; e2e; web (legenda e envio) | ✅ |
| CA-8 | contratos (virada do dia em Fortaleza); service; e2e; web | ✅ |
| CA-9 | service (23:59 e 00:00 em Fortaleza); e2e | ✅ |
| CA-10 | service; e2e | ✅ |
| CA-11 | contratos; service; e2e; web (abas e troca de aba) | ✅ |
| CA-12 | web | ✅ |
| CA-13 | web (abertas com o botão e atendidas sem ele) | ✅ |
| CA-14 | contratos; service; web; data em Fortaleza em `horario.test.ts` | ✅ |
| CA-15 | service; e2e; web | ✅ |
| CA-16 | contratos; service; e2e; web | ✅ |
| CA-17 | service; e2e; web | ✅ |
| CA-18 | service; e2e (PUT e encerramento); web | ✅ |
| CA-19 | service; e2e (GET, PUT e encerramento); web | ✅ |
| CA-20 | service (conta sem instituição); e2e (doador, admin e sem sessão) | ✅ |
| CA-21 | service (registrada, editada e encerrada) | ✅ |
| CA-22 | verificação manual | 👁 |

- **Fora da spec, mas necessário:** `GET /api/necessidades/frente` devolve a frente da instituição da sessão (`frenteDaInstituicao` em `@elos/contratos`). Sem ele, a tela não sabe quais categorias mostrar (CA-2). Também precisa de `@Perfis('instituicao')`.
- **CA-2, o "Em breve":** a opção aparece como "Medicamentos (Em breve)", desabilitada.
- **CA-9, o agendamento e o log:** o `NecessidadesVencidas` roda a cada minuto com `@Interval`, como o `OfertasVencidas`, e o agendamento não é testado. O encerramento pela data-limite registra `necessidade.encerrada` sem conta (`registrarSemConta`), porque quem encerra é o relógio. Sai um evento por rodada, sem a quantidade encerrada, como o `oferta.expirada`: o `RegistroDeAcoes` não aceita campos extras.
- **CA-5, a quantidade vazia:** mostra "Campo obrigatório.", como os outros campos vazios. Zero ou negativa mostra "Informe uma quantidade maior que zero.".
- **CA-16, a corrida:** se o atendido passar da nova quantidade entre a leitura e a gravação, a api responde 400 com a mesma mensagem do CA-16.
- **CA-18, pela URL:** a tela de edição de uma necessidade que não está aberta mostra "Só necessidades abertas podem ser alteradas." no lugar do formulário.
- **CA-13, o botão:** "Nova necessidade" aparece sempre na aba "Abertas", vazia ou não, porque é o caminho para o CA-1. Nas outras abas, não aparece.
- **CA-17, o diálogo:** o título é "Encerrar a necessidade?", e o botão de confirmar, "Encerrar necessidade".
- **CA-22 (verificação manual):** o jsdom não mede layout. As abas usam `flex-wrap`, os campos de quantidade e unidade ficam em uma coluna até `sm`, e a lista usa `flex-wrap` e `break-words`. Falta conferir no DevTools, em 360 px, as telas "Necessidades" e "Nova necessidade". Até essa conferência, a spec fica "aprovada".
- **Painel:** o painel provisório `/instituicao` ganhou o botão "Necessidades", que leva à tela 2.6.
