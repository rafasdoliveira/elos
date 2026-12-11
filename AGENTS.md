# AGENTS.md — Elos

## Visão geral

O Elos é uma plataforma de doações que conecta estabelecimentos comerciais doadores (restaurantes, padarias, supermercados, farmácias e outros) a ONGs e instituições que fazem trabalho social, em três frentes: **alimentação**, **saúde** e **assistência social**. As instituições cadastram suas necessidades prioritárias; os doadores informam o que têm para doar, com quantidade e condições; e a plataforma conecta as ofertas às necessidades, buscando uma distribuição justa e eficiente. O **anonimato entre doadores e instituições** é um pilar do produto (ADR-008): ele evita favorecimentos e que as doações se concentrem nas organizações mais visíveis.

O contrato da api é a referência: o agente não inventa campos nem endpoints, confere em `packages/contratos` e nas specs. O que está pendente ou em transição fica em `docs/agentes/estado-atual.md`.

Vocabulário do domínio, usado igual nas HUs, nas specs, no código e na interface:

| Termo        | Significado                                                                                     |
| ------------ | ----------------------------------------------------------------------------------------------- |
| Doador       | Estabelecimento comercial que oferece produtos para doação; perfil `empresa` (ADR-012)          |
| Instituição  | ONG ou instituição de trabalho social que recebe doações                                        |
| Necessidade  | Recurso que uma instituição precisa, com categoria, quantidade, prioridade e, se a instituição quiser, uma data-limite que a encerra; a data-limite não entra na pontuação (ADR-019) |
| Oferta       | Produto que um doador tem para doar, com categoria, quantidade e condições (validade, estado)   |
| Conexão      | Ligação feita pela plataforma entre uma oferta e uma necessidade, por pontuação (ADR-019); vale depois do aceite da instituição |
| Proposta     | Conexão oferecida a uma instituição, que aceita ou recusa no prazo                              |
| Entrega      | Transporte da oferta conectada, do doador à instituição, por plataforma de entrega (simulada), paga pela instituição (ADR-018) |
| Retirada     | Alternativa à entrega: a instituição busca no doador, combinando por mensagens anônimas, e confirma com o código de retirada (ADR-018) |
| Frente       | Alimentação, saúde ou assistência social                                                        |
| Categoria    | Tipo de recurso: alimentos, medicamentos, produtos de higiene, materiais de limpeza e outros    |

## Stack

Decisão e alternativas no ADR-009.

- **Linguagem:** TypeScript 6 (`~6.0.3`) em modo `strict`, ESM em todos os pacotes. O TypeScript 7 fica de fora até o Nest CLI suportá-lo
- **Runtime e pacotes:** Node.js 24 (`.nvmrc`; mínimo 22), pnpm 11 com workspaces (`packageManager` no `package.json` da raiz). Nunca `npm` nem `yarn`
- **Web (`apps/web`):** React 19, Vite 8, Tailwind CSS 4 (plugin `@tailwindcss/vite`, sem `tailwind.config`), shadcn/ui (estilo new-york, Radix, ícones `lucide-react`)
- **Rotas, dados e formulários no web:** React Router 7 no modo data, Axios, TanStack Query 5 e react-hook-form com `@hookform/resolvers/zod` (ADR-013). O React Router 8 fica de fora: o ADR-013 fixa a versão 7
- **API (`apps/api`):** NestJS 12 sobre Express, `@nestjs/config` para variáveis de ambiente
- **Banco:** PostgreSQL 17 com Prisma 7 (gerador `prisma-client`, adaptador `@prisma/adapter-pg`); o cliente é gerado em `apps/api/src/generated/prisma`, fora do git
- **Contratos:** zod 4 em `packages/contratos`, usados pela api (tipos das respostas) e pelo web (validação das respostas)
- **Testes:** Vitest 5 nos três pacotes; Testing Library e jsdom no web; supertest nos e2e da api
- **Qualidade:** cobertura com `@vitest/coverage-v8` (mínimo de 80% de linhas e branches, no `vitest.config.ts` de cada pacote; no simulador, pelos e2e) e SonarQube Cloud (`sonar-project.properties`, job "Qualidade" do `ci.yml`, quality gate obrigatório) (ADR-016)
- **Logs:** pino (`nestjs-pino`) em JSON, com trace id por requisição, em `apps/api/src/compartilhado/logs/` (ADR-014)
- **Lint e formatação:** oxlint (com `--type-aware` na api) e Prettier (sem ponto e vírgula, aspas simples, 100 colunas)
- **Autenticação:** e-mail e senha, JWT em cookie httpOnly, perfis `admin`, `instituicao` e `empresa` (doador); `@nestjs/jwt`, `argon2`, `cookie-parser`, `@nestjs/throttler`, com guards globais em `apps/api/src/compartilhado/sessao/` (ADR-012, SPEC-002)
- **Segurança:** Trivy no CI (`trivy fs` nas dependências e segredos, `trivy config` nos Dockerfiles e no Terraform), nas imagens antes do push e numa análise semanal das imagens em uso (`seguranca.yml`), que abre issue com a label `seguranca`; exceções em `.trivyignore` com motivo e data de revisão, conferidas por `node scripts/trivy.mjs validar` (ADR-023)
- **Coleta de logs:** Alloy, Loki e Grafana, no perfil `observabilidade` e no servidor, com painéis e alertas como código em `infra/observabilidade/` (ADR-014)
- **Métricas:** SDK do OpenTelemetry na api (`src/instrumentacao.ts`, carregado antes do Nest; HTTP, Express, NestJS, `pg` e runtime do Node), por OTLP/HTTP ao Alloy a cada 30 s, só com `OTEL_EXPORTER_OTLP_ENDPOINT`; métricas de negócio `elos_*` por `contar()` de `src/compartilhado/metricas/`, só com as labels do ADR-024 (ADR-024)
- **E-mail:** SDK do Resend, atrás da interface `EnvioDeEmail` de `apps/api/src/compartilhado/email/`; sem `RESEND_CHAVE`, o e-mail só vai para o log (ADR-015)

