# SPEC-029 · Apresentar o Elos na página inicial

- **Situação:** implementada
- **Dono:** @rafasdoliveira
- **Autor:** @rafasdoliveira
- **Aprovada por:** @rafasdoliveira, 2026-12-10
- **Data:** 2026-12-10
- **HU:** #264
- **Issue:** #266
- **Tipo:** feat
- **Área:** web (`apps/web`): página inicial (`/`), módulo novo `apresentacao`; `/cadastro` (tipo já escolhido) e `index.html` (prévia do link)
- **Origem:** conversa com @rafasdoliveira, 2026-12-10
- **ADRs relacionados:** ADR-008, ADR-013, ADR-018, ADR-020, ADR-028, ADR-029

## Problema

Quem chega ao Elos sem conta cai direto na tela de entrar, que pressupõe que a pessoa já conhece a plataforma. Um estabelecimento, uma instituição ou a banca do projeto não encontra, num lugar só, o que o Elos faz, como funciona e por que confiar nele. O link compartilhado em mensagens também aparece só como "Elos", sem descrição nem imagem.

## Quem usa

- **Visitante** (sem conta), no celular ou no computador: responsável por um estabelecimento ou por uma instituição, decidindo se se cadastra.
- **Banca e interessados no projeto**, que querem ver o produto e a engenharia por trás dele.

Quem já entrou na conta não vê esta página: continua indo direto ao próprio painel (SPEC-002).

## Contratos e integrações

Nenhum endpoint novo.

| Método | Caminho             | Uso                                                              |
| ------ | ------------------- | ---------------------------------------------------------------- |
| GET    | `/api/auth/sessao`  | Saber se quem abriu `/` já entrou (SPEC-002)                     |
| GET    | `/api/impacto`      | Totais da plataforma, com a agregação mínima (SPEC-014, ADR-028) |

## Critérios de aceite

**Quem vê a página**

- **CA-1** · Dado uma pessoa sem sessão, quando ela abre `/`, então continua em `/` e vê o título "Conectamos quem tem a quem precisa.", o texto "Doações de estabelecimentos para instituições sociais, com distribuição justa e anonimato entre as partes." e os botões "Quero doar" e "Sou uma instituição".
- **CA-2** · Dado uma pessoa com sessão de doador, instituição ou admin, quando ela abre `/`, então vai ao painel do seu perfil, sem ver a apresentação.
- **CA-3** · Dado o app instalado no celular (exibição `standalone`) e uma pessoa sem sessão, quando ela abre o app, então vai a `/entrar`, e não à apresentação.
- **CA-4** · Dado uma falha que não seja 401 ao buscar `/api/auth/sessao`, quando a pessoa abre `/` no navegador, então vê a apresentação, e não uma mensagem de erro.
- **CA-5** · Dado uma pessoa sem sessão, quando ela abre a área de um perfil (`/doador`, `/instituicao` ou `/admin`), então continua indo a `/entrar`.

**Caminhos a partir da página**

- **CA-6** · Dado a apresentação, quando a pessoa clica em "Quero doar", então vai a `/cadastro?tipo=doador`, com o tipo "doador" já escolhido.
- **CA-7** · Dado a apresentação, quando a pessoa clica em "Sou uma instituição", então vai a `/cadastro?tipo=instituicao`, com o tipo "instituição" já escolhido e a frente de atuação visível.
- **CA-8** · Dado `/cadastro` sem `tipo`, ou com um valor diferente de `doador` e `instituicao`, quando a tela abre, então o tipo escolhido é "doador", como hoje.
- **CA-9** · Dado o topo da apresentação, quando a pessoa clica em "Entrar", então vai a `/entrar`.
- **CA-10** · Dado o rodapé da apresentação, quando a pessoa o vê, então encontra o link "Termos de uso e privacidade" (`/termos`), o link "Código no GitHub" (`https://github.com/rafasdoliveira/elos`, em outra aba) e o texto "Projeto acadêmico da pós-graduação em Engenharia de Software com foco em DevOps da Unifor.".

**Conteúdo**

- **CA-11** · Dado a apresentação, quando a pessoa a percorre, então encontra, nesta ordem, as seções "O problema", "Como funciona", "O que nos diferencia" e "Por trás do Elos"; e "O problema" traz "Sobra de um lado, falta do outro. Comércios descartam produtos bons enquanto instituições precisam deles, e as doações costumam ir para as organizações mais conhecidas.".
- **CA-12** · Dado a seção "Como funciona", quando a pessoa a vê, então encontra quatro passos numerados: "A instituição diz do que precisa", "O doador informa o que tem", "O Elos conecta" e "A doação chega"; e o último traz "Por entrega ou por retirada combinada. Nesta versão, a entrega é simulada.".
- **CA-13** · Dado a seção "O que nos diferencia", quando a pessoa a vê, então encontra "Anonimato", com "Doador e instituição não conhecem a identidade um do outro.", e "Distribuição justa", com "A plataforma conecta por prioridade, urgência, proximidade e equidade.".
- **CA-14** · Dado a seção "Por trás do Elos", quando a pessoa a vê, então encontra:
  - "Serviços independentes": "Cada serviço tem o próprio banco e conversa com os outros só por HTTP.";
  - "Entrega contínua": "Toda mudança passa por testes antes de ser publicada.";
  - "Infraestrutura como código": "O servidor e os ambientes são descritos em Ansible e Terraform.";
  - "Segurança no caminho": "O Trivy procura vulnerabilidades no código e nas imagens.";
  - "Observabilidade": "Logs e métricas mostram o que acontece em cada requisição.".
