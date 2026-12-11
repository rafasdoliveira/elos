# SPEC-030 · Refazer a página inicial

- **Situação:** implementada
- **Dono:** @rafasdoliveira
- **Autor:** @rafasdoliveira
- **Aprovada por:** @rafasdoliveira, 2026-12-11
- **Data:** 2026-12-11
- **HU:** #280
- **Issue:** #282
- **Tipo:** feat
- **Área:** web (`apps/web`): página inicial (`/`), página nova `/por-tras-do-elos` e imagem da prévia do link
- **Origem:** conversa com @rafasdoliveira, 2026-12-11; visual escolhido em [imagens/SPEC-030-pagina-inicial.png](imagens/SPEC-030-pagina-inicial.png)
- **ADRs relacionados:** ADR-008, ADR-013, ADR-018, ADR-019, ADR-020, ADR-021, ADR-028

## Problema

A página inicial da SPEC-029 explica a ideia do Elos, mas o dono a achou genérica, com "cara de IA". Ela fala do mesmo jeito com quem doa e com quem recebe, não mostra o produto e não responde às dúvidas de quem está decidindo se cadastrar.

## Quem usa

- **Visitante** (sem conta), no celular ou no computador: responsável por um estabelecimento ou por uma instituição, decidindo se se cadastra.
- **Banca e interessados no projeto**, que querem ver a engenharia por trás dele.

## Contratos e integrações

Nenhum endpoint novo.

| Método | Caminho            | Uso                                                              |
| ------ | ------------------ | ---------------------------------------------------------------- |
| GET    | `/api/auth/sessao` | Saber se quem abriu `/` já entrou (SPEC-002)                     |
| GET    | `/api/impacto`     | Totais da plataforma, com a agregação mínima (SPEC-014, ADR-028) |

### O que muda na SPEC-029

| SPEC-029                                                    | Agora                                                       |
| ----------------------------------------------------------- | ----------------------------------------------------------- |
| CA-1 (textos da abertura), CA-10 a CA-14, CA-16             | Substituídos por esta spec                                  |
| CA-18 (imagem da prévia)                                    | Textos iguais; a imagem passa a ter o visual novo (CA-14)   |
| CA-2 a CA-9, CA-15, CA-17, CA-19 e CA-20                    | Continuam valendo, na página nova                           |

### Dúvidas

| Pergunta                         | Resposta                                                                                                                                                         |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Quem pode participar?            | Estabelecimentos e instituições sociais sem fins lucrativos, com CNPJ ativo. A equipe do Elos aprova cada cadastro antes do primeiro uso.                        |
| Posso escolher para quem doar?   | Não. A plataforma conecta por prioridade, urgência, proximidade e equidade, para a doação não depender de quem é mais conhecido.                                 |
| Quem paga a entrega?             | A instituição, que também pode buscar a doação no local. Nesta versão, a entrega é simulada.                                                                     |
| E se a instituição recusar?      | A doação volta a procurar uma instituição, e quem doou não fica sabendo quem recusou.                                                                            |

## Critérios de aceite

**Abertura**

- **CA-1** · Dado uma pessoa sem sessão, quando ela abre `/`, então vê o título "O que sobra aí faz falta em outro lugar.", o texto "O Elos conecta estabelecimentos que têm o que doar a instituições sociais que precisam, com distribuição justa e sem que um saiba quem é o outro." e os botões "Quero doar" e "Sou uma instituição".
- **CA-2** · Dado a abertura, quando a pessoa a vê, então encontra a ilustração de uma mesma doação em duas telas, "Quem doa vê" e "Quem recebe vê", sem nome, CNPJ, endereço nem distância em km; e o leitor de tela lê a ilustração como uma imagem só, com a descrição "A mesma doação na tela do doador e na tela da instituição, sem o nome de nenhum dos dois".
- **CA-3** · Dado o topo da página no computador, quando a pessoa clica em "Para quem doa", "Para instituições" ou "Dúvidas", então a página vai à seção correspondente; e "Cadastrar" leva a `/cadastro`.
- **CA-4** · Dado a faixa "O que circula no Elos", quando a pessoa a vê, então encontra "Alimentos", "Produtos de higiene", "Materiais de limpeza" e "Outros".

**Seções**

- **CA-5** · Dado a página, quando a pessoa a percorre, então encontra, nesta ordem, os títulos "Doe sem precisar procurar quem recebe", "Receba pelo que precisa, não por ser conhecida", "Ninguém fica devendo favor a ninguém.", "Antes de se cadastrar" e "Tem algo para doar, ou precisa de algo?".
- **CA-6** · Dado a seção "Doe sem precisar procurar quem recebe", quando a pessoa a vê, então encontra "Publique o que tem", "O Elos procura a instituição" e "Entregue com um código", e o botão "Quero doar", que leva a `/cadastro?tipo=doador`.
- **CA-7** · Dado a seção "Receba pelo que precisa, não por ser conhecida", quando a pessoa a vê, então encontra "Diga do que precisa", "Receba propostas" e "Combine como chega", e o botão "Sou uma instituição", que leva a `/cadastro?tipo=instituicao`.
- **CA-8** · Dado a seção "Ninguém fica devendo favor a ninguém.", quando a pessoa a vê, então lê "Doador e instituição não conhecem a identidade um do outro. As mensagens entre eles passam pelo Elos, que bloqueia telefone, e-mail, CNPJ e links." e "Na retirada, a instituição vê só o endereço de busca, até a retirada terminar.".
- **CA-9** · Dado a seção "Antes de se cadastrar", quando a página abre, então as quatro perguntas da tabela "Dúvidas" aparecem, só com a primeira resposta aberta; e clicar numa pergunta, ou usar Enter ou espaço com o foco nela, abre ou fecha a resposta.