Decididas e ainda não instaladas (entram com as issues de implementação; ver `docs/agentes/estado-atual.md`):

- **Implantação:** sem Kubernetes (ADR-032). Na máquina local, o sistema inteiro pelo Docker Compose (perfis `completo` e `observabilidade`); no servidor, o deploy do ADR-010: Terraform com o provider Docker (`infra/terraform/`), nginx na borda atrás do Cloudflare Tunnel (ADR-034) e runner self-hosted, com o servidor preparado pelo Ansible (`infra/ansible/`, como rodar em `docs/agentes/infra.md`)

## Estrutura

Monorepo pnpm dividido em apps e pacotes, e cada app dividido em **módulos de domínio** (ADR-009):

```
apps/
  api/                    NestJS
    prisma/               schema.prisma e migrations
    src/modulos/<modulo>/ um módulo Nest por assunto: <modulo>.module.ts, .controller.ts, .service.ts e testes
    src/compartilhado/    infraestrutura usada por vários módulos (PrismaService; logs com trace id, filtro de exceções e RegistroDeAcoes)
    test/                 testes e2e (*.e2e-spec.ts), com o banco real
  entregas/               NestJS: microsserviço de entregas com provedor simulado e banco próprio (ADR-018)
  simulador-entregas/     NestJS e React: plataforma de entrega simulada, tratada como sistema externo, com banco próprio (ADR-022); webhooks assinados e painel do operador em `painel/` (React, servido pelo próprio simulador em `/painel`)
  web/                    React + Vite
    src/rotas.tsx         junta as rotas dos módulos, com as páginas de "não encontrado" e de erro
    src/modulos/<modulo>/ telas e componentes de um assunto, com rotas.tsx, api.ts (chamadas à api) e consultas.ts (hooks do TanStack Query)
    src/compartilhado/    código usado por vários módulos (cliente HTTP, QueryClient, layout e páginas de erro)
    src/testes/           configuração e helpers dos testes (renderizar, api-falsa)
    src/components/ui/    componentes do shadcn/ui, gerados pelo CLI
    src/lib/utils.ts      utilitário cn do shadcn/ui
packages/
  contratos/              schemas zod e tipos das requisições e respostas da api
```

- Os módulos seguem o vocabulário do domínio: `doadores`, `instituicoes`, `necessidades`, `ofertas`, `conexoes`, criados quando a primeira spec deles for implementada. O mesmo módulo tem o mesmo nome na api e no web
- Um módulo não importa o interior de outro: na api, usa o que o outro exporta no `@Module({ exports })`; no web, só o que o outro expõe no `index.ts` dele. Código usado por dois módulos vai para `compartilhado/`
- Só a api acessa o banco, e só por `PrismaService`; o web fala com a api por HTTP, nunca importa código de `apps/api`
- Toda forma de dado que cruza a rede (corpo de requisição, resposta) é um schema em `packages/contratos`; a api e o web importam de `@elos/contratos`, nunca redeclaram o tipo
- `packages/contratos` não depende de nenhum app
- `apps/entregas` e `apps/api` não importam código um do outro nem leem o banco um do outro: falam por HTTP na rede interna, com os contratos de `packages/contratos/src/entregas.ts` e token de serviço (ADR-018)
- `apps/simulador-entregas` é tratado como sistema externo: não importa código de outro app nem é importado, e fala com o `apps/entregas` só pela API do provedor e pelo webhook assinado, com os contratos de `packages/contratos/src/simulador-entregas.ts` (ADR-022)

O inventário do que existe hoje, arquivo por arquivo, está em `docs/agentes/mapa-do-codigo.md`: consulte-o para achar onde cada coisa mora e atualize-o no mesmo PR que criar, mover ou remover arquivos.

## Comandos

Todos rodam na raiz. Os testes rodam uma vez, sem modo watch.

