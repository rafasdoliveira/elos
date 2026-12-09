# SPEC-004 · Cadastrar instituição pelo CNPJ

- **Situação:** aprovada
- **Dono:** @rafasdoliveira
- **Autor:** @AMorlin
- **Aprovada por:** @AMorlin, 2026-12-08
- **Data:** 2026-12-08
- **HU:** #46
- **Issue:** #130
- **Tipo:** feat
- **Área:** api e web, módulo `instituicoes` (novo), ao lado do `doadores` (SPEC-001); contas e autenticação (ADR-012); consulta do CNPJ e e-mail em `compartilhado/`
- **Origem:** HU #46 e protótipo (#42), tela 1.2 com "Sou instituição (ONG)" e o ajuste D5, e telas 1.3 e 1.4
- **ADRs relacionados:** ADR-008, ADR-012, ADR-015, ADR-020, ADR-021

## Problema

Instituições sociais (ONGs de alimentação, saúde e assistência social) recebem doações de forma irregular, por contato direto, sem saber o que há disponível perto delas. Para receber pela plataforma, a instituição precisa de uma conta, e o ADR-021 exige que só entidades reais e sem fins lucrativos, com CNPJ ativo, recebam doações. A frente de atuação decide o que a instituição pode receber, e medicamentos só vão para a frente de saúde com responsável técnico (ADR-020). Hoje só o estabelecimento doador consegue se cadastrar (SPEC-001): o lado de quem recebe não existe.

## Quem usa

- **Responsável pela instituição**, sem conta, na tela de entrada ("Cadastre sua organização"), escolhendo "Sou instituição (ONG)". Faz o cadastro uma vez, no computador ou no celular.
- **Admin** não usa esta tela: aprova ou recusa o cadastro numa segunda spec da HU #47 (SPEC-003, "Fora de escopo").
- **Doadores** nunca veem os dados da instituição (ADR-008): esta spec não cria tela nem resposta vista por um doador. O nome e o registro do responsável técnico só chegam ao admin, na aprovação.

## Contratos e integrações

A consulta do CNPJ e o cadastro do doador já existem (SPEC-001). Esta spec acrescenta o tipo `instituicao` à consulta e o cadastro da instituição; os schemas ficam em `packages/contratos/src/instituicoes.ts`.

| Método | Caminho                                                       | Uso                                                                                          |
| ------ | ------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| GET    | `/api/cnpj/{cnpj}?para=instituicao` (pública, já com limite)  | Consultar o CNPJ e conferir, além da situação, a natureza jurídica                           |
| POST   | `/api/instituicoes` (pública, com limite de tentativas)       | Enviar o cadastro da instituição                                                             |
| GET    | `https://brasilapi.com.br/api/cnpj/v1/{cnpj}` (externa)       | Consulta pública do CNPJ, chamada só pela api; usa `codigo_natureza_juridica`, que já é lido |

**Naturezas jurídicas aceitas** (código da Receita Federal, como a BrasilAPI devolve):

| Código | Natureza jurídica                                                  |
| ------ | ------------------------------------------------------------------ |
| 3069   | Fundação Privada                                                   |
| 3204   | Estabelecimento, no Brasil, de Fundação ou Associação Estrangeiras |
| 3220   | Organização Religiosa                                              |
| 3301   | Organização Social (OS)                                            |
| 3999   | Associação Privada                                                 |

Qualquer outro código é recusado (CA-3 e CA-24).

## Critérios de aceite

Os textos de tela iguais aos da SPEC-001 estão repetidos aqui para o teste não depender da outra spec.

**Tipo de cadastro (tela 1.2)**

- **CA-1** · Dado a tela `/cadastro`, quando a pessoa abre a página, então vê os botões "Sou estabelecimento (doador)" e "Sou instituição (ONG)", com o de estabelecimento escolhido, e o formulário da SPEC-001.
- **CA-2** · Dado um CNPJ já consultado, quando a pessoa troca o tipo de cadastro, então o resultado da consulta some e o botão "Enviar cadastro" fica desabilitado até uma nova consulta.

