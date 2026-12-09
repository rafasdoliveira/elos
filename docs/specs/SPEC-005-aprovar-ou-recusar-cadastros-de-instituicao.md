# SPEC-005 · Aprovar ou recusar cadastros de instituição

- **Situação:** implementada
- **Dono:** @rafasdoliveira
- **Autor:** @daniazevedo7
- **Aprovada por:** @daniazevedo7, 2026-12-08
- **Data:** 2026-12-08
- **HU:** #47
- **Issue:** #134
- **Tipo:** feat
- **Área:** api e web, módulo `cadastros` (SPEC-003), que passa a ler também as instituições do módulo `instituicoes` (SPEC-004)
- **Origem:** HU #47, segunda spec, como combinado na SPEC-003 ("Fora de escopo"); protótipo (#42), telas 4.1, 4.4 e 4.5 e o ajuste D5
- **ADRs relacionados:** ADR-008, ADR-012, ADR-014, ADR-015, ADR-020, ADR-021

## Problema

A SPEC-004 cria contas de instituição na situação `pendente`, e o login (SPEC-002) recusa essas contas com "Seu cadastro está em análise.". A fila do admin (SPEC-003) só traz doadores: nenhuma instituição consegue passar da análise e receber doações. O ADR-021 pede que o admin confira o cadastro, e o ADR-020 pede que ele confira o responsável técnico das instituições de saúde na mesma aprovação.

## Quem usa

- **Admin** (perfil `admin`, ADR-012), no computador, na mesma fila e na mesma conferência da SPEC-003.
- **Responsável pela instituição** não usa estas telas: recebe a decisão por e-mail e vê o motivo da recusa ao tentar entrar (SPEC-002, CA-6).
- **Doadores** não veem nada desta spec (ADR-008).

## Contratos e integrações

Os endpoints são os da SPEC-003, que passam a aceitar também os cadastros de instituição. Os schemas da fila e do detalhe em `packages/contratos/src/cadastros.ts` ganham o tipo do cadastro e os dados da instituição.

| Método | Caminho                         | Uso                                                       |
| ------ | ------------------------------- | --------------------------------------------------------- |
| GET    | `/api/cadastros/pendentes`      | Fila com doadores e instituições, os mais antigos primeiro |
| GET    | `/api/cadastros/{id}`           | Dados do cadastro, com a frente e o responsável técnico   |
| POST   | `/api/cadastros/{id}/aprovacao` | Aprovar                                                   |
| POST   | `/api/cadastros/{id}/recusa`    | Recusar, com o corpo `{ "motivo": "..." }`                |