| Para                       | Comando                                                                 |
| -------------------------- | ----------------------------------------------------------------------- |
| Instalar dependências      | `pnpm install`                                                          |
| Subir o PostgreSQL         | `pnpm banco` (Docker; credenciais no `.env.example`)                    |
| Sistema inteiro pelas imagens | `pnpm completo` (web, api, entregas, simulador e banco em `http://localhost:8080`, e o painel do simulador em `http://localhost:8081`; ADR-032) |
| Rodar localmente           | `pnpm dev` (web em `http://localhost:5173`, api em `http://localhost:3000`) |
| Simulador de entregas      | `pnpm simulador` (porta 3002; fora do `pnpm dev`, ver `docs/agentes/estado-atual.md`) |
| Painel do simulador        | `pnpm --filter @elos/painel-simulador dev` (porta 5174, com o `pnpm simulador` no ar) |
| Serviço de entregas        | `pnpm entregas` (porta 3001; fora do `pnpm dev`, com o simulador no ar) |
| Testes (execução única)    | `pnpm test`                                                             |
| Testes e2e da api          | `pnpm test:e2e` (precisa do `pnpm banco`; inclui o simulador e o serviço de entregas) |
| Um arquivo de teste        | `pnpm --filter @elos/<web\|api\|contratos> exec vitest run <arquivo>` |
| Lint                       | `pnpm lint`                                                             |
| Checagem de tipos          | `pnpm typecheck`                                                        |
| Formatação                 | `pnpm format` (corrige) e `pnpm format:check` (confere)                 |
| Build                      | `pnpm build`                                                            |
| Gerar o cliente do Prisma  | `pnpm --filter @elos/api prisma:gerar` (os scripts da api já geram) |
| Nova migration             | `pnpm --filter @elos/api prisma:migrar --name <nome>`            |
| Componente do shadcn/ui    | `pnpm --filter @elos/web exec shadcn add <componente>`           |
| Capturar as telas do web   | `pnpm telas` (Playwright, api simulada; ADR-035)                 |
| Testes dos scripts do repo | `node --test "scripts/*.test.mjs"`                                      |
| Configurar o clone         | `node scripts/configurar.mjs`                                           |

Primeira vez num clone: `node scripts/configurar.mjs`, `pnpm install`, copiar o `.env.example` para `.env` na raiz e `pnpm banco`. O agente nunca lê nem cria o `.env`: se ele faltar, avise a pessoa.

`node scripts/configurar.mjs` roda uma vez por clone: liga os hooks de `.githooks/` e cria o link `.claude/skills` (ver "Agentes de IA"). Os scripts de `scripts/` são Node puro (22+), sem dependências, para funcionar em qualquer stack.

## Convenções de código

Do projeto:

- **Idioma:** nomes, mensagens, comentários e textos da interface em português, sem acento nos identificadores (`instituicoes`, `buscarSaude`). Os termos do framework ficam como são (`Module`, `Controller`, `Service`, `useEffect`)
- **Caixa:** `camelCase` para variáveis, funções e schemas zod (`respostaDaSaude`); `PascalCase` para classes, tipos e componentes React. Arquivos da api em `<modulo>.<papel>.ts` (`saude.service.ts`); componentes do web em `PascalCase.tsx` (`SituacaoDaApi.tsx`); demais arquivos em minúsculas (`api.ts`)
- **ESM:** na api e nos contratos, import relativo termina em `.js` (`./saude.service.js`); no web, use o atalho `@/` para `src/`
- **Validação:** toda entrada da api é validada com o schema zod de `@elos/contratos` (`StandardSchemaValidationPipe` do Nest); o web valida toda resposta da api com o mesmo schema (`src/compartilhado/api.ts`) e todo formulário com ele (react-hook-form com `zodResolver`, ADR-013)
- **Erros:** a api responde com as exceções HTTP do Nest (`NotFoundException`...), sem detalhe técnico; a mensagem só chega à tela quando a exceção passa por `paraQuemUsa(...)` (`compartilhado/logs/`), e as demais saem com a mensagem do status; o web mostra uma mensagem para quem usa e nunca o erro cru
- **Componentes:** só o `api.ts` de cada módulo do web chama a api, pela instância de `src/compartilhado/api.ts` (sempre `/api`, nunca endereço absoluto); componente usa os hooks do TanStack Query de `consultas.ts` do módulo, nunca o `api.ts` direto (ADR-013). Interface com os componentes de `@/components/ui` (adicione com o CLI do shadcn antes de criar um próprio) e classes do Tailwind; sem CSS por componente
- **Banco:** só `PrismaService` fala com o banco; o schema muda só por migration (`prisma:migrar`), nunca por `db push`
- **Autorização:** toda rota da api declara o perfil exigido (`@Perfis('admin')`) ou que é pública (`@Publica()`), de `compartilhado/sessao/`; sem nenhum dos dois, o guard global exige sessão de qualquer perfil; sessão só por cookie httpOnly, nunca token em `localStorage`, corpo de resposta ou URL (ADR-012)
- **Logs:** pelo logger do Nest (pino), nunca `console.log`; toda ação de negócio registra um evento pelo `RegistroDeAcoes` (`compartilhado/logs/`), com `acao`, id opaco da conta e perfil, e o `traceId` entra sozinho (ADR-014). Erro da api sai no formato `respostaDeErro` dos contratos, pelo filtro global; o web mostra o `traceId` como "Código para o suporte"
- **E-mail:** módulo envia pela interface `EnvioDeEmail` de `compartilhado/email/`, nunca pelo SDK do Resend direto (ADR-015)
- **Configuração:** variável de ambiente nova entra no `.env.example` no mesmo PR; na api, lida pelo `ConfigService`; no web, só as `VITE_*`, que vão para o navegador (nada secreto nelas)

Valem para qualquer stack:

- Leia o código vizinho antes de escrever: siga o padrão que já existe em vez de criar outro
- Antes de escrever um utilitário, procure se o projeto ou uma dependência já o tem
- Mudanças pequenas e focadas no escopo da issue; o que estiver fora vira outra issue
- Não adicione dependência sem justificar; não troque de gerenciador de pacotes

