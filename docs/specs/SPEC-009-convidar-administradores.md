# SPEC-009 · Convidar e desativar administradores

- **Situação:** implementada
- **Dono:** @rafasdoliveira
- **Autor:** @daniazevedo7
- **Aprovada por:** @daniazevedo7, 2026-12-08
- **Data:** 2026-12-08
- **HU:** #62
- **Issue:** #145
- **Tipo:** feat
- **Área:** api e web, módulo `admins` (novo), com o e-mail de `compartilhado/email/` e a sessão da SPEC-002
- **Origem:** HU #62 e ADR-012; o menu "Contas" saiu do protótipo até esta HU (ajuste D7)
- **ADRs relacionados:** ADR-012, ADR-014, ADR-015

## Problema

Hoje o único jeito de ter um admin é o comando `admin:criar` (SPEC-002, CA-25), que só cria o primeiro e precisa de acesso ao servidor. Com um admin só, toda a fila de cadastros (SPEC-003) depende de uma pessoa, e quem sai da equipe continua com acesso, porque não há como desativar a conta. O ADR-012 prevê que os demais admins entrem por convite de outro admin.

## Quem usa

- **Admin** (perfil `admin`), no computador: convida pelo e-mail, vê os administradores e desativa quem saiu da equipe.
- **Pessoa convidada**, ainda sem conta: abre o link do e-mail e define a senha, no computador ou no celular.
- **Doadores e instituições** não veem nada desta spec.

## Contratos e integrações

Os endpoints nascem com esta spec, e os schemas ficam em `packages/contratos/src/admins.ts`. O `{id}` é o id opaco da conta.

| Método | Caminho                              | Uso                                                        |
| ------ | ------------------------------------ | ---------------------------------------------------------- |
| GET    | `/api/admins`                        | Administradores e convites pendentes (`@Perfis('admin')`)  |
| POST   | `/api/admins/convites`               | Convidar pelo e-mail (`@Perfis('admin')`)                  |
| POST   | `/api/admins/{id}/desativacao`       | Desativar um administrador (`@Perfis('admin')`)            |
| POST   | `/api/auth/aceitar-convite`          | Definir a senha pelo link do convite (`@Publica()`, com limite de tentativas) |

O e-mail sai pela `EnvioDeEmail` (ADR-015), e o link usa o `WEB_URL` do ambiente, como os da SPEC-001 e da SPEC-002.

## Critérios de aceite

**Convidar (tela "Administradores")**

- **CA-1** · Dado um admin na fila "Aprovações de cadastro", quando ele clica em "Administradores", então chega a `/admin/administradores`, com o título "Administradores", o campo "E-mail" e o botão "Enviar convite".
- **CA-2** · Dado um e-mail sem conta, quando o admin o informa e clica em "Enviar convite", então a api responde 201, sai pela `EnvioDeEmail` um e-mail com o assunto "Convite para administrar o Elos" e um link de uso único, válido por 72 horas, e a tela mostra "Convite enviado." e o e-mail na lista, com a situação "Convite pendente".
- **CA-3** · Dado um e-mail que já pertence a uma conta, de qualquer perfil, quando o admin envia o convite, então a api responde 409 e a tela mostra "Este e-mail já tem conta no Elos.".
- **CA-4** · Dado um e-mail com convite pendente, quando o admin envia o convite de novo, então sai um novo link e o anterior deixa de valer.
- **CA-5** · Dado o campo "E-mail" vazio ou em formato inválido, quando o admin clica em "Enviar convite", então o campo mostra "Campo obrigatório." ou "Informe um e-mail válido." e nada é enviado; a api valida com o mesmo schema e responde 400.

**Aceitar o convite (tela "Definir senha")**

- **CA-6** · Dado um link de convite válido, quando a pessoa abre `/convite?token=<token>`, informa a senha duas vezes iguais, com 10 caracteres ou mais, e clica em "Criar acesso", então a api cria a conta com perfil `admin`, situação `aprovada`, o e-mail confirmado e a senha só como hash argon2id, marca o convite como usado, e o web leva a `/entrar` com o aviso "Acesso criado. Entre com o seu e-mail e a senha.".
- **CA-7** · Dado um link de convite vencido (mais de 72 horas), já usado, substituído (CA-4) ou com token desconhecido, quando a pessoa clica em "Criar acesso", então a api responde 400 sem criar a conta e a tela mostra "Este convite expirou ou já foi usado. Peça um novo a quem convidou você.".
- **CA-8** · Dado a senha com menos de 10 caracteres ou a confirmação diferente, quando a pessoa clica em "Criar acesso", então o campo mostra "A senha precisa ter pelo menos 10 caracteres." ou "As senhas não conferem." e nada é enviado.
- **CA-9** · Dado 5 tentativas de aceitar convite do mesmo IP na última hora, quando chega a sexta, então a api responde 429 e a tela mostra "Muitas tentativas. Tente de novo em alguns minutos.".

