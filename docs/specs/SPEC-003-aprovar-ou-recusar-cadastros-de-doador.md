# SPEC-003 · Aprovar ou recusar cadastros de doador

- **Situação:** implementada
- **Dono:** @rafasdoliveira
- **Autor:** @daniazevedo7
- **Aprovada por:** @daniazevedo7, 2026-12-08
- **Data:** 2026-12-08
- **HU:** #47
- **Issue:** #124
- **Tipo:** feat
- **Área:** api e web, módulo `cadastros` (novo), que lê as contas e os doadores do `schema.prisma` (SPEC-001); e-mail pela `EnvioDeEmail` de `compartilhado/`; painel do admin no web (SPEC-002)
- **Origem:** HU #47 e protótipo (#42), telas 4.1 e 4.4, e o ajuste D16 (tela 1.8)
- **ADRs relacionados:** ADR-008, ADR-012, ADR-014, ADR-015, ADR-021

## Problema

O cadastro do doador (SPEC-001) cria contas na situação `pendente`, e o login (SPEC-002) recusa essas contas com "Seu cadastro está em análise.". O ADR-021 exige que um admin confira e decida cada cadastro, mas não existe fila nem forma de aprovar ou recusar. Hoje, nenhum estabelecimento consegue passar da análise e usar a plataforma.

## Quem usa

- **Admin** (perfil `admin`, ADR-012), no computador: o protótipo não tem tela de admin no celular. Confere a fila algumas vezes por dia.
- **Responsável pelo estabelecimento** não usa estas telas: recebe a decisão por e-mail e vê o motivo da recusa ao tentar entrar (SPEC-002, CA-6).

## Contratos e integrações

Nenhum destes endpoints existe: eles nascem com esta spec, todos com `@Perfis('admin')`, e os schemas ficam em `packages/contratos/src/cadastros.ts`. O `{id}` é o id opaco da conta (ADR-008).

| Método | Caminho                             | Uso                                                       |
| ------ | ----------------------------------- | --------------------------------------------------------- |
| GET    | `/api/cadastros/pendentes`          | Fila de cadastros aguardando análise, os mais antigos primeiro |
| GET    | `/api/cadastros/{id}`               | Dados de um cadastro para a conferência                   |
| POST   | `/api/cadastros/{id}/aprovacao`     | Aprovar                                                   |
| POST   | `/api/cadastros/{id}/recusa`        | Recusar, com o corpo `{ "motivo": "..." }`                |

A decisão (quem, quando e o motivo) fica gravada na conta, em campos novos do `schema.prisma`, criados por migration.

## Critérios de aceite

**Fila (tela 4.1, "Aprovações de cadastro")**

- **CA-1** · Dado dois cadastros de doador pendentes, com o e-mail confirmado, enviados em horários diferentes, quando o admin abre `/admin`, então a tela "Aprovações de cadastro" lista os dois, o enviado primeiro no topo, cada um com a razão social, o CNPJ com máscara, a data e a hora do envio no horário de Fortaleza (`America/Fortaleza`, "dd/mm/aaaa HH:MM") e a situação da consulta: "CNPJ ativo" ou "Consulta do CNPJ pendente". A fila substitui o painel provisório do admin (SPEC-002) e mantém o botão "Sair".
- **CA-2** · Dado um cadastro pendente com o e-mail ainda não confirmado, quando o admin abre a fila, então esse cadastro não aparece; ele entra na fila quando a pessoa confirma o e-mail (SPEC-002, CA-16).
- **CA-3** · Dado cadastros nas situações `aprovada` e `recusada`, e contas de admin, quando o admin abre a fila, então nenhum deles aparece.
- **CA-4** · Dado nenhum cadastro aguardando análise, quando o admin abre a fila, então a tela mostra "Nenhum cadastro aguardando análise.".

**Conferência (tela 4.1, detalhe)**

- **CA-5** · Dado um cadastro na fila com a consulta feita, quando o admin clica nele, então a tela mostra a razão social, o CNPJ, o endereço, o CEP, o responsável, o e-mail de acesso, a situação cadastral na Receita Federal, o código da natureza jurídica e a data da consulta, além dos botões "Aprovar" e "Recusar".

**Aprovar**

- **CA-6** · Dado um cadastro pendente com a consulta feita, quando o admin clica em "Aprovar", então a api responde 204, a conta passa a `aprovada` com o id do admin e a data e a hora da decisão gravados, a tela volta à fila com o aviso "Cadastro aprovado." e o cadastro não aparece mais nela.
- **CA-7** · Dado um cadastro aprovado (CA-6), quando a api grava a decisão, então envia pela `EnvioDeEmail` um e-mail para o e-mail de acesso, com o assunto "Seu cadastro no Elos foi aprovado" e um texto que contém "Seu cadastro foi aprovado. Entre com o seu e-mail de acesso em <endereço do web>/entrar.".
- **CA-8** · Dado um cadastro aprovado (CA-6), quando a pessoa entra com o e-mail e a senha certos, então a api responde 200 e o web leva ao painel do doador (`/doador`).
- **CA-9** · Dado um cadastro com a consulta do CNPJ pendente, quando o admin o abre, então o botão "Aprovar" fica desabilitado, com o texto "Consulta do CNPJ pendente. Nova tentativa às <HH:MM>." no horário de Fortaleza; um `POST /api/cadastros/{id}/aprovacao` para esse cadastro responde 409 com a mensagem "A consulta do CNPJ ainda não foi feita. Aprove depois dela." e a conta continua `pendente`.