### Comentários no código

- Comente só o **porquê** que o código não consegue mostrar: comportamento surpreendente de biblioteca, motivo de segurança, decisão que parece erro, número mágico
- Nunca comente **o quê** o código faz: se precisa de explicação, melhore nomes ou extraia uma função
- `PENDENTE:` só no ponto exato onde a troca vai acontecer, numa linha; o acompanhamento fica em `docs/agentes/estado-atual.md` e nas issues
- Desativação de lint ou de checagem de tipos sempre com o motivo na mesma linha

## Testes

- **Onde:** ao lado do código, `*.spec.ts` na api, `*.test.ts(x)` no web e nos contratos; e2e da api em `apps/api/test/*.e2e-spec.ts`
- **Api:** service testado direto, com o `PrismaService` falso (objeto com `vi.fn()` só nos métodos usados); rota testada no e2e, com o banco real do `pnpm banco` (ou o do CI)
- **Web:** componente testado com Testing Library pelo que a pessoa vê (`findByText`, `getByRole`), renderizado com o router e o `QueryClient` pelo `renderizar` (ou `renderizarRotas`) de `src/testes/renderizar.tsx`, e com a api falsa de `src/testes/api-falsa.ts` (`responder`, que troca o adaptador do Axios, ou `rotear`, que responde por método e rota); nada de testar estado interno. O molde de formulário está em `src/testes/formulario.test.tsx`
- **Contratos:** schema testado com `safeParse` nos casos válidos e inválidos
- **Mock:** só a fronteira (banco, rede, relógio): na api, o `fetch` e o `PrismaService`; no web, o adaptador do Axios (`src/testes/api-falsa.ts`); nunca funções do próprio módulo
- Vitest com `globals`: `describe`, `it`, `expect` e `vi` sem import na api e no web
- **Cobertura (ADR-016):** o `pnpm test` (no simulador, o `pnpm test:e2e`) mede a cobertura e falha abaixo de 80% de linhas e branches no que é principal: contratos, services, guards, pipes e funções de `compartilhado/` na api; `api.ts`, `consultas.ts`, hooks e funções no web. Componentes de interface ficam fora da meta e ganham teste quando tiverem regra. Comece os testes pelo principal; interface por último
- **Qualidade:** o quality gate do SonarQube Cloud (código novo) precisa passar no PR

- Comportamento novo ganha teste novo; bug corrigido ganha um teste que o reproduz, escrito antes da correção e visto falhando
- Teste na camada mais baixa que prova o comportamento: regra de cálculo na função, chamada externa no cliente/service, o que a pessoa vê na tela
- Teste o comportamento observável, não detalhes internos
- Nunca apague, pule ou afrouxe um teste existente para fazê-lo passar
- Só dados fictícios em testes, fixtures e exemplos

### Padrão AAA (Arrange, Act, Assert)

- Cada seção marcada com um comentário (`Arrange`, `Act`, `Assert`) e separada por linha em branco
- Um único Act por teste; se precisar de duas ações, escreva dois testes
- Nada de asserção no Arrange nem ação nova no Assert; sem preparação específica, omita o `Arrange`
- Teste que prova um critério de spec começa com o código do critério: `CA-2 · recusa período acima de 31 dias`

## Dados sensíveis e segurança

O sistema trata dados cadastrais de doadores e instituições (razão social, CNPJ, endereço, contatos) e dados pessoais dos responsáveis por eles (LGPD). Regras do produto (ADR-008):

- **Anonimato:** a identidade do doador nunca chega à instituição, nem a da instituição ao doador: nome, CNPJ, endereço, contato, logo ou qualquer dado que permita identificá-los ficam fora das respostas da API, telas, notificações, e-mails, exportações, logs e URLs vistos pela outra parte. Exceção só por ADR que diga em que momento e qual o mínimo revelado
- Identificador mostrado à outra parte é opaco: não sequencial e não derivado de CNPJ, nome ou endereço
- A conexão não usa visibilidade, popularidade, porte da instituição nem relação anterior entre doador e instituição como critério; o critério de distribuição é definido em spec
- Dados de pessoas atendidas pelas instituições (beneficiários) não são coletados sem spec e ADR próprios
- **Entrega e retirada (exceções do ADR-008, no ADR-018):** na entrega, só o serviço de entregas recebe endereços e contatos das duas partes, depois do aceite; doador e instituição veem só o código e a situação. Na retirada, a instituição vê só o endereço de retirada do doador, até a retirada terminar; o doador nunca vê dado da instituição. Mensagens entre as partes mostram só "Doador" e "Instituição" e bloqueiam telefone, e-mail, CNPJ e links
- **Provedor de entrega:** só o simulado, em todos os ambientes; provedor real exige novo ADR
- **Conexão (ADR-019):** só por pontuação (prioridade, urgência, proximidade, equidade); o doador não escolhe nem vê a instituição; cada decisão grava os componentes da pontuação
- **Medicamentos (ADR-020):** só isentos de prescrição, lacrados, sem refrigeração, com lote e validade, e só para instituições da frente de saúde com responsável técnico. A categoria continua bloqueada no código até a spec que cite a norma sanitária, revista por farmacêutico, ser aprovada
- **Cadastro (ADR-021):** doador e instituição só usam a plataforma com CNPJ ativo na BrasilAPI e aprovação de um admin

