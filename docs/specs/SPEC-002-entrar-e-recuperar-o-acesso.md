# SPEC-002 · Entrar e recuperar o acesso

- **Situação:** implementada
- **Dono:** @rafasdoliveira
- **Autor:** @daniazevedo7
- **Aprovada por:** @daniazevedo7, 2026-12-08
- **Data:** 2026-12-08
- **HU:** #48
- **Issue:** #109
- **Tipo:** feat
- **Área:** api e web, módulo `auth` (novo); contas do `schema.prisma` (SPEC-001); e-mail pela `EnvioDeEmail` de `compartilhado/`; cliente HTTP do web (`compartilhado/api.ts`)
- **Origem:** HU #48 e protótipo (#42, #43), telas 1.1, 1.5, 1.6, 1.7, 5.1, 5.14, 5.15 e 5.16
- **ADRs relacionados:** ADR-008, ADR-012, ADR-013, ADR-014, ADR-015, ADR-021

## Problema

O cadastro do doador (SPEC-001) já cria contas, mas ninguém consegue entrar com elas: não existe login, sessão nem confirmação do e-mail, e o link enviado no cadastro não leva a lugar nenhum. Sem entrar, doador, instituição e admin não usam nenhuma outra funcionalidade, e quem esquece a senha perde a conta. A forma de autenticar já foi decidida (ADR-012); falta dizer o comportamento.

## Quem usa