**Ver e desativar**

- **CA-10** · Dado admins ativos, desativados e convites pendentes, quando o admin abre `/admin/administradores`, então a lista mostra cada e-mail com a situação "Ativo", "Desativado" ou "Convite pendente", e a própria conta com "(você)".
- **CA-11** · Dado outro admin ativo, quando o admin clica em "Desativar" e confirma em "Desativar administrador", então a api responde 204, a conta passa a `desativada` com o id de quem desativou e a data e a hora, todos os tokens de renovação dela são revogados, e a lista mostra "Desativado".
- **CA-12** · Dado um admin desativado, quando ele tenta entrar com o e-mail e a senha certos, então a api responde 403 sem cookies e a tela mostra "Esta conta foi desativada.".
- **CA-13** · Dado um admin desativado com uma sessão aberta, quando o acesso dela vence (até 15 minutos, SPEC-002), então a renovação responde 401 e o web leva a `/entrar`.
- **CA-14** · Dado a própria conta na lista, quando o admin olha a linha dela, então não há o botão "Desativar"; um `POST /api/admins/{id}/desativacao` com o próprio id responde 409 com "Você não pode desativar a própria conta.".
- **CA-15** · Dado uma conta desativada, um id que não é de admin ou um id que não existe, quando o admin chama `POST /api/admins/{id}/desativacao`, então a api responde 409 com "Este administrador já está desativado." para a desativada e 404 com "Administrador não encontrado." para os outros.

**Permissões, dados e bordas**

- **CA-16** · Dado uma sessão de doador ou de instituição, quando ela chama `GET /api/admins`, `POST /api/admins/convites` ou `POST /api/admins/{id}/desativacao`, então a api responde 403; sem sessão, responde 401.
- **CA-17** · Dado um convite, um aceite ou uma desativação, quando a api grava, então o log registra pelo `RegistroDeAcoes` a ação `admin.convidado`, `admin.convite-aceito` ou `admin.desativado`, com o id opaco e o perfil da conta que agiu, sem o e-mail, a senha nem o token.
- **CA-18** · Dado uma tela de 360 px de largura, quando a pessoa convidada abre `/convite`, então os campos ficam em uma coluna e a página não tem rolagem horizontal.

## Fora de escopo

- Níveis diferentes de administrador (fora do escopo da HU).
- Reativar um admin desativado e desativar contas de doador ou de instituição.
- Cancelar um convite pendente sem enviar outro.
- Nome do administrador: a lista mostra só o e-mail.
- Aceite dos termos de uso pelo admin convidado: a conta de admin é da equipe, não de quem usa a plataforma.

## Riscos e perguntas

- **Situação nova da conta.** A desativação acrescenta a situação `desativada` às da SPEC-002 (`pendente`, `aprovada` e `recusada`), e o login passa a tratá-la (CA-12). Não bloqueia nenhum `CA-N`.
- **Sessão até 15 minutos.** O acesso já emitido vale até vencer (SPEC-002), e a desativação revoga só a renovação (CA-13). Cortar na hora exigiria consultar o banco em toda chamada. Não bloqueia nenhum `CA-N`.
- **E-mail do admin na lista.** O admin vê o e-mail dos outros admins: são da mesma equipe, e o ADR-008 trata de doador e instituição. Não bloqueia nenhum `CA-N`.
- **Prazo do convite.** 72 horas, para dar tempo de a pessoa abrir o e-mail num fim de semana. Mudar o prazo não muda os critérios. Não bloqueia nenhum `CA-N`.

---

Conferência antes de aprovar (ou rode a skill `revisar-spec`):