- Nunca registre dados pessoais, documentos, senhas ou tokens em log, mensagem de erro ou telemetria: no log, conta só por id opaco; cookies e header `authorization` saem pelo `redact` do pino (ADR-014). Label de métrica nunca leva id de conta, oferta, necessidade ou conexão, código, CNPJ, nome, e-mail, endereço ou IP (ADR-024)
- Senha só com argon2id; limite de tentativas no login, cadastro e recuperação de senha (ADR-012)
- Mensagem de erro mostrada a quem usa não traz detalhe técnico (stack, SQL, payload)
- Segredos ficam em variáveis de ambiente; o `.env.example` lista as variáveis sem valores reais
- A autorização é sempre do backend; o que o frontend esconde é só experiência de uso

## Agentes de IA

As regras deste arquivo valem para qualquer agente. O `CLAUDE.md` e o `GEMINI.md` só importam este arquivo (`@AGENTS.md`); Codex, Cursor, Copilot e outros leem o `AGENTS.md` direto (ADR-002). Como cada ferramenta é configurada está em `docs/agentes/ferramentas.md`.

- **Permissões:** Claude Code em `.claude/settings.json`; Codex em `.codex/config.toml` e `.codex/rules/default.rules`; Gemini CLI em `.gemini/settings.json`, `.gemini/policies/project.toml` e `.geminiignore`. Ao mudar uma permissão, mude nas três
- **Skills** em `.agents/skills/` (o `.claude/skills` é um link para lá, criado pelo `node scripts/configurar.mjs`; no Windows, ligue o Modo de Desenvolvedor antes). Nas ferramentas sem suporte a skills, leia o `SKILL.md` indicado em "Referências" e siga-o como roteiro
- **Subagentes** em `.claude/agents/`; nas outras ferramentas, siga o arquivo do agente como checklist
- **Tamanho:** este arquivo fica abaixo de 48 KB (o Codex lê no máximo 64 KiB com o `project_doc_max_bytes` do `.codex/config.toml` e corta o resto). Inventário, pendências e detalhes de um assunto vão para `docs/agentes/`, com uma linha em "Referências" dizendo quando ler
- **Sem coautoria de IA:** commits, PRs, issues e comentários não levam `Co-Authored-By`, "Generated with ...", "🤖" nem outra marca de agente (ADR-003). O hook `commit-msg` recusa o commit com essas marcas

As três configurações bloqueiam a leitura de `.env` (exceto `.env.example`), chaves privadas e `logs/`; proíbem push na `main`, force push, remoção de branch remota, `git reset --hard` e remoção recursiva; liberam o ciclo de entrega do agente (ADR-007): `git add`, `commit`, `push`, `fetch`, `pull` e `switch`, `gh issue create`, `develop`, `comment` e `edit`, `gh pr create`, `edit`, `comment` e `ready`, e o quadro (`gh project` e `node scripts/quadro.mjs`); pedem confirmação para merge e fechamento de PR, fechamento de issue, labels, releases, workflows, configuração do repositório e edição de `.github/` e `.githooks/`; e liberam as consultas (`git status`, `diff`, `log`, `gh issue list` e `view`, `gh pr list`, `view`, `diff` e `checks`) e os testes dos scripts. O hook `pre-push` recusa push na `main` mesmo fora das ferramentas.

Comandos do projeto: os de verificação e execução local (`pnpm lint`, `typecheck`, `test`, `test:e2e`, `build`, `format`, `dev`, `banco`, `pnpm --filter ...` e `pnpm exec vitest|prettier|oxlint`) são liberados; `pnpm install`, `add`, `remove`, `update`, `dlx`, `approve-builds`, `prisma:migrar` e `docker compose down` pedem confirmação.

## Specs e decisões

Fluxo e modelos em `docs/README.md` (motivo no ADR-001).

- **História de usuário (HU):** issue com a label `historia` ("Como <perfil>, quero <ação>, para <benefício>" e critérios em linguagem de negócio), escrita com a skill `escrever-historia` e posta no quadro. Toda spec nasce de uma HU (ADR-006)
- `docs/specs/`: **o que** uma funcionalidade faz, em critérios `CA-N` (Dado / Quando / Então), detalhando a HU do campo **HU**. Funcionalidade nova ou mudança de comportamento com várias regras começa por uma HU e uma spec; ajuste pequeno e bug de causa óbvia seguem só com a issue
- A skill `revisar-spec` revisa; qualquer membro da equipe aprova (**Situação: aprovada**), inclusive o autor, nunca o agente por conta própria. O mesmo vale para aceitar um ADR. Equipe e forma do aceite em `docs/README.md`, seção "Equipe" (ADR-030, ADR-031). A spec entra na `develop` num PR só de `docs/` aberto pelo agente (branch `spec/NNN-<slug>`, título `docs(spec-NNN): <descrição>`, corpo com `Refs #<HU>`), e o workflow `issues-das-specs.yml` cria a issue da implementação como sub-issue da HU, com os `CA-N` em checklist (ADR-004). A skill `implementar-spec` usa essa issue e escreve o teste de cada critério antes do código
- `docs/arquitetura/`: **como** o sistema é montado, em diagramas C4 (Mermaid): contexto e containers sempre, componentes do container que precisar. Mudança que cria, remove ou troca um container, um sistema externo ou uma relação entre eles atualiza o diagrama no mesmo PR; o que ainda é plano leva "(planejado)" no nome
- `docs/adr/`: **por que** o sistema é assim. Decisão que afeta mais de uma parte do sistema, depende de outro time ou sistema, contraria um requisito ou é cara de reverter vira ADR no mesmo PR. Leia o ADR antes de mudar uma regra que ele cita; ADR aceito não é reescrito, um novo o substitui
- `docs/postmortems/`: falha que chegou a quem usa, sem culpados nem dados pessoais