**Consulta do CNPJ, com "Sou instituição (ONG)" escolhido**

- **CA-3** · Dado um CNPJ ativo na BrasilAPI com natureza jurídica fora da tabela de "Contratos e integrações", quando a pessoa clica em "Consultar", então a tela mostra "Este CNPJ não é de associação, fundação ou organização religiosa. Só essas entidades sem fins lucrativos podem se cadastrar como instituição." e o botão "Enviar cadastro" fica desabilitado; um `POST /api/instituicoes` com esse CNPJ responde 422 com a mesma mensagem.
- **CA-4** · Dado um CNPJ ativo com natureza jurídica da tabela, quando a pessoa consulta, então "Razão social" e "Endereço" aparecem preenchidos, sem edição, com o aviso "CNPJ ativo" e o texto "Razão social e endereço preenchidos pela consulta pública do CNPJ (BrasilAPI).".
- **CA-5** · Dado um CNPJ com os dígitos verificadores errados, quando a pessoa clica em "Consultar", então a tela mostra "CNPJ inválido. Confira os números." e a api não é chamada.
- **CA-6** · Dado um CNPJ que a BrasilAPI responde como inexistente, quando a pessoa consulta, então a tela mostra "Não encontramos este CNPJ na Receita Federal. Confira os números." e "Enviar cadastro" fica desabilitado; um `POST /api/instituicoes` com esse CNPJ responde 422.
- **CA-7** · Dado um CNPJ com situação cadastral diferente de "ATIVA", quando a pessoa consulta, então a tela mostra "Este CNPJ está <situação, em minúsculas> na Receita Federal. Só CNPJ ativo pode se cadastrar." e "Enviar cadastro" fica desabilitado; um `POST /api/instituicoes` com esse CNPJ responde 422.
- **CA-8** · Dado um CNPJ que já tem cadastro na plataforma, como instituição ou como doador, em qualquer situação, quando a pessoa o consulta como instituição, então a tela mostra "Este CNPJ já tem cadastro. Entre com o e-mail de acesso ou recupere a senha.", com os links "Entrar" e "Esqueci minha senha"; um `POST /api/instituicoes` com esse CNPJ responde 409.
- **CA-9** · Dado um CNPJ cadastrado como instituição, quando alguém o consulta ou envia como doador (`GET /api/cnpj/{cnpj}` e `POST /api/doadores`), então a consulta responde "já cadastrado" e o envio responde 409. Um CNPJ tem um cadastro só (ADR-021).
- **CA-10** · Dado que a BrasilAPI não responde em 5 segundos ou responde com erro 5xx ou 429, quando a pessoa consulta, então a tela mostra "A consulta do CNPJ não respondeu agora. Preencha a razão social e o endereço: conferimos o CNPJ automaticamente antes da análise.", e "Razão social" e "Endereço" ficam editáveis e obrigatórios.

**Frente de atuação**

- **CA-11** · Dado "Sou instituição (ONG)" escolhido, quando a pessoa vê o formulário, então há o campo "Frente principal", com as opções "Alimentação", "Saúde" e "Assistência social" e nenhuma escolhida; enviar sem escolher mostra "Campo obrigatório." embaixo dele e nada é enviado, e um `POST /api/instituicoes` sem a frente responde 400.
- **CA-12** · Dado a frente "Saúde" escolhida, quando a pessoa vê o formulário, então aparecem os campos "Responsável técnico (frente de saúde)", com a legenda "Obrigatório na frente de saúde, para receber medicamentos.", e "Registro no conselho", com a legenda "Conferido pela equipe na aprovação."; enviar com um deles vazio mostra "Campo obrigatório." embaixo dele, e um `POST /api/instituicoes` de saúde sem eles responde 400.
- **CA-13** · Dado a frente "Alimentação" ou "Assistência social" escolhida, quando a pessoa vê o formulário, então os campos do responsável técnico não aparecem; e um `POST /api/instituicoes` dessas frentes que traga os campos do responsável técnico é aceito sem gravá-los.