- [x] O campo **HU** aponta para a issue da história, e todo critério de aceite da HU está coberto por um `CA-N` (ou em "Fora de escopo", com o motivo)
- [x] Todo critério vira um teste automático sem interpretação
- [x] Há pelo menos um caso de erro (recusa, sem permissão, dado inválido) e um de borda (lista vazia, limite, fuso, tela estreita)
- [x] Todo endpoint ou integração citado existe no contrato, ou está em "Pendências de outros times"
- [x] "Fora de escopo" tem pelo menos um item
- [x] Nenhuma pergunta aberta bloqueia o `CA-1`

## Implementação

Branch `145-convidar-e-desativar-administradores`. Arquivos de teste: contrato em `packages/contratos/src/admins.test.ts`; service em `apps/api/src/modulos/admins/admins.service.spec.ts`; banco real em `apps/api/test/admins.e2e-spec.ts`; web em `apps/web/src/modulos/admins/admins.test.tsx` e `apps/web/src/modulos/auth/PaginaEntrar.test.tsx`.

| Critério | Teste | Situação |
| -------- | ----- | -------- |
| CA-1 | web (o botão da fila leva à tela) | ✅ |
| CA-2 | contrato; e2e (201, e-mail e 72 horas); web | ✅ |
| CA-3 | service; e2e (conta de doador, de instituição e de admin, e a conta criada depois do convite); web | ✅ |
| CA-4 | e2e (o link anterior deixa de valer, o novo vale e dois convites simultâneos deixam um só) | ✅ |
| CA-5 | contrato; e2e; web | ✅ |
| CA-6 | contrato; e2e (conta admin aprovada, e-mail confirmado, argon2id, convite usado); web | ✅ |
| CA-7 | e2e (vencido, usado e token desconhecido; o substituído está no CA-4); web | ✅ |
| CA-8 | contrato; e2e; web (senha curta e confirmação diferente) | ✅ |
| CA-9 | e2e (a sexta tentativa da hora); web | ✅ |
| CA-10 | contrato; e2e (ativos, desativado, convite pendente e o já aceito); web | ✅ |
| CA-11 | service; e2e (quem, quando, renovações e convites dele revogados; o desativado não age com o acesso que ainda tem; desativações simultâneas); web | ✅ |
| CA-12 | e2e (403 sem cookies); web | ✅ |
| CA-13 | e2e (a renovação responde 401); no web, o envio a `/entrar` é o da SPEC-002 | ✅ |
| CA-14 | e2e (409); web (sem o botão) | ✅ |
| CA-15 | e2e (já desativado, doador, inexistente e fora do formato) | ✅ |
| CA-16 | e2e (doador e instituição nas três rotas, e sem sessão) | ✅ |
| CA-17 | service (`admin.convidado`, `admin.convite-aceito` e `admin.desativado`, sem e-mail, senha nem token) | ✅ |
| CA-18 | verificação manual a 360 px | 👁 |

Notas:

- **CA-18 (manual):** a tela usa a `Moldura`, de uma coluna, como a "Definir nova senha" da SPEC-002. Falta conferir num navegador a 360 px.
- **Convite vencido na lista:** só aparecem os convites pendentes dentro do prazo; o vencido some da lista, e o admin manda outro.
- **E-mail com conta depois do convite:** se a pessoa se cadastrou com o mesmo e-mail depois do convite, o aceite responde 409 com "Este e-mail já tem conta no Elos.", sem criar a segunda conta.
- **Código compartilhado:** a geração e o hash do token saíram do `AuthService` para `compartilhado/sessao/tokens.ts`, e a versão dos termos do admin para `compartilhado/termos.ts`, porque o convite usa os dois.
- **Admin desativado com o acesso ainda válido:** o acesso já emitido vale até 15 minutos (CA-13). Nesse intervalo, o convite e a desativação conferem no banco se quem pede ainda está ativo e respondem 403 com "Esta conta foi desativada.". Os convites pendentes de quem foi desativado deixam de valer.
- **Corridas:** uma desativação por vez (trava da transação no PostgreSQL), para que dois admins não se desativem ao mesmo tempo e deixem o Elos sem admin ativo; o mesmo vale para dois convites ao mesmo e-mail.
- **Convite de quem ganhou conta depois:** continua na lista como "Convite pendente" até vencer; o aceite responde 409.
- **SPEC-006:** neste PR, a situação dela passou a "implementada", que tinha ficado em "aprovada" depois da #137.