## Fluxo de trabalho

Toda alteração de código está ligada a uma issue do GitHub e a uma branch própria. As branches saem da `develop` e os PRs voltam para ela; a `main` só recebe o que vai para produção.

O `gh` recebe textos longos (corpo de issue, PR, comentário e mensagem de commit) por arquivo: grave o texto num arquivo temporário fora do repositório e passe o caminho (`--body-file <arquivo>`, `git commit -F <arquivo>`). Isso funciona igual no bash e no PowerShell, e evita `\n` literal no texto.

### 1. Issue (antes de começar)

1. Procure uma issue aberta para a tarefa: `gh issue list --state open --search "<palavras-chave>"`. Se o usuário citou um número, confira com `gh issue view <N>`
2. Se não existir, crie no padrão dos modelos de `.github/ISSUE_TEMPLATE/`:
   - Título: `<tipo>: <resumo>`, em minúsculas, sem ponto final e sem o número (ex.: `feat: exportar vendas em csv`). `<tipo>` é um dos tipos de commit (ver "5. Commits")
   - Labels: o `<tipo>` e, se a issue for aberta por agente de IA, `agent`
   - Corpo, conforme o tipo:
     - `feat` (modelo `feature.yml`): `## Contexto`, `## O que fazer`, `## Critérios de aceite` e, se houver, `## Fora do escopo`
     - `fix` (modelo `bug.yml`): `## Comportamento atual`, `## Comportamento esperado`, `## Como reproduzir` e `## Critérios de aceite`
     - demais tipos (modelo `tarefa.yml`): `## Contexto`, `## O que fazer` e `## Critérios de aceite`
   - Critérios de aceite verificáveis, em checklist (`- [ ] ...`). Referências (spec, endpoint, tela, issue relacionada) vão no Contexto
   - Comando: `gh issue create --title "<tipo>: <resumo>" --label "<tipo>,agent" --body-file <arquivo>`
   - A HU é a exceção ao `<tipo>`: título `historia: <resumo>`, label `historia` e o corpo do modelo `docs/modelos/historia.md`, com a conferência INVEST antes de criar (skill `escrever-historia`)
3. Uma issue por entrega. Entrega grande vira sub-issues de uma issue pai; trabalho fora do escopo vira outra issue

### Quadro

As issues andam no quadro do GitHub Projects definido em `.github/quadro.json` (hoje o "Elos", projeto 2 de `rafasdoliveira`), pelas colunas `a-fazer`, `em-andamento` e `concluido`, com os campos `--prioridade` (P0, P1, P2), `--tamanho` (XS a XL), `--estimativa` (número), `--iteracao` (`atual`, `proxima` ou o título), `--inicio` e `--entrega` (`AAAA-MM-DD` ou `hoje`):

- `node scripts/quadro.mjs mover <N> <coluna> [--<campo> <valor>]...` põe a issue no quadro, se ainda não estiver, troca a coluna e preenche os campos; `definir <N> --<campo> <valor>...` só preenche; `campos` lista as colunas, os campos e os valores aceitos; `limpar` apaga um valor. Valor inválido é recusado antes de mexer no quadro. Precisa do escopo `project` no `gh` (`gh auth refresh -s project`)
- HU criada: `mover <HU> a-fazer --prioridade <P> --tamanho <T>`
- Spec começa a ser escrita: `mover <HU> em-andamento --iteracao atual --inicio hoje`
- Issue de implementação ou tarefa começa (branch criada): `mover <N> em-andamento --prioridade <a da HU> --tamanho <T> --iteracao atual --inicio hoje`
- `concluido` vem do próprio quadro quando o PR com `Closes #<N>` entra e fecha a issue. Se uma issue fechada ficar fora de `concluido`, mova-a
- **Prioridade** é do dono: use a que ele disse; sem isso, pergunte ao escrever a HU, e a issue de implementação herda a da HU. **Tamanho** é estimado pelo agente: XS ajuste pontual sem regra nova; S até 2 critérios; M 3 a 5; L 6 a 9; XL 10 ou mais, que é sinal para dividir a HU ou a spec. **Estimativa** e **entrega** só quando o dono informar

### 2. Branch

Crie a branch ligada à issue, a partir da `develop`: `gh issue develop <N> --base develop --name <N>-<slug> --checkout`. O `<slug>` resume o título em minúsculas, sem acento e com hífens (ex.: `21-exportar-vendas-em-csv`). Se já estiver na branch da issue, siga nela. Se houver alterações não commitadas de outra tarefa, avise antes de trocar de branch.

O hook `pre-push` recusa a branch fora do padrão `<N>-<slug>` (aceita também `develop`, `main`, `spec/NNN-<slug>`, `hotfix/<slug>`, `dependabot/...` e as `revert-...` do GitHub) e o push direto na `main` ou que apague a `develop` ou a `main`; as regras ficam em `scripts/convencoes-git.mjs`.