- **Responsável por um estabelecimento doador ou por uma instituição** (perfis `empresa` e `instituicao`): entra várias vezes por semana, no computador ou no celular (PWA), e recupera a senha quando esquece.
- **Admin** (perfil `admin`): entra pelo computador. O primeiro admin é criado por um comando da api (ADR-012); os demais, por convite (HU #62).
- Quem acabou de se cadastrar: abre o link de confirmação do e-mail recebido no cadastro (SPEC-001, CA-8).

## Contratos e integrações

Nenhum destes endpoints existe: eles nascem com esta spec, e os schemas ficam em `packages/contratos/src/auth.ts`. Todos são públicos, exceto `sair` e `sessao`, que exigem sessão. Nenhum devolve token no corpo (ADR-012).

| Método | Caminho                               | Uso                                                                                    |
| ------ | ------------------------------------- | -------------------------------------------------------------------------------------- |
| POST   | `/api/auth/entrar`                    | E-mail e senha; devolve o perfil no corpo e os cookies `acesso` e `renovacao`          |
| POST   | `/api/auth/renovar`                   | Troca o cookie `renovacao` por um novo par de cookies (rotação)                        |
| POST   | `/api/auth/sair`                      | Encerra as sessões da conta e apaga os cookies                                         |
| GET    | `/api/auth/sessao`                    | Diz se há sessão e qual o perfil, para o web escolher o painel                         |
| POST   | `/api/auth/confirmar-email`           | Recebe o token do link de confirmação (SPEC-001, CA-8)                                 |
| POST   | `/api/auth/reenviar-confirmacao`      | Envia um novo link de confirmação                                                      |
| POST   | `/api/auth/recuperar-senha`           | Envia o link de nova senha                                                             |
| POST   | `/api/auth/nova-senha`                | Recebe o token do link e a senha nova                                                  |

Rotas do web: `/entrar` (tela 1.1), `/confirmar-email` (1.5), `/recuperar-senha` (1.6), `/nova-senha` (1.7) e os painéis `/doador`, `/instituicao` e `/admin`.

## Critérios de aceite

**Entrar (tela 1.1)**

- **CA-1** · Dado uma conta com e-mail confirmado e situação `aprovada`, quando a pessoa informa o e-mail e a senha certos em `/entrar` e clica em "Entrar", então a api responde 200 com o perfil no corpo e grava os cookies `acesso` (JWT, 15 minutos, `Path=/api`) e `renovacao` (7 dias, `Path=/api/auth`), os dois `HttpOnly`, `Secure` e `SameSite=Strict`, e o web leva a `/doador` para o perfil `empresa`, `/instituicao` para `instituicao` e `/admin` para `admin`.
- **CA-2** · Dado um e-mail digitado com letras maiúsculas ou espaços nas pontas, quando a pessoa entra com a senha certa, então o login funciona como no CA-1.
- **CA-3** · Dado um e-mail sem conta ou uma senha errada, quando a pessoa clica em "Entrar", então a api responde 401 e a tela mostra "E-mail ou senha incorretos.", a mesma mensagem nos dois casos, e nenhum cookie é gravado.
- **CA-4** · Dado uma conta com a senha certa e o e-mail ainda não confirmado, quando a pessoa clica em "Entrar", então a api responde 403 sem cookies e a tela mostra "Confirme seu e-mail para entrar. Enviamos o link para o e-mail de acesso.", com o botão "Reenviar link".
- **CA-5** · Dado uma conta com a senha certa, e-mail confirmado e situação `pendente`, quando a pessoa clica em "Entrar", então a api responde 403 sem cookies e a tela mostra "Seu cadastro está em análise. Você recebe a resposta por e-mail.".
- **CA-6** · Dado uma conta com a senha certa, e-mail confirmado e situação `recusada`, quando a pessoa clica em "Entrar", então a api responde 403 sem cookies e a tela mostra "Seu cadastro não foi aprovado. Motivo: <motivo da recusa>".
- **CA-7** · Dado os campos "E-mail" ou "Senha" vazios, ou um e-mail em formato inválido, quando a pessoa clica em "Entrar", então o campo com problema mostra "Campo obrigatório." ou "Informe um e-mail válido." abaixo dele e nada é enviado; a api valida com o schema de `@elos/contratos` e responde 400.
- **CA-8** · Dado 10 tentativas de entrar do mesmo IP nos últimos 15 minutos, certas ou erradas, quando chega a 11.ª, então a api responde 429 sem conferir a senha e a tela mostra "Muitas tentativas. Tente de novo em alguns minutos.".
- **CA-9** · Dado uma sessão aberta (cookie `renovacao` válido), quando a pessoa abre `/entrar`, então o web leva ao painel do perfil, sem mostrar o formulário.

**Sessão**

- **CA-10** · Dado uma pessoa que entrou há 8 horas e fechou o navegador, quando ela abre o Elos de novo no mesmo navegador, então chega ao painel do perfil sem digitar a senha: o web chama `/api/auth/sessao`, recebe 401 pelo `acesso` vencido, chama `/api/auth/renovar` e repete a chamada, que responde 200.
- **CA-11** · Dado um cookie `renovacao` válido, quando o web chama `/api/auth/renovar`, então a api responde 200 com um novo par de cookies e o token de renovação anterior deixa de valer.
- **CA-12** · Dado um token de renovação que já foi trocado (CA-11), quando alguém o usa de novo em `/api/auth/renovar`, então a api responde 401 e revoga todos os tokens de renovação da conta, e a próxima renovação de qualquer aparelho da conta também responde 401.
- **CA-13** · Dado um cookie `renovacao` vencido (mais de 7 dias) ou revogado, quando o web recebe 401 de qualquer chamada, então tenta renovar uma vez e, com a renovação respondendo 401, leva a `/entrar` com o aviso "Sua sessão terminou. Entre de novo.".
- **CA-14** · Dado uma rota marcada com o perfil exigido (`@Perfis('admin')`, ADR-012) ou com sessão exigida (`/api/auth/sessao`), quando a chamada chega sem cookie `acesso`, com o JWT vencido ou com a assinatura inválida, então a api responde 401; quando chega com o JWT válido de outro perfil numa rota com perfil exigido, responde 403.

**Sair**

- **CA-15** · Dado uma sessão aberta, quando a pessoa clica em "Sair", então a api revoga todos os tokens de renovação da conta, responde 204 apagando os dois cookies, e o web leva a `/entrar`; a renovação de outro aparelho da mesma conta passa a responder 401.

**Confirmação do e-mail (tela 1.5)**

- **CA-16** · Dado um link de confirmação válido (SPEC-001, CA-8), quando a pessoa o abre, então o web envia o token a `/api/auth/confirmar-email`, a api grava a data da confirmação e marca o token como usado, e a tela mostra "E-mail confirmado." com o texto "Seu cadastro segue para a análise da equipe do Elos. Você recebe a resposta por e-mail." e o link "Entrar".
- **CA-17** · Dado um link de confirmação vencido (mais de 24 horas), já usado ou com token desconhecido, quando a pessoa o abre, então a api responde 400 sem mudar a conta e a tela mostra "Este link expirou ou já foi usado.", com o campo "E-mail" e o botão "Reenviar link".
- **CA-18** · Dado qualquer e-mail, com conta não confirmada, já confirmada ou sem conta, quando a pessoa pede "Reenviar link", então a api responde 202 e a tela mostra "Se este e-mail tiver um cadastro esperando confirmação, enviamos um novo link. Ele vale por 24 horas."; só a conta com e-mail não confirmado recebe o e-mail, com um link novo, e os links anteriores dela deixam de valer.

**Recuperar a senha (telas 1.6 e 1.7)**

- **CA-19** · Dado qualquer e-mail, com ou sem conta, quando a pessoa clica em "Esqueci minha senha", informa o e-mail e clica em "Enviar link", então a api responde 202 e a tela mostra "Se este e-mail tiver conta no Elos, enviamos um link para criar uma nova senha. O link vale por 1 hora."; só a conta existente recebe o e-mail, enviado pela `EnvioDeEmail`, com um link `/nova-senha?token=<token>` de uso único, válido por 1 hora, e só o hash do token fica no banco.
- **CA-20** · Dado um link de nova senha válido, quando a pessoa informa a senha nova duas vezes iguais, com 10 caracteres ou mais, e clica em "Salvar nova senha", então a api grava o hash argon2id da senha nova, marca o token como usado, revoga todos os tokens de renovação da conta, responde 204, e o web leva a `/entrar` com o aviso "Senha alterada. Entre com a nova senha.".
- **CA-21** · Dado um link de nova senha vencido (mais de 1 hora), já usado ou com token desconhecido, quando a pessoa clica em "Salvar nova senha", então a api responde 400 sem mudar a senha e a tela mostra "Este link expirou ou já foi usado. Peça um novo.", com o link "Recuperar senha".
- **CA-22** · Dado uma senha nova com menos de 10 caracteres ou a confirmação diferente, quando a pessoa clica em "Salvar nova senha", então o campo mostra "A senha precisa ter pelo menos 10 caracteres." ou "As senhas não são iguais." e nada é enviado; a api recusa a senha curta com 400.
- **CA-23** · Dado uma conta com o e-mail ainda não confirmado, quando a pessoa define a nova senha por um link válido (CA-20), então o e-mail passa a confirmado, porque o link chegou à caixa dele.
- **CA-24** · Dado 5 pedidos de recuperação ou de reenvio do link de confirmação do mesmo IP na última hora, quando chega o sexto, então a api responde 429 sem enviar e-mail e a tela mostra "Muitas tentativas. Tente de novo em alguns minutos.".

**Primeiro admin**

- **CA-25** · Dado um banco sem nenhuma conta `admin`, quando se roda o comando de criação do primeiro admin com e-mail e senha, então ele cria a conta com perfil `admin`, situação `aprovada` e e-mail confirmado; com um admin já existente, o comando termina com erro e não cria nada.

**Segurança, registros e bordas**

- **CA-26** · Dado qualquer chamada a `/api/auth/*`, quando se olha o log e a resposta, então não aparecem a senha, o e-mail, os tokens nem o conteúdo dos cookies; entrar, sair, confirmar o e-mail e trocar a senha registram um evento pelo `RegistroDeAcoes` com a `acao`, o id opaco da conta e o perfil, e a tentativa de entrar com e-mail sem conta registra só a `acao`.
- **CA-27** · Dado uma chamada que altera dados (`POST`) com o cabeçalho `Origin` diferente do endereço do web do ambiente (`WEB_URL`), quando ela chega à api, então a api responde 403 sem executar a ação.
- **CA-28** · Dado uma tela de 360 px de largura, quando a pessoa abre `/entrar`, `/recuperar-senha` ou `/nova-senha`, então os campos ficam em uma coluna e a página não tem rolagem horizontal.

## Fora de escopo

- Conteúdo dos painéis `/doador`, `/instituicao` e `/admin`: nesta spec são páginas com o título do perfil ("Painel do doador", "Painel da instituição", "Painel do admin") e o botão "Sair". O conteúdo vem das HUs de cada perfil (#49 a #53, #63 e #64).
- Banner "Instalar o Elos" da tela 5.1: HU #61 (PWA).
- Cadastro recusado, corrigir e reenviar (tela 1.8): fora do escopo da HU #47 e desta spec.
- Convidar outros administradores: HU #62.
- Trocar a senha estando logado, sem o link do e-mail: não está na HU #48.
- Login com Google ou outro provedor e autenticação em dois fatores: fora do escopo da HU #48.
- Envio real dos e-mails: até a #20 trazer o Resend, eles vão para o log pela `EmailNoLog`.

## Riscos e perguntas

- **Textos das telas.** Os textos dos critérios foram escritos a partir da HU e dos ADRs; falta conferir com as telas 1.1 e 1.5 a 1.7 do Figma antes da aprovação. Bloqueia só os textos dos CA-3 a CA-6, CA-13 e CA-16 a CA-22, não o comportamento.
- **Ordem das conferências no login.** A spec confere a senha antes de dizer o motivo da recusa (CA-4 a CA-6): só quem sabe a senha descobre que a conta existe e por que não entra. A outra opção, avisar o motivo sem a senha, revela se um e-mail tem conta.
- **Sair encerra todas as sessões.** O ADR-012 e a HU pedem que sair revogue os tokens de renovação da conta inteira, não só do aparelho (CA-15). Os outros aparelhos ainda usam o `acesso` que já têm por até 15 minutos.
- **Limites de tentativas.** 10 logins por IP em 15 minutos (CA-8) e 5 pedidos de link por IP por hora (CA-24) são valores iniciais, ajustáveis sem mudar a spec. Limite por e-mail foi descartado porque deixaria qualquer pessoa bloquear a conta de outra.
- **Recuperar senha confirma o e-mail (CA-23).** Proposta, para quem perdeu o link de confirmação não ficar preso. Se a equipe preferir manter os dois fluxos separados, o CA-23 sai.
- **Admin e situação da conta.** O comando do CA-25 cria o admin já aprovado e confirmado, porque o admin não passa pela análise (ADR-012). O nome do comando fica para a implementação.
- **Recusa no login também está na HU #47.** O critério "se a organização recusada tentar entrar, vê que o cadastro não foi aprovado, com o motivo" da HU #47 fica coberto pelo CA-6 desta spec; a spec da #47 só grava o motivo.
- **Tentativas erradas (CA-8).** A HU fala em tentativas erradas; o limite conta todas as tentativas do IP, certas ou erradas, como faz o `@nestjs/throttler`. Para quem acerta a senha, 10 tentativas em 15 minutos não fazem diferença.
- **Painel depois do login no mesmo dia (CA-10).** "Voltar no mesmo dia" da HU é atendido pela renovação de 7 dias do ADR-012; não há "lembrar de mim".

---

Conferência antes de aprovar (ou rode a skill `revisar-spec`):

- [x] O campo **HU** aponta para a issue da história, e todo critério de aceite da HU está coberto por um `CA-N` (ou em "Fora de escopo", com o motivo)
- [x] Todo critério vira um teste automático sem interpretação
- [x] Há pelo menos um caso de erro (recusa, sem permissão, dado inválido) e um de borda (lista vazia, limite, fuso, tela estreita)
- [x] Todo endpoint ou integração citado existe no contrato, ou está em "Pendências de outros times"
- [x] "Fora de escopo" tem pelo menos um item
- [x] Nenhuma pergunta aberta bloqueia o `CA-1`

## Implementação

Branches `109-entrar-e-recuperar-o-acesso` (api, PR #111) e `109-telas-de-entrar-e-recuperar-o-acesso` (web). Testes da api em `apps/api/src/` e `apps/api/test/auth.e2e-spec.ts`; do web em `apps/web/src/compartilhado/api.test.ts` e `apps/web/src/modulos/auth/`.

| Critério | Teste | Situação |
| -------- | ----- | -------- |
| CA-1 | `auth.service.spec.ts` (JWT e hash do token), `auth.e2e-spec.ts` (cookies), `PaginaEntrar.test.tsx` (painel de cada perfil) | ✅ |
| CA-2 | `auth.test.ts` (contratos), `auth.e2e-spec.ts` | ✅ |
| CA-3 | `auth.service.spec.ts`, `auth.e2e-spec.ts`, `PaginaEntrar.test.tsx`, `api.test.ts` (sem renovação no 401 do login) | ✅ |
| CA-4 | `auth.service.spec.ts`, `auth.e2e-spec.ts`, `PaginaEntrar.test.tsx` | ✅ |
| CA-5 | `auth.service.spec.ts`, `PaginaEntrar.test.tsx` | ✅ |
| CA-6 | `auth.service.spec.ts`, `PaginaEntrar.test.tsx` | ✅ |
| CA-7 | `auth.test.ts` (contratos), `auth.e2e-spec.ts`, `PaginaEntrar.test.tsx` | ✅ |
| CA-8 | `auth.e2e-spec.ts` (bloco "Limites de tentativas"), `PaginaEntrar.test.tsx` | ✅ |
| CA-9 | `PaginaEntrar.test.tsx` | ✅ |
| CA-10 | `api.test.ts`, `sessao.test.tsx`, `auth.e2e-spec.ts` | ✅ |
| CA-11 | `auth.service.spec.ts`, `auth.e2e-spec.ts` | ✅ |
| CA-12 | `auth.service.spec.ts`, `auth.e2e-spec.ts` | ✅ |
| CA-13 | `auth.service.spec.ts`, `api.test.ts` (aviso uma vez por renovação recusada), `sessao.test.tsx` (401, renovação recusada e o aviso em `/entrar`) | ✅ |
| CA-14 | `guarda-de-sessao.spec.ts`, `auth.e2e-spec.ts` | ✅ |
| CA-15 | `auth.service.spec.ts`, `auth.e2e-spec.ts`, `sessao.test.tsx` | ✅ |
| CA-16 | `auth.service.spec.ts`, `auth.e2e-spec.ts`, `links.test.tsx` | ✅ |
| CA-17 | `auth.service.spec.ts`, `auth.e2e-spec.ts`, `links.test.tsx` | ✅ |
| CA-18 | `auth.service.spec.ts`, `auth.e2e-spec.ts`, `links.test.tsx`, `PaginaEntrar.test.tsx` | ✅ |
| CA-19 | `auth.service.spec.ts`, `auth.e2e-spec.ts`, `links.test.tsx` | ✅ |
| CA-20 | `auth.service.spec.ts`, `auth.e2e-spec.ts`, `links.test.tsx` | ✅ |
| CA-21 | `auth.service.spec.ts`, `links.test.tsx` (inclusive sem token no endereço) | ✅ |
| CA-22 | `auth.test.ts` (contratos), `auth.e2e-spec.ts`, `links.test.tsx` | ✅ |
| CA-23 | `auth.service.spec.ts` | ✅ |
| CA-24 | `auth.e2e-spec.ts` (bloco "Limites de tentativas"), `links.test.tsx`, `PaginaEntrar.test.tsx` | ✅ |
| CA-25 | `primeiro-admin.spec.ts` | ✅ |
| CA-26 | `auth.service.spec.ts`, `registro-de-acoes.spec.ts`, `envio-de-email.spec.ts` | ✅ |
| CA-27 | `guarda-de-origem.spec.ts`, `auth.e2e-spec.ts` | ✅ |
| CA-28 | Verificação manual | 👁 |

**Verificação manual**

- **CA-28:** as telas usam um cartão de uma coluna (`w-full max-w-md`) dentro do `Layout` com `p-6`, sem largura fixa. A conferência numa tela de 360 px fica para quem revisar o PR, pelas ferramentas do navegador.
- **Fluxo no perfil `completo`:** em 2026-12-08, foram conferidos `admin:criar`, entrar (cookies `acesso` em `/api` e `renovacao` em `/api/auth`), sessão, renovação, recusa do `Origin` de outro site, sair e o 401 depois de sair, pelo nginx de `http://localhost:8080`.

**Diferenças em relação ao texto da spec**

- Até a #20, o link de nova senha não vai para o log em homologação e produção. Por isso, recuperar a senha nesses ambientes não funciona até o Resend entrar (`docs/agentes/estado-atual.md`).
- **CA-13:** quando quem falha é a própria consulta da sessão (abrir um painel depois de 7 dias, por exemplo), a tela leva ao `/entrar` sem o aviso "Sua sessão terminou. Entre de novo.". A tela não sabe distinguir esse caso de quem nunca entrou. O aviso aparece quando qualquer outra chamada recebe 401 e a renovação também é recusada. Falha de rede ou 5xx na renovação não desloga.
- **Renovação entre abas:** o web renova dentro de uma trava do navegador (`navigator.locks`), para duas abas não renovarem com o mesmo cookie e caírem no reuso do CA-12.
- A situação da api, que ficava em `/`, passou para `/situacao`. O `/` leva ao painel ou ao `/entrar` (CA-10).