**Impacto**

- **CA-10** · Dado `/api/impacto` com o total liberado, quando a pessoa abre a página, então a seção "O que já passou pelo Elos" aparece entre "Ninguém fica devendo favor a ninguém." e "Antes de se cadastrar", com as doações concluídas, as instituições atendidas e os doadores ativos desde o início. Em formação ou com falha, vale o CA-17 da SPEC-029: a seção não aparece.

**Rodapé e engenharia**

- **CA-11** · Dado o rodapé, quando a pessoa o vê, então encontra "Elos", "Conectamos quem tem a quem precisa." e três grupos de links:
  - "Participe": "Quero doar" (`/cadastro?tipo=doador`), "Sou uma instituição" (`/cadastro?tipo=instituicao`) e "Entrar" (`/entrar`);
  - "Conheça": "Para quem doa", "Para instituições" e "Dúvidas", que levam às seções;
  - "O projeto": "Por trás do Elos" (`/por-tras-do-elos`), "Código no GitHub" (`https://github.com/rafasdoliveira/elos`, em outra aba) e "Termos e privacidade" (`/termos`).
- **CA-12** · Dado o fim do rodapé, quando a pessoa o vê, então lê, centralizado e em letra menor que a dos links, "Projeto acadêmico da pós-graduação em Engenharia de Software com foco em DevOps da Unifor.".
- **CA-13** · Dado qualquer pessoa, com ou sem sessão, quando ela abre `/por-tras-do-elos`, então vê o título "Por trás do Elos", os cinco itens do CA-14 da SPEC-029, um link "Código no GitHub" e um link "Voltar ao início" (`/`).

**Prévia e bordas**

- **CA-14** · Dado o link do Elos colado num aplicativo de mensagens, quando a prévia aparece, então a imagem, de 1200 × 630 px, tem as cores e o laço da página nova.
- **CA-15** · Dado uma tela de 360 px de largura, quando a pessoa abre a página, então o topo mostra só "Elos" e "Entrar", as duas telas da abertura ficam uma embaixo da outra, o rodapé fica em duas colunas e não há rolagem horizontal.

## Fora de escopo

- **Fotos reais e depoimentos:** fotos dependem de autorização de quem aparece; depoimentos contrariam o anonimato (ADR-008).
- **Mudar a aparência do app** (painéis, entrar e cadastro): a identidade nova é só das páginas de apresentação.
- **Tema escuro, outros idiomas, formulário de contato e métricas de visita**, como na SPEC-029.

## Riscos e perguntas

- **Letra nova.** O visual usa a Schibsted Grotesk. Ela entraria como dependência do web (`@fontsource-variable/schibsted-grotesk`), servida pelo próprio Elos, como a Inter hoje. A instalação pede confirmação do dono; sem ela, a página usa a Inter. Não bloqueia nenhum `CA-N`.
- **Ilustrações podem ficar velhas.** As telas da página são desenhos simplificados, com dados fictícios, e não mudam sozinhas quando o app mudar. Não bloqueia nenhum `CA-N`.
- **Textos da imagem.** Onde a imagem e os critérios divergirem, valem os critérios. Não bloqueia nenhum `CA-N`.

---

Conferência antes de aprovar (ou rode a skill `revisar-spec`):

- [x] O campo **HU** aponta para a issue da história, e todo critério de aceite da HU está coberto por um `CA-N` (ou em "Fora de escopo", com o motivo)
- [x] Todo critério vira um teste automático sem interpretação (menos o CA-14, o CA-15 e a aparência do CA-12, conferidos na tela)
- [x] Há pelo menos um caso de erro (recusa, sem permissão, dado inválido) e um de borda (lista vazia, limite, fuso, tela estreita)
- [x] Todo endpoint ou integração citado existe no contrato, ou está em "Pendências de outros times"
- [x] "Fora de escopo" tem pelo menos um item
- [x] Nenhuma pergunta aberta bloqueia o `CA-1`

## Implementação

Branch `282-refazer-a-pagina-inicial`. Testes em `apps/web/src/modulos/apresentacao/`.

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
| CA-12 | `apresentacao.test.tsx`; aparência conferida na tela | 👁 |
| CA-13 | `apresentacao.test.tsx` | ✅ |
| CA-14 | `previa.test.ts` (tamanho declarado); imagem conferida na tela | 👁 |
| CA-15 | conferido em 360 px: sem rolagem lateral | 👁 |

Notas:

- Conferido em 360, 768, 1024 e 1440 px, com e sem os números do impacto: nada passa da largura da tela, e todo link tem pelo menos 44 px de altura.
- A letra Schibsted Grotesk (licença OFL) é baixada só nas páginas de apresentação; as outras telas continuam com a Inter.
- Falta conferir na homologação: o foco visível pelo teclado e a prévia num aplicativo de mensagens.