### 3. Durante o desenvolvimento

- Leia o código relacionado e o `docs/agentes/estado-atual.md` do assunto antes de alterar
- Mudanças pequenas e focadas no escopo da issue
- Ao mudar arquitetura, estrutura ou convenções, atualize este arquivo (ou a referência em `docs/agentes/`) e o diagrama C4 de `docs/arquitetura/` no mesmo PR
- Os testes podem ser escritos pelo agente `escritor-testes`, que só cria e altera testes e relata o bug que encontrar sem corrigi-lo
- Antes de concluir, o agente `revisor-codigo` revisa o diff (contra a spec e os ADRs, quando houver)

### 4. Verificação (antes de concluir)

Na raiz, nesta ordem (é a mesma do job "projeto" do CI):

1. `pnpm format:check` (se falhar, `pnpm format`)
2. `pnpm lint`
3. `pnpm typecheck`
4. `pnpm test`
5. `pnpm test:e2e`, se mexeu na api (com o `pnpm banco` no ar)
6. `pnpm build`
7. `node --test "scripts/*.test.mjs"`, se mexeu em `scripts/`

Regras:

- Erros e avisos são corrigidos no mesmo PR; não deixe para depois nem silencie sem justificar
- Não declare a tarefa concluída com algum deles falhando; falha que já existia antes da sua mudança é relatada, não escondida

### 5. Commits