- **CA-15** · Dado a apresentação inteira, quando se lê o texto, então ele não traz a palavra "medicamento", porque a categoria está bloqueada (ADR-020), e não cita nenhum doador ou instituição (ADR-008).

**Impacto**

- **CA-16** · Dado `/api/impacto` com o total liberado, quando a pessoa abre a apresentação, então a seção "Nosso impacto" aparece entre "O que nos diferencia" e "Por trás do Elos", com as doações concluídas, as instituições atendidas e os doadores ativos desde o início.
- **CA-17** · Dado o total `emFormacao`, ou uma falha ao buscar `/api/impacto`, quando a pessoa abre a apresentação, então a seção "Nosso impacto" não aparece e o resto da página continua igual.

**Prévia do link e bordas**

- **CA-18** · Dado o link do Elos colado num aplicativo de mensagens, quando ele lê o HTML sem rodar JavaScript, então encontra o título "Elos · Conectamos quem tem a quem precisa", a descrição do CA-1 e uma imagem de 1200 × 630 px, com endereço absoluto, nas tags `description`, `og:title`, `og:description`, `og:image` e `twitter:card`.
- **CA-19** · Dado uma tela de 360 px de largura, quando a pessoa abre a apresentação, então tudo fica em uma coluna, sem rolagem horizontal, com "Quero doar" e "Sou uma instituição" visíveis sem rolar numa tela de 640 px de altura.
- **CA-20** · Dado quem navega pelo teclado ou por leitor de tela, quando percorre a apresentação, então há um só título de nível 1, cada seção tem um título de nível 2 e todos os links e botões recebem foco visível.

## Fora de escopo

- **Formulário de contato e captação de e-mail:** traria dado pessoal novo.
- **Métricas de visita** e ferramentas de terceiros (cookies, Google Analytics).
- **Renderização no servidor e otimização para buscadores** além das tags do CA-18.
- **Outros idiomas e tema escuro.**
- **Depoimentos e logos de participantes:** contrariam o anonimato (ADR-008).
- **Mudanças na tela `/entrar`**, que continua como está.

## Riscos e perguntas

- **Muda uma regra da SPEC-002.** Hoje, sem sessão, `/` leva a `/entrar`; o CA-1 substitui isso. O teste "sem sessão, o início leva a /entrar sem aviso" (`sessao.test.tsx`) muda com esta spec, de propósito.
- **Nomes da equipe na página?** A seção "Por trás do Elos" não os cita até os quatro concordarem, porque a página é pública. Não bloqueia nenhum `CA-N`.
- **Tela no Figma.** A apresentação não está no protótipo. Proposta: implementar direto com os componentes e as cores de hoje, e conferir na homologação. Não bloqueia nenhum `CA-N`.
- **Prévia na homologação.** O HTML é o mesmo nos dois ambientes, então a imagem do CA-18 aponta para produção. Não bloqueia nenhum `CA-N`.
- **Peso do app.** O código da apresentação carrega só em `/`, para não pesar nos painéis.

---

Conferência antes de aprovar (ou rode a skill `revisar-spec`):

- [x] O campo **HU** aponta para a issue da história, e todo critério de aceite da HU está coberto por um `CA-N` (ou em "Fora de escopo", com o motivo)
- [x] Todo critério vira um teste automático sem interpretação (menos o CA-19, conferido na tela, como o CA-13 da SPEC-014)
- [x] Há pelo menos um caso de erro (recusa, sem permissão, dado inválido) e um de borda (lista vazia, limite, fuso, tela estreita)
- [x] Todo endpoint ou integração citado existe no contrato, ou está em "Pendências de outros times"
- [x] "Fora de escopo" tem pelo menos um item
- [x] Nenhuma pergunta aberta bloqueia o `CA-1`

## Implementação

Branch `266-apresentar-o-elos-na-pagina-inicial`. Testes em `apps/web/src/modulos/apresentacao/` e `apps/web/src/`.

| Critério | Teste | Situação |
| -------- | ----- | -------- |
| CA-1 | `apresentacao.test.tsx` | ✅ |
| CA-2 | `apresentacao.test.tsx` | ✅ |
| CA-3 | `apresentacao.test.tsx` | ✅ |
| CA-4 | `apresentacao.test.tsx` | ✅ |
| CA-5 | `apresentacao.test.tsx` | ✅ |
| CA-6 | `apresentacao.test.tsx` | ✅ |
| CA-7 | `apresentacao.test.tsx` | ✅ |
| CA-8 | `apresentacao.test.tsx` | ✅ |
| CA-9 | `apresentacao.test.tsx` | ✅ |
| CA-10 | `apresentacao.test.tsx` | ✅ |
| CA-11 | `apresentacao.test.tsx` | ✅ |
| CA-12 | `apresentacao.test.tsx` | ✅ |
| CA-13 | `apresentacao.test.tsx` | ✅ |
| CA-14 | `apresentacao.test.tsx` | ✅ |
| CA-15 | `apresentacao.test.tsx` | ✅ |
| CA-16 | `apresentacao.test.tsx` | ✅ |
| CA-17 | `apresentacao.test.tsx` | ✅ |
| CA-18 | `previa.test.ts` | ✅ |
| CA-19 | 👁 conferido no build, em 360 × 640 px: sem rolagem horizontal, botões até 462 px | 👁 |
| CA-20 | `apresentacao.test.tsx` (títulos); foco visível a conferir pelo teclado na homologação | 👁 |

Notas:

- O `Inicio` saiu do módulo `auth` para o `apresentacao`. A página carrega em arquivo próprio (cerca de 3 kB comprimidos).
- O título da aba continua "Elos"; o título do CA-18 vai no `og:title`, que é o que as prévias leem.