**Envio**

- **CA-14** · Dado "Sou instituição (ONG)" escolhido e o CNPJ consultado, quando a pessoa vê o formulário, então o endereço tem a legenda "Usado só para calcular a distância e para a entrega; nunca aparece para doadores.".
- **CA-15** · Dado o formulário com CNPJ consultado, frente, responsável, e-mail de acesso, senha, termos aceitos e, na frente de saúde, o responsável técnico, quando a pessoa clica em "Enviar cadastro", então a api cria uma conta com perfil `instituicao`, situação `pendente` e e-mail não confirmado, com a frente e, na saúde, o nome e o registro do responsável técnico, e responde 201; e o web leva à tela 1.3 "Cadastro em análise", com o texto "Recebemos o cadastro da <razão social>. A equipe do Elos confere os dados e o CNPJ, e você recebe a resposta por e-mail." e o aviso "Confirme seu e-mail".
- **CA-16** · Dado um cadastro de instituição criado, quando a api termina de gravá-lo, então envia pela `EnvioDeEmail` um e-mail para o e-mail de acesso com um link de confirmação de uso único, válido por 24 horas.
- **CA-17** · Dado que a caixa "Li e aceito os termos de uso e a política de privacidade (LGPD)" não está marcada, quando a pessoa olha o formulário, então "Enviar cadastro" está desabilitado; um `POST /api/instituicoes` sem o aceite responde 400, e com o aceite a conta guarda a data, a hora e a versão dos termos.
- **CA-18** · Dado um envio com a senha abaixo de 10 caracteres, um e-mail em formato inválido ou o responsável vazio, quando a pessoa clica em "Enviar cadastro", então o campo com problema mostra "A senha precisa ter pelo menos 10 caracteres.", "Informe um e-mail válido." ou "Campo obrigatório." embaixo dele e nada é enviado; a api valida com o schema de `@elos/contratos` e responde 400.
- **CA-19** · Dado um e-mail de acesso que já pertence a outra conta, de qualquer perfil, quando a pessoa envia o cadastro, então a tela mostra "Não foi possível usar este e-mail. Se ele já tem conta, entre ou recupere a senha." e a api responde 409.
- **CA-20** · Dado um cadastro de instituição criado a partir de uma consulta com sócios no `qsa`, quando se consulta o banco e o log, então a senha está guardada só como hash argon2id, e nenhum nome de sócio nem telefone ou e-mail vindos da BrasilAPI aparece neles.
- **CA-21** · Dado que o envio do e-mail de confirmação falha, quando a api cria o cadastro da instituição, então o cadastro continua criado, a resposta continua 201 e o log registra a falha com a `acao`, o `traceId` e o id opaco da conta, sem o e-mail nem o CNPJ.

**Consulta pendente**

- **CA-22** · Dado um envio de instituição feito com a consulta indisponível, quando a api grava o cadastro, então ele fica `pendente` com a consulta marcada para nova tentativa em 30 minutos (e de novo a cada 30 minutos enquanto a BrasilAPI não responder), e o web mostra a tela 1.4 com o aviso "Consulta do CNPJ pendente" e o horário da nova tentativa em Fortaleza.
- **CA-23** · Dado um cadastro de instituição com a consulta pendente, quando a nova tentativa encontra o CNPJ ativo com natureza jurídica da tabela, então razão social e endereço passam a ser os da consulta e a consulta fica marcada como feita.
- **CA-24** · Dado um cadastro de instituição com a consulta pendente, quando a nova tentativa encontra o CNPJ ativo com natureza jurídica fora da tabela, então o cadastro passa a `recusado` com o motivo "CNPJ não é de associação, fundação ou organização religiosa" e a pessoa recebe um e-mail com esse motivo.
- **CA-25** · Dado um cadastro de instituição com a consulta pendente, quando a nova tentativa encontra o CNPJ inexistente ou com situação diferente de ativa, então o cadastro passa a `recusado` com o motivo "CNPJ <inexistente | situação> na Receita Federal" e a pessoa recebe um e-mail com esse motivo.