- Conventional Commits, em minúsculas, com o número da issue no escopo: `<tipo>(#<N>): <descrição>` (ex.: `fix(#21): busca ignora acentos no nome`). Validado pelo hook `commit-msg`
- Tipos: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`. Mudança que quebra compatibilidade leva `!`: `feat(#21)!: ...`
- Sem `Co-Authored-By` nem outra marca de IA na mensagem (ver "Agentes de IA")
- Não use `--no-verify` para pular os hooks
- O `pre-commit` recusa o commit com arquivo `.env` (exceto o `.env.example`), chave privada, chave SSH ou banco local, e com token conhecido nas linhas adicionadas (`scripts/bloquear-segredos.mjs`). Achado falso vira ajuste no script, nunca `--no-verify`
- O agente faz o commit sem esperar pedido, ao fim de cada passo com a verificação do passo 4 verde (ADR-007); trabalho pela metade não vai para commit

### 6. Pull request (ao finalizar)

Ao terminar, com a verificação verde, o próprio agente envia a branch e abre o PR para a `develop`, com o corpo no modelo `.github/pull_request_template.md` (ADR-007). Push na `main` e force push são proibidos (hook `pre-push` e as três configurações); o merge é sempre do dono:

```bash
git push -u origin <N>-<slug>
gh pr create --base develop --title "<tipo>(#<N>): <resumo>" --body-file <arquivo>
```

- O workflow `convencoes-pr.yml` confere o título (`<tipo>(#<N>): <resumo>`; vários números como `(#106, #107)`), o nome da branch e o destino: PR só para a `develop`, e para a `main` só da `develop` ou de `hotfix/*`. Exceções ao `(#<N>)` no título: o PR da spec (`docs(spec-NNN): ...`, que só pode mexer em `docs/`), o do Dependabot (`<tipo>(deps): ...`) e o de release (`chore(release): vX.Y.Z`, só da `develop`)
- Labels do PR: o workflow `labels-do-pr.yml` aplica sozinho o tipo (pelo título), `breaking` (pelo `!`), `spec`, `hotfix` e `release`. As manuais (`agent`, `bloqueada`...) ficam. As labels do repositório ficam em `.github/labels.json`, sincronizadas pelo `sincronizar-labels.yml`; label nova entra nesse arquivo
- `Closes #<N>` no corpo liga o PR à issue. O PR da última spec de uma HU leva também `Closes #<HU>`; o PR da spec leva só `Refs #<HU>`
- Termine a tarefa com o link do PR
- Decisões relevantes tomadas durante a tarefa ficam registradas em comentário na issue (`gh issue comment <N> --body-file <arquivo>`)

### 7. Versões e releases

- A versão do produto é a do `package.json` da raiz (SemVer); os pacotes de `apps/` e `packages/` são privados e acompanham a da raiz
- A próxima versão sai dos commits desde a última tag `v*` (ADR-011): `!` ou `BREAKING CHANGE` sobe o major (o minor, enquanto estiver em `0.x`); `feat`, o minor; os demais tipos, o patch; só `docs`, `test`, `ci` e `chore` não geram versão. Sem nenhuma tag, a primeira versão é a do `package.json`

Para lançar uma versão, quando o dono pedir:

1. Na `develop` atualizada, `node scripts/versao.mjs proxima` mostra a versão e os commits que a justificam. Se der "nenhuma", não há o que lançar
2. Ainda na `develop`, `node scripts/versao.mjs aplicar X.Y.Z` grava a versão em todos os `package.json`; faça o commit `chore(release): vX.Y.Z` na própria `develop`, sem branch nem issue (ADR-011)
3. Abra o PR `chore(release): vX.Y.Z` da `develop` para a `main`; o merge é do dono
4. No merge na `main`, o workflow `release.yml` cria a tag `vX.Y.Z` e o GitHub Release, com as notas agrupadas pelas labels (`.github/release.yml`). Se a tag já existe, ele não faz nada. No mesmo workflow, as imagens da versão são publicadas e produção é implantada (seção 8)

### 8. Implantação

- **Homologação:** cada push na `develop`, depois do CI verde, publica as imagens `sha-<7 caracteres>` e `develop` no GHCR e implanta em `elos-homolog.amorlin.dev` (`publicar.yml`)
- **Produção:** o merge do PR de release na `main` publica as imagens `X.Y.Z` e `latest` e implanta em `elos.amorlin.dev` (`release.yml`)
- Os dois usam o `imagens.yml` (build, Trivy e push) e o `implantar.yml` (`terraform apply` no runner self-hosted e espera da versão nova em `/api/saude` por até 10 minutos)
- Ambiente é implantado só por `sha-*` ou `X.Y.Z`, nunca por `latest` (ADR-010)
- Imagem reprovada no Trivy não é publicada. Corrija a causa: atualização da imagem base ou versão forçada no `overrides` do `pnpm-workspace.yaml`. Exceção só no `.trivyignore`, com motivo e data de revisão (ADR-023)
- **Rollback:** o dono roda o workflow "Implantar" à mão (`workflow_dispatch`), com o ambiente e a tag anterior. O agente não implanta nem faz rollback sem pedido
- Servidor, Terraform e o que fazer quando o deploy falha: `docs/agentes/infra.md`

## Referências

Leia a referência antes de mexer no assunto dela. Elas fazem parte das regras do projeto, como este arquivo.

| Arquivo                                                       | Quando ler                                                                                       |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `docs/agentes/estado-atual.md`                                | Antes de começar qualquer tarefa: o que está em transição, pendente ou diferente do combinado    |
| `docs/agentes/mapa-do-codigo.md`                              | Para achar onde cada coisa mora; atualize ao criar, mover ou remover arquivos                    |
| `docs/agentes/ferramentas.md`                                 | Ao configurar uma ferramenta de IA ou mudar uma permissão                                        |
| `docs/agentes/infra.md`                                       | Ao preparar o servidor, rodar o Ansible ou mexer em domínios e Terraform                         |
| `.agents/skills/iniciar-projeto/SKILL.md`                     | Skill: preencher os trechos PREENCHER deste arquivo a partir do código                           |
| `.agents/skills/implementar-mudanca/SKILL.md`                 | Skill: qualquer alteração de código (fluxo do começo ao fim)                                     |
| `.agents/skills/escrever-historia/SKILL.md`                   | Skill: escrever uma história de usuário (HU) e pô-la no quadro, antes da spec                    |
| `.agents/skills/escrever-spec/SKILL.md`                       | Skill: escrever uma spec a partir de uma HU e abrir o PR da spec                                 |
| `.agents/skills/revisar-spec/SKILL.md`                        | Skill: revisar uma spec antes da aprovação                                                       |
| `.agents/skills/implementar-spec/SKILL.md`                    | Skill: implementar uma spec aprovada, critério por critério                                      |
| `docs/agentes/interface.md`                                   | Antes de criar, mudar ou revisar uma tela: princípios, checklist e gostos do dono                |
| `.agents/skills/desenhar-interface/SKILL.md`                  | Skill: desenhar ou revisar uma tela, com a escolha do dono antes do código                       |
| `.agents/skills/registrar-decisao/SKILL.md`                   | Skill: escrever um ADR ou um postmortem                                                          |
| `.claude/agents/revisor-codigo.md`                            | Agente: revisar o diff antes de concluir                                                         |
| `.claude/agents/escritor-testes.md`                           | Agente: escrever ou completar os testes dos arquivos alterados, sem mexer no código de produção  |
| `docs/README.md`, `docs/adr/README.md`                        | Ao escrever spec, ADR ou postmortem; antes de mudar regra citada por ADR                         |
| `docs/arquitetura/README.md`, `docs/modelos/c4.md`            | Para entender como o sistema é montado; ao mudar containers, sistemas externos ou componentes    |
| `.github/ISSUE_TEMPLATE/`, `.github/pull_request_template.md` | Ao criar issue ou HU, ou montar o corpo do PR                                                    |
| `.github/quadro.json`                                         | Ao mover issues no quadro ou mudar o projeto e as colunas                                        |

## Não faça

- Não leia `.env` por nenhum meio (ferramentas de leitura, shell ou scripts); para saber quais variáveis existem, consulte o `.env.example`
- Não commite `.env`, chaves ou bancos locais
- Não altere código sem issue e branch próprias
- Não crie issue duplicada: procure antes (passo 1 do "Fluxo de trabalho")
- Não feche issue sem um PR associado
- Não faça push na `main`, force push nem reescreva histórico compartilhado
- Não faça merge de PR: o merge é do dono
- Não escreva spec sem HU
- Não altere `.github/workflows/`, `.githooks/` ou arquivos de deploy sem pedido explícito
- Não desative regras de lint ou testes sem explicar o motivo
- Não aprove uma spec nem aceite um ADR por conta própria: só com o pedido ou a aprovação no PR de um membro da equipe, que pode ser o autor, conferido pelo login (ADR-030, ADR-031)
- Não adicione `Co-Authored-By` nem outra marca de agente de IA em commits, PRs ou issues
