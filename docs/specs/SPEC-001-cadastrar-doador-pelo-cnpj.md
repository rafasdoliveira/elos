# SPEC-001 · Cadastrar estabelecimento doador pelo CNPJ

- **Situação:** implementada
- **Dono:** @rafasdoliveira
- **Autor:** @AMorlin
- **Aprovada por:** @AMorlin, 2026-12-05
- **Data:** 2026-12-05
- **HU:** #45
- **Issue:** #75 (contratos e api), #125 (web)
- **Tipo:** feat
- **Área:** api e web, módulo `doadores`; contas e autenticação (ADR-012); consulta do CNPJ e e-mail em `compartilhado/`
- **Origem:** definição do projeto (#5) e revisão do protótipo (#42), telas 1.2, 1.3, 1.4 e 1.5
- **ADRs relacionados:** ADR-008, ADR-012, ADR-014, ADR-015, ADR-021

## Problema

Estabelecimentos comerciais (restaurantes, padarias, supermercados) descartam o excedente ou doam por contato direto, sem registro e sem critério de distribuição. Para doar pela plataforma, o estabelecimento precisa de uma conta, e a plataforma precisa garantir que só estabelecimentos reais, com CNPJ ativo, doem (ADR-021). Hoje não existe nenhuma forma de cadastro.

## Quem usa

- **Responsável pelo estabelecimento**, sem conta, na tela de entrada ("Cadastre sua organização"). Faz o cadastro uma vez, no computador ou no celular.
- **Admin** não usa esta tela: aprova ou recusa o cadastro na HU #47.

## Contratos e integrações

A api e o web ainda não têm nenhum destes endpoints: eles nascem com esta spec, e os schemas ficam em `packages/contratos/src/doadores.ts`.

| Método | Caminho                                                 | Uso                                                                       |
| ------ | ------------------------------------------------------- | ------------------------------------------------------------------------- |
| GET    | `/api/cnpj/{cnpj}` (pública, com limite de tentativas)  | Consultar o CNPJ e devolver razão social, endereço e situação             |
| POST   | `/api/doadores` (pública, com limite de tentativas)     | Enviar o cadastro                                                         |
| GET    | `https://brasilapi.com.br/api/cnpj/v1/{cnpj}` (externa) | Consulta pública do CNPJ, chamada só pela api (ADR-021)                   |

Da resposta da BrasilAPI, a api usa só: `razao_social`, `descricao_situacao_cadastral`, `codigo_natureza_juridica`, `logradouro`, `numero`, `complemento`, `bairro`, `municipio`, `uf` e `cep`. O resto (sócios do `qsa`, telefones, e-mail) é descartado sem gravar nem registrar em log.

## Critérios de aceite

**Consulta do CNPJ (tela 1.2, "Sou estabelecimento (doador)")**

- **CA-1** · Dado um CNPJ ativo na BrasilAPI, quando a pessoa informa o CNPJ e clica em "Consultar", então os campos "Razão social" e "Endereço" aparecem preenchidos com os dados da consulta, sem edição, e o aviso mostra "CNPJ ativo" e o texto "Razão social e endereço preenchidos pela consulta pública do CNPJ (BrasilAPI).".
- **CA-2** · Dado um CNPJ com os dígitos verificadores errados, quando a pessoa clica em "Consultar", então a tela mostra "CNPJ inválido. Confira os números." e a api não chama a BrasilAPI. Vale para o CNPJ numérico e para o alfanumérico, com ou sem máscara.
- **CA-3** · Dado um CNPJ que a BrasilAPI responde como inexistente, quando a pessoa consulta, então a tela mostra "Não encontramos este CNPJ na Receita Federal. Confira os números." e o botão "Enviar cadastro" fica desabilitado.
- **CA-4** · Dado um CNPJ com situação cadastral diferente de "ATIVA", quando a pessoa consulta, então a tela mostra "Este CNPJ está <situação, em minúsculas> na Receita Federal. Só CNPJ ativo pode se cadastrar." e o botão "Enviar cadastro" fica desabilitado; um `POST /api/doadores` com esse CNPJ responde 422.
- **CA-5** · Dado um CNPJ que já tem cadastro na plataforma, em qualquer situação, quando a pessoa consulta, então a tela mostra "Este CNPJ já tem cadastro. Entre com o e-mail de acesso ou recupere a senha.", com os links "Entrar" e "Esqueci minha senha"; um `POST /api/doadores` com esse CNPJ responde 409.
- **CA-6** · Dado que a BrasilAPI não responde em 5 segundos ou responde com erro 5xx ou 429, quando a pessoa consulta, então a tela mostra "A consulta do CNPJ não respondeu agora. Preencha a razão social e o endereço: conferimos o CNPJ automaticamente antes da análise.", e os campos "Razão social" e "Endereço" ficam editáveis e obrigatórios.

**Envio**

- **CA-7** · Dado o formulário com CNPJ consultado, responsável, e-mail de acesso, senha e termos aceitos, quando a pessoa clica em "Enviar cadastro", então a api cria uma conta com perfil `empresa`, situação `pendente` e e-mail não confirmado, responde 201, e o web leva à tela 1.3 "Cadastro em análise", com o texto "Recebemos o cadastro da <razão social>. A equipe do Elos confere os dados e o CNPJ, e você recebe a resposta por e-mail." e o aviso "Confirme seu e-mail".
- **CA-8** · Dado um cadastro criado (CA-7), quando a api termina de gravá-lo, então envia pela interface `EnvioDeEmail` um e-mail para o e-mail de acesso com um link de confirmação de uso único, válido por 24 horas.
- **CA-9** · Dado que a caixa "Li e aceito os termos de uso e a política de privacidade (LGPD)" não está marcada, quando a pessoa olha o formulário, então o botão "Enviar cadastro" está desabilitado; um `POST /api/doadores` sem o aceite responde 400. Com o aceite, a conta guarda a data e a hora do aceite e a versão dos termos.
- **CA-10** · Dado um envio com a senha abaixo de 10 caracteres, um e-mail em formato inválido ou um campo obrigatório vazio, quando a pessoa clica em "Enviar cadastro", então cada campo com problema mostra a mensagem abaixo dele ("A senha precisa ter pelo menos 10 caracteres.", "Informe um e-mail válido." ou "Campo obrigatório.") e nada é enviado; a api valida os mesmos campos com o schema de `@elos/contratos` e responde 400.
- **CA-11** · Dado um e-mail de acesso que já pertence a outra conta, quando a pessoa envia o cadastro, então a tela mostra "Não foi possível usar este e-mail. Se ele já tem conta, entre ou recupere a senha." e a api responde 409.
- **CA-12** · Dado um cadastro criado, quando se consulta o banco, então a senha está guardada só como hash argon2id, nunca o texto da senha.
- **CA-13** · Dado um cadastro criado a partir de uma consulta com sócios no `qsa`, quando se consulta o banco e o log, então nenhum nome de sócio nem telefone ou e-mail vindos da BrasilAPI aparece neles.

**Consulta pendente (tela 1.4)**

- **CA-14** · Dado um envio feito com a consulta indisponível (CA-6), quando a api grava o cadastro, então ele fica `pendente` com a consulta marcada para nova tentativa em 30 minutos (e de novo a cada 30 minutos enquanto a BrasilAPI não responder), e o web mostra a tela 1.4 com o aviso "Consulta do CNPJ pendente" e o texto "A consulta não respondeu agora. Tentamos de novo automaticamente às <HH:MM>, e a análise da equipe começa depois dela. Você não precisa fazer nada.", com o horário de Fortaleza (`America/Fortaleza`).
- **CA-15** · Dado um cadastro com a consulta pendente, quando a nova tentativa encontra o CNPJ ativo, então razão social e endereço passam a ser os da consulta (substituindo o que a pessoa digitou) e a consulta fica marcada como feita.
- **CA-16** · Dado um cadastro com a consulta pendente, quando a nova tentativa encontra o CNPJ inexistente ou com situação diferente de ativa, então o cadastro passa a `recusado` com o motivo "CNPJ <inexistente | situação> na Receita Federal" e a pessoa recebe um e-mail com esse motivo.

**Erros, limites e bordas**

- **CA-17** · Dado que o envio do e-mail de confirmação falha, quando a api cria o cadastro, então o cadastro continua criado, a resposta continua 201 e o log registra a falha com a `acao`, o `traceId` e o id opaco da conta, sem o e-mail nem o CNPJ.
- **CA-18** · Dado 5 envios de cadastro do mesmo IP na última hora, quando chega o sexto, então a api responde 429 e a tela mostra "Muitas tentativas. Tente de novo em alguns minutos.".
- **CA-19** · Dado 10 consultas de CNPJ do mesmo IP no último minuto, quando chega a 11.ª, então a api responde 429 sem chamar a BrasilAPI e a tela mostra "Muitas tentativas. Tente de novo em alguns minutos.".
- **CA-20** · Dado o tipo "Sou estabelecimento (doador)" selecionado, quando a pessoa vê o formulário, então não aparecem os campos "Frente principal", "Responsável técnico" e "Registro no conselho", e o endereço tem a legenda "Usado para calcular a distância. Só a instituição que combinar uma retirada vê este endereço, até a retirada terminar.".
- **CA-21** · Dado uma tela de 360 px de largura, quando a pessoa abre o cadastro, então os campos ficam em uma coluna e a página não tem rolagem horizontal.

## Fora de escopo

- Cadastro de instituição: HU #46 (natureza jurídica sem fins lucrativos, frente, responsável técnico).
- Clicar no link de confirmação, reenviar o link (tela 1.5) e entrar na conta: spec da HU #48.
- Aprovar ou recusar o cadastro e a fila do admin: HU #47. A tela 1.8 (cadastro recusado, corrigir e reenviar) entra com ela.
- Mais de um usuário por estabelecimento e alterar o cadastro depois de aprovado (fora do escopo da HU #45).
- Coordenadas do endereço para a proximidade (ADR-019): ver "Riscos e perguntas".

## Riscos e perguntas

- **Coordenadas do endereço.** O `estado-atual.md` diz que a geocodificação fica na spec do cadastro, mas a proximidade só é usada na conexão. Proposta: esta spec grava o CEP e o endereço, e a spec da conexão escolhe o serviço de coordenadas (por exemplo, o CEP v2 da BrasilAPI). Não bloqueia nenhum `CA-N`.
- **CNPJ alfanumérico.** A Receita emite CNPJ com letras desde julho de 2026. Falta confirmar se a BrasilAPI já consulta esse formato; se não consultar, o CA-6 cobre (fica pendente). Bloqueia só a parte alfanumérica do CA-2.
- **Validade do link de confirmação.** O ADR-012 fixa 1 hora só para a recuperação de senha. Esta spec propõe 24 horas para a confirmação (CA-8).
- **Limites de tentativas.** 5 cadastros por hora e 10 consultas por minuto, por IP (CA-18 e CA-19), são valores iniciais; ajustáveis sem mudar a spec.
- **Endereço de retirada.** Esta spec supõe que o endereço de retirada (ADR-018) é o do cadastro. Se o doador puder informar outro endereço na oferta, a legenda do CA-20 muda.
- **Ordem entre a confirmação do e-mail e a análise.** A tela 1.5 diz que o cadastro segue para a análise depois da confirmação; a 1.3 diz que o acesso só é liberado com as duas coisas. Proposta: o admin só vê o cadastro na fila depois do e-mail confirmado (decisão da spec da HU #47). Não bloqueia nenhum `CA-N` desta spec.

## Pendências de outros times

- **Termos de uso e política de privacidade:** o texto está em `/termos` desde a #251, na versão `2026-12-10`, que é a gravada no aceite (CA-9). Antes dele, a versão gravada era `rascunho`.

---

Conferência antes de aprovar (ou rode a skill `revisar-spec`):

- [x] O campo **HU** aponta para a issue da história, e todo critério de aceite da HU está coberto por um `CA-N` (ou em "Fora de escopo", com o motivo)
- [x] Todo critério vira um teste automático sem interpretação
- [x] Há pelo menos um caso de erro (recusa, sem permissão, dado inválido) e um de borda (lista vazia, limite, fuso, tela estreita)
- [x] Todo endpoint ou integração citado existe no contrato, ou está em "Pendências de outros times"
- [x] "Fora de escopo" tem pelo menos um item
- [x] Nenhuma pergunta aberta bloqueia o `CA-1`

## Implementação

Branches `75-cadastrar-doador-pelo-cnpj` (contratos e api, PR #92) e `125-tela-de-cadastro-do-doador` (web). Testes da api em `apps/api/src/` e `apps/api/test/`; do web em `apps/web/src/modulos/doadores/`.

| Critério | Teste | Situação |
| -------- | ----- | -------- |
| CA-1 | `doadores.service.spec.ts`, `consulta-de-cnpj.spec.ts`, `PaginaCadastro.test.tsx` | ✅ |
| CA-2 | `doadores.test.ts` (contratos), e2e, `PaginaCadastro.test.tsx` (sem chamar a api) | ✅ |
| CA-3 | `doadores.service.spec.ts`, `PaginaCadastro.test.tsx` | ✅ |
| CA-4 | `doadores.service.spec.ts`, e2e (422), `PaginaCadastro.test.tsx` | ✅ |
| CA-5 | `doadores.service.spec.ts`, e2e (409), `PaginaCadastro.test.tsx` | ✅ |
| CA-6 | `consulta-de-cnpj.spec.ts`, `PaginaCadastro.test.tsx` (campos editáveis, obrigatórios e enviados) | ✅ |
| CA-7 | `doadores.service.spec.ts`, `PaginaCadastro.test.tsx` (tela 1.3) | ✅ |
| CA-8 | `doadores.service.spec.ts` | ✅ |
| CA-9 | `doadores.test.ts` (contratos), e2e (400), `PaginaCadastro.test.tsx` (botão desabilitado) | ✅ |
| CA-10 | `doadores.test.ts` (contratos), e2e (400), `PaginaCadastro.test.tsx` | ✅ |
| CA-11 | `doadores.service.spec.ts`, `PaginaCadastro.test.tsx` | ✅ |
| CA-12 | `doadores.service.spec.ts` | ✅ |
| CA-13 | `consulta-de-cnpj.spec.ts`, `doadores.service.spec.ts` | ✅ |
| CA-14 | `doadores.service.spec.ts`, `horario.test.ts`, `PaginaCadastro.test.tsx` (tela 1.4) | ✅ |
| CA-15 | `doadores.service.spec.ts` | ✅ |
| CA-16 | `doadores.service.spec.ts` | ✅ |
| CA-17 | `doadores.service.spec.ts` | ✅ |
| CA-18 | e2e, `PaginaCadastro.test.tsx` | ✅ |
| CA-19 | e2e, `PaginaCadastro.test.tsx` | ✅ |
| CA-20 | `PaginaCadastro.test.tsx` | ✅ |
| CA-21 | Verificação manual | 👁 |

**CA-21:** conferido no Chrome sem interface a 360 × 800, com o CNPJ consultado e as mensagens de erro dos campos na tela: uma coluna, `scrollWidth` igual à largura (360), sem rolagem horizontal.

O link dos termos (CA-9) abre `/termos`, com o texto dos termos de uso e da política de privacidade (#251); a versão gravada no aceite é a `VERSAO_DOS_TERMOS` de `compartilhado/termos.ts`. A escolha entre "Sou estabelecimento (doador)" e "Sou instituição (ONG)" da tela 1.2 entra com a HU #46: até lá, `/cadastro` é só o do doador.