**Limites e bordas**

- **CA-26** · Dado 5 envios de cadastro do mesmo IP na última hora, somando os de doador e os de instituição, quando chega o sexto, então a api responde 429 e a tela mostra "Muitas tentativas. Tente de novo em alguns minutos.".
- **CA-27** · Dado uma tela de 360 px de largura, quando a pessoa abre o cadastro de instituição com a frente "Saúde", então os campos ficam em uma coluna e a página não tem rolagem horizontal.

## Fora de escopo

- Aprovar ou recusar o cadastro da instituição e conferir o responsável técnico: segunda spec da HU #47 (SPEC-003, "Fora de escopo").
- Mais de uma frente por instituição e envio de documentos (estatuto, ata): fora do escopo da HU #46.
- Conferir o registro no conselho em uma base externa (CRF, CRM): o admin confere na aprovação (ADR-021).
- Receber medicamentos: a categoria segue bloqueada até a spec de medicamentos (ADR-020).
- Confirmar o e-mail, reenviar o link e entrar na conta: já entregues na SPEC-002.

## Riscos e perguntas

- **Lista de naturezas jurídicas.** A tabela de "Contratos e integrações" é uma proposta, a partir da tabela de natureza jurídica da Receita Federal (grupo 3, entidades sem fins lucrativos), com os tipos que o ADR-021 cita: associação, fundação e organização religiosa, mais a Organização Social e a filial de entidade estrangeira. Ficam de fora do grupo 3, de propósito: serviço notarial, condomínio, entidade sindical, partido político, fundo privado e comissões. Quem aprovar a spec confirma a lista. Bloqueia o CA-3 e o CA-24.
- **Limite de cadastros por IP.** O CA-26 soma doador e instituição no mesmo limite de 5 por hora, para não dobrar a tentativa de abuso trocando o tipo. Ajustável sem mudar a spec. Não bloqueia nenhum `CA-N`.
- **Formato do registro no conselho.** Texto livre (por exemplo, "CRF-CE 12345"), conferido pelo admin. Se a equipe quiser validar o formato por conselho, isso vira um critério novo. Não bloqueia nenhum `CA-N`.
- **CNPJ único entre os dois perfis (CA-8 e CA-9).** Muda o comportamento do cadastro de doador (SPEC-001, CA-5): hoje ele só procura entre os doadores. Não bloqueia nenhum `CA-N`.

## Pendências de outros times

- **Termos de uso e política de privacidade:** o mesmo texto provisório da SPEC-001, em `/termos`, até o dono entregar o definitivo.

---

Conferência antes de aprovar (ou rode a skill `revisar-spec`):

- [x] O campo **HU** aponta para a issue da história, e todo critério de aceite da HU está coberto por um `CA-N` (ou em "Fora de escopo", com o motivo)
- [x] Todo critério vira um teste automático sem interpretação
- [x] Há pelo menos um caso de erro (recusa, sem permissão, dado inválido) e um de borda (lista vazia, limite, fuso, tela estreita)
- [x] Todo endpoint ou integração citado existe no contrato, ou está em "Pendências de outros times"
- [x] "Fora de escopo" tem pelo menos um item
- [x] Nenhuma pergunta aberta bloqueia o `CA-1`

## Implementação

Branch `130-cadastrar-instituicao-pelo-cnpj`. Arquivos de teste: contratos em `packages/contratos/src/instituicoes.test.ts`; api em `apps/api/src/modulos/instituicoes/instituicoes.service.spec.ts`, `apps/api/src/modulos/doadores/doadores.service.spec.ts` e `apps/api/test/instituicoes.e2e-spec.ts`; web em `apps/web/src/modulos/doadores/PaginaCadastro.instituicao.test.tsx` (a tela é a do módulo `doadores`); o limite de cadastros em `apps/api/src/compartilhado/limites/limite-de-cadastros.spec.ts`.