**Recusar (tela 4.4, diálogo "Recusar cadastro")**

- **CA-10** · Dado um cadastro pendente, com a consulta feita ou pendente, quando o admin clica em "Recusar", escreve o motivo no campo "Motivo da recusa" e clica em "Confirmar recusa", então a api responde 204, a conta passa a `recusada` com o motivo, o id do admin e a data e a hora da decisão gravados, a tela volta à fila com o aviso "Cadastro recusado." e o cadastro não aparece mais nela.
- **CA-11** · Dado o diálogo "Recusar cadastro" com o motivo vazio ou só com espaços, quando o admin clica em "Confirmar recusa", então o campo mostra "Informe o motivo da recusa." e nada é enviado; com mais de 500 caracteres, mostra "O motivo pode ter até 500 caracteres." e nada é enviado. A api valida com o mesmo schema de `@elos/contratos` e responde 400 nos dois casos.
- **CA-12** · Dado um cadastro recusado (CA-10), quando a api grava a decisão, então envia pela `EnvioDeEmail` um e-mail para o e-mail de acesso, com o assunto "Seu cadastro no Elos não foi aprovado" e um texto que contém "Seu cadastro não foi aprovado. Motivo: <motivo>".
- **CA-13** · Dado um cadastro recusado com o motivo "CNPJ não pertence a um estabelecimento comercial", quando a pessoa entra com o e-mail e a senha certos, então a api responde 403 e a tela mostra "Seu cadastro não foi aprovado. Motivo: CNPJ não pertence a um estabelecimento comercial" (SPEC-002, CA-6).

**Registro da decisão**

- **CA-14** · Dado uma aprovação ou uma recusa, quando a api grava a decisão, então o log registra pelo `RegistroDeAcoes` a ação `cadastro.aprovado` ou `cadastro.recusado`, com o id opaco e o perfil do admin e o `traceId`, sem a razão social, o CNPJ, o e-mail nem o texto do motivo.

**Erros, permissões e bordas**

- **CA-15** · Dado uma sessão de doador ou de instituição, quando ela chama qualquer endpoint de `/api/cadastros`, então a api responde 403; sem sessão, responde 401.
- **CA-16** · Dado um cadastro que outro admin já aprovou ou recusou, quando o admin clica em "Aprovar" ou em "Confirmar recusa", então a api responde 409 com a mensagem "Este cadastro já foi analisado.", a decisão anterior não muda, nenhum e-mail sai, e a tela mostra a mensagem e atualiza a fila.
- **CA-17** · Dado um id que não é de nenhum cadastro de doador (inexistente ou de uma conta de admin), quando o admin chama `GET /api/cadastros/{id}` ou uma das decisões, então a api responde 404 com a mensagem "Cadastro não encontrado.".
- **CA-18** · Dado que o envio do e-mail da decisão falha, quando o admin aprova ou recusa, então a decisão continua gravada, a resposta continua 204 e o log registra a falha com a `acao`, o `traceId` e o id opaco da conta, sem o e-mail.

## Fora de escopo