A instituição, a frente, o responsável técnico e a natureza jurídica são gravados pela SPEC-004 (#130). As naturezas jurídicas aceitas e os nomes delas estão na tabela de "Contratos e integrações" da SPEC-004.

## Critérios de aceite

As regras da SPEC-003 continuam valendo para os doadores. Os critérios abaixo dizem o que muda com as instituições.

**Fila (tela 4.1)**

- **CA-1** · Dado um cadastro de doador e um de instituição, pendentes e com o e-mail confirmado, o de instituição enviado primeiro, quando o admin abre `/admin`, então a fila mostra os dois, o de instituição no topo, cada um com o tipo, "Doador" ou "Instituição", além dos dados da SPEC-003 (CA-1).
- **CA-2** · Dado um cadastro de instituição na fila, quando o admin olha a fila, então a linha dele mostra a frente: "Alimentação", "Saúde" ou "Assistência social".
- **CA-3** · Dado um cadastro de instituição pendente com o e-mail ainda não confirmado, quando o admin abre a fila, então ele não aparece, e `GET /api/cadastros/{id}` com o id dele responde 404 com "Cadastro não encontrado.".

**Conferência (telas 4.1 e 4.5)**

- **CA-4** · Dado um cadastro de instituição de alimentação ou de assistência social, com a consulta feita, quando o admin o abre, então a tela mostra, além dos dados da SPEC-003 (CA-5), o tipo "Instituição", a frente e a natureza jurídica com o código e o nome ("3999 · Associação Privada"), e não mostra "Responsável técnico" nem "Registro no conselho".
- **CA-5** · Dado um cadastro de instituição da frente de saúde, quando o admin o abre, então a tela mostra "Responsável técnico" e "Registro no conselho" com os valores informados no cadastro, e o texto "Confira o registro no conselho antes de aprovar: a instituição só recebe medicamentos com o responsável técnico conferido.".

**Decisão**

- **CA-6** · Dado um cadastro de instituição pendente com a consulta feita, quando o admin clica em "Aprovar", então a api responde 204, a conta passa a `aprovada` com o id do admin e a data e a hora da decisão, e sai o e-mail da SPEC-003 (CA-7).
- **CA-7** · Dado um cadastro de instituição aprovado (CA-6), quando a pessoa entra com o e-mail e a senha certos, então a api responde 200 e o web leva ao painel da instituição (`/instituicao`).
- **CA-8** · Dado um cadastro de instituição com a consulta do CNPJ pendente, quando o admin o abre, então "Aprovar" fica desabilitado com "Consulta do CNPJ pendente. Nova tentativa às <HH:MM>.", e um `POST /api/cadastros/{id}/aprovacao` responde 409 com "A consulta do CNPJ ainda não foi feita. Aprove depois dela.".
- **CA-9** · Dado um cadastro de instituição pendente, quando o admin o recusa com um motivo, então a api responde 204, a conta passa a `recusada` com o motivo, o id do admin e a data e a hora, e sai o e-mail da SPEC-003 (CA-12).
- **CA-10** · Dado um cadastro de instituição recusado (CA-9), quando a pessoa entra com o e-mail e a senha certos, então a api responde 403 e a tela mostra "Seu cadastro não foi aprovado. Motivo: <motivo>".
- **CA-11** · Dado uma aprovação ou recusa de instituição, quando a api grava a decisão, então o log registra `cadastro.aprovado` ou `cadastro.recusado` com o id opaco e o perfil do admin, sem a razão social, o CNPJ, o e-mail, o motivo, o nome do responsável técnico nem o registro no conselho.

**Erros e bordas**

- **CA-12** · Dado um cadastro de instituição que outro admin já decidiu, quando o admin clica em "Aprovar" ou em "Confirmar recusa", então a api responde 409 com "Este cadastro já foi analisado.", a decisão anterior não muda e nenhum e-mail sai.
- **CA-13** · Dado um cadastro de instituição recusado pelo admin com a consulta do CNPJ ainda pendente, quando chega a hora da nova tentativa da SPEC-004 (CA-22 a CA-25), então a consulta não é refeita e o motivo, o admin e a data da decisão continuam os gravados pelo admin.

## Fora de escopo

- Desfazer uma aprovação ou suspender uma conta, aprovação automática e corrigir e reenviar o cadastro recusado (fora do escopo da HU #47, como na SPEC-003).
- Conferir o registro no conselho numa base externa (CRF, CRM): o admin confere por conta própria (ADR-021, e SPEC-004, "Fora de escopo").
- Liberar o recebimento de medicamentos: a categoria segue bloqueada até a spec de medicamentos (ADR-020).
- Filtro da fila por tipo ou por frente, busca e paginação, como na SPEC-003.

## Riscos e perguntas

- **Ordem com a SPEC-004.** A implementação começa depois que a #130 (cadastro de instituição) entrar na `develop`: sem ela, não há instituição no banco. A spec pode ser aprovada antes. Não bloqueia nenhum `CA-N`.
- **Conferência do responsável técnico.** Esta spec mostra o responsável técnico e um texto pedindo a conferência (CA-5), sem uma caixa "Conferi o registro" que habilite o "Aprovar". Se a equipe quiser essa caixa, ela vira um critério novo. Não bloqueia nenhum `CA-N`.
- **Textos das telas.** Falta conferir com as telas 4.1 e 4.5 do Figma. Bloqueia só os textos dos CA-1, CA-2, CA-4 e CA-5, não o comportamento.

---

Conferência antes de aprovar (ou rode a skill `revisar-spec`):

- [x] O campo **HU** aponta para a issue da história, e todo critério de aceite da HU está coberto por um `CA-N` (ou em "Fora de escopo", com o motivo)
- [x] Todo critério vira um teste automático sem interpretação
- [x] Há pelo menos um caso de erro (recusa, sem permissão, dado inválido) e um de borda (lista vazia, limite, fuso, tela estreita)
- [x] Todo endpoint ou integração citado existe no contrato, ou está em "Pendências de outros times"
- [x] "Fora de escopo" tem pelo menos um item
- [x] Nenhuma pergunta aberta bloqueia o `CA-1`

## Implementação

Branch `134-aprovar-ou-recusar-cadastros-de-instituicao`. Arquivos de teste: api em `apps/api/src/modulos/cadastros/cadastros.instituicoes.spec.ts` (service) e `apps/api/test/cadastros-de-instituicao.e2e-spec.ts` (rotas); web em `apps/web/src/modulos/cadastros/cadastros.instituicoes.test.tsx`.

| Critério | Teste | Situação |
| -------- | ----- | -------- |
| CA-1 | service; e2e (ordem e tipo); web | ✅ |
| CA-2 | service (formato da frente); e2e; web | ✅ |
| CA-3 | service; e2e (fora da fila e 404 pelo id) | ✅ |
| CA-4 | service; web (tipo, frente, natureza com o nome e sem o responsável técnico) | ✅ |
| CA-5 | service; e2e; web (responsável técnico, registro e aviso) | ✅ |
| CA-6 | service; e2e | ✅ |
| CA-7 | e2e (entrar responde 200 com o perfil `instituicao`); o destino `/instituicao` é o teste da SPEC-002 em `PaginaEntrar.test.tsx` | ✅ |
| CA-8 | service; e2e; web | ✅ |
| CA-9 | service; e2e; web | ✅ |
| CA-10 | e2e (403 com o motivo); a mensagem na tela é o teste da SPEC-002 em `PaginaEntrar.test.tsx` | ✅ |
| CA-11 | service | ✅ |
| CA-12 | service; e2e | ✅ |
| CA-13 | e2e: a nova tentativa não consulta o CNPJ recusado e mantém a decisão do admin | ✅ |

- **Textos das telas:** seguem a spec. A conferência com as telas 4.1 e 4.5 do Figma, citada em "Riscos e perguntas", continua por fazer.
- **Natureza jurídica:** a tela mostra o código e o nome pela tabela de `@elos/contratos` (SPEC-004). Um código fora da tabela aparece sozinho.