| Critério | Teste | Situação |
| -------- | ----- | -------- |
| CA-1 | web: abre com os dois tipos | ✅ |
| CA-2 | web: trocar o tipo apaga a consulta | ✅ |
| CA-3 | contratos; service da instituição e do doador; e2e (consulta e envio); web | ✅ |
| CA-4 | contratos; service do doador; e2e; web | ✅ |
| CA-5 | web | ✅ |
| CA-6 | service; e2e; web | ✅ |
| CA-7 | service; e2e; web | ✅ |
| CA-8 | service; e2e (doador e instituição); web | ✅ |
| CA-9 | service do doador; e2e (consulta e envio) | ✅ |
| CA-10 | web: aviso, campos editáveis e obrigatórios | ✅ |
| CA-11 | contratos; e2e; web (opções e "Campo obrigatório.") | ✅ |
| CA-12 | contratos; e2e; web (legendas e "Campo obrigatório.") | ✅ |
| CA-13 | contratos; service; e2e; web | ✅ |
| CA-14 | web: legenda do endereço | ✅ |
| CA-15 | contratos; service; e2e; web (corpo enviado e "Cadastro em análise") | ✅ |
| CA-16 | service: link de 24 horas | ✅ |
| CA-17 | contratos; e2e (sem o aceite e com a data e a versão); web | ✅ |
| CA-18 | contratos; e2e; web da SPEC-001 (CA-10), com as mesmas regras do formulário | ✅ |
| CA-19 | service; e2e; web | ✅ |
| CA-20 | service (argon2id); e2e (sem sócio, telefone nem e-mail da BrasilAPI) | ✅ |
| CA-21 | service: a falha do e-mail vai ao log só com a `acao` e o id da conta | ✅ |
| CA-22 | service (cadastro e nova tentativa); e2e; web | ✅ |
| CA-23 | service | ✅ |
| CA-24 | service (recusa, e-mail e razão social mantida) | ✅ |
| CA-25 | service (inexistente, suspensa e decisão do admin no meio) | ✅ |
| CA-26 | guard; e2e: 3 cadastros de doador e 2 de instituição, e o sexto responde 429; web | ✅ |
| CA-27 | verificação manual | 👁 |

- **CA-20, o log:** o cadastro registra só `cadastro.recebido`, com a `acao`, o id da conta e o perfil; nenhum dado da consulta vai para o log.
- **CA-21, o `traceId`:** entra sozinho em toda linha do log, pelo `nestjs-pino` (ADR-014). O teste confere que a linha leva só a `acao` e o id da conta.
- **CA-22, o agendamento:** o `ConsultasPendentesDasInstituicoes` roda a cada minuto com `@Interval` e consulta só os cadastros com a nova tentativa vencida, como o `ConsultasPendentes` da SPEC-001. O agendamento não é testado.
- **CA-26:** o `@Throttle` conta cada rota à parte. Por isso o `POST /doadores` e o `POST /instituicoes` usam o `LimiteDeCadastros` (`compartilhado/limites/`), que guarda os cadastros de cada IP numa chave só do `ThrottlerStorage`.
- **CA-27 (verificação manual):** o jsdom não mede layout. Os botões de tipo usam `grid-cols-1` até `sm`, e as frentes, `flex-wrap`. Falta conferir no DevTools, em 360 px e com a frente "Saúde", que os campos ficam em uma coluna e que não há rolagem horizontal. Até essa conferência, a spec fica "aprovada".
- **Um cadastro por CNPJ:** conferido pela api nas duas rotas. O índice único vale só dentro de cada tabela, então dois envios simultâneos do mesmo CNPJ, um de doador e outro de instituição, ainda podem gravar os dois (registrado em `docs/agentes/estado-atual.md`).
- **Frente no banco:** o enum do Prisma não aceita hífen, então `assistencia-social` é gravado como `assistencia_social`.