- **Cadastros de instituição e o responsável técnico das instituições de saúde** (critério da HU #47): o cadastro de instituição ainda não existe (HU #46, sem spec). Entram numa segunda spec da HU #47, escrita depois da spec da #46; a HU só fecha com ela.
- Desfazer uma aprovação ou suspender uma conta (fora do escopo da HU).
- Aprovação automática (fora do escopo da HU).
- Corrigir e reenviar um cadastro recusado: a tela 1.8 mostra só o motivo (ajuste D16 do protótipo e "Fora do escopo" da HU).
- Recusa automática quando a nova tentativa da consulta encontra o CNPJ inativo: já é da SPEC-001 (CA-16) e não passa pelo admin.
- Busca, filtros e paginação da fila, e aviso ao admin de cadastro novo.
- Gestão de contas do admin (tela "Contas", fora do menu no protótipo).

## Riscos e perguntas

- **Instituições na fila.** Decidido em 2026-12-08 com @daniazevedo7: esta spec cobre só os doadores, e as instituições entram numa segunda spec da HU #47 (ver "Fora de escopo"). Não bloqueia nenhum `CA-N`.
- **E-mail não confirmado.** Decidido em 2026-12-08 com @daniazevedo7: só cadastros com o e-mail confirmado entram na fila (CA-2), para o admin não aprovar um cadastro que nunca receberia o aviso. Responde a pergunta deixada pela SPEC-001.
- **Textos das telas.** Os textos foram escritos a partir da HU, do ADR-021 e da lista de telas do protótipo; falta conferir com as telas 4.1 e 4.4 do Figma antes da aprovação. Bloqueia só os textos dos CA-1, CA-4, CA-6, CA-9 a CA-11, não o comportamento.
- **Tamanho da fila.** Sem paginação, a fila mostra todos os pendentes. Basta para o volume esperado agora (ADR-021, "Rever quando"); se passar de algumas dezenas, a paginação vira outra spec. Não bloqueia nenhum `CA-N`.
- **Motivo com dados pessoais.** O motivo é texto livre e pode citar o nome de alguém; por isso ele vai só para o banco e para o e-mail da própria organização, nunca para o log (CA-14). Não bloqueia nenhum `CA-N`.

## Implementação

Branch `124-aprovar-ou-recusar-cadastros-de-doador`, issue #124. Testes da api em `apps/api/src/modulos/cadastros/cadastros.service.spec.ts` e `apps/api/test/cadastros.e2e-spec.ts`; do web em `apps/web/src/modulos/cadastros/cadastros.test.tsx`; do contrato em `packages/contratos/src/cadastros.test.ts`.

| Critério | Teste | Situação |
| -------- | ----- | -------- |
| CA-1 | `cadastros.service.spec.ts`, `cadastros.e2e-spec.ts`, `cadastros.test.tsx`, `compartilhado/horario.test.ts` (data e hora em Fortaleza) | ✅ |
| CA-2 | `cadastros.service.spec.ts`, `cadastros.e2e-spec.ts` | ✅ |
| CA-3 | `cadastros.service.spec.ts`, `cadastros.e2e-spec.ts` | ✅ |
| CA-4 | `cadastros.test.tsx` | ✅ |
| CA-5 | `cadastros.service.spec.ts`, `cadastros.test.tsx` | ✅ |
| CA-6 | `cadastros.service.spec.ts`, `cadastros.e2e-spec.ts`, `cadastros.test.tsx` | ✅ |
| CA-7 | `cadastros.service.spec.ts` | ✅ |
| CA-8 | `cadastros.e2e-spec.ts`; a ida ao `/doador` é o CA-1 da SPEC-002 (`PaginaEntrar.test.tsx`) | ✅ |
| CA-9 | `cadastros.service.spec.ts`, `cadastros.e2e-spec.ts`, `cadastros.test.tsx`, `cadastros.test.ts` | ✅ |
| CA-10 | `cadastros.service.spec.ts`, `cadastros.e2e-spec.ts`, `cadastros.test.tsx`, `cadastros.test.ts` | ✅ |
| CA-11 | `cadastros.test.ts`, `cadastros.e2e-spec.ts`, `cadastros.test.tsx` | ✅ |
| CA-12 | `cadastros.service.spec.ts` | ✅ |
| CA-13 | `cadastros.e2e-spec.ts`; a mensagem na tela é o CA-6 da SPEC-002 (`PaginaEntrar.test.tsx`) | ✅ |
| CA-14 | `cadastros.service.spec.ts` | ✅ |
| CA-15 | `cadastros.e2e-spec.ts` (as quatro rotas, doador e instituição, e sem sessão) | ✅ |
| CA-16 | `cadastros.service.spec.ts`, `cadastros.e2e-spec.ts`, `cadastros.test.tsx` | ✅ |
| CA-17 | `cadastros.service.spec.ts`, `cadastros.e2e-spec.ts`, `cadastros.test.tsx` | ✅ |
| CA-18 | `cadastros.service.spec.ts` | ✅ |

### Diferenças em relação ao texto da spec

- **E-mail não confirmado fora também pelo id.** O cadastro que não entra na fila (CA-2) também responde 404 "Cadastro não encontrado." quando alguém usa o id direto na conferência ou na decisão, pelo mesmo motivo do CA-2.
- **Nova tentativa da consulta (SPEC-001, CA-14 a CA-16).** A nova tentativa automática deixa de fora os cadastros que o admin já decidiu e só recusa a conta que ainda está pendente. Sem isso, uma recusa do admin com a consulta pendente (CA-10) podia ter o motivo trocado pelo automático, e uma aprovação feita durante a consulta podia virar recusa.
- **Aviso da decisão.** "Cadastro aprovado.", "Cadastro recusado." e "Este cadastro já foi analisado." aparecem na fila e saem do histórico do navegador, para não voltar ao recarregar a página.
- **Textos das telas.** Seguem a spec; a conferência com as telas 4.1 e 4.4 do Figma continua pendente, como diz "Riscos e perguntas".

---

Conferência antes de aprovar (ou rode a skill `revisar-spec`):

- [x] O campo **HU** aponta para a issue da história, e todo critério de aceite da HU está coberto por um `CA-N` (ou em "Fora de escopo", com o motivo)
- [x] Todo critério vira um teste automático sem interpretação
- [x] Há pelo menos um caso de erro (recusa, sem permissão, dado inválido) e um de borda (lista vazia, limite, fuso, tela estreita)
- [x] Todo endpoint ou integração citado existe no contrato, ou está em "Pendências de outros times"
- [x] "Fora de escopo" tem pelo menos um item
- [x] Nenhuma pergunta aberta bloqueia o `CA-1`
