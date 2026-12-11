# SPEC-033 · Auditar uma conexão como administrador

- **Situação:** aprovada
- **Dono:** @rafasdoliveira
- **Autor:** @AMorlin
- **Aprovada por:** @AMorlin, 2026-12-11
- **Data:** 2026-12-11
- **HU:** #293
- **Issue:** —
- **Tipo:** feat
- **Área:** api (`administracao`), web (`admin`), `packages/contratos` (`administracao.ts`)
- **Origem:** HU #293, 2026-12-11; teste de 10/12/2026 com a oferta de farinha de trigo
- **ADRs relacionados:** ADR-008, ADR-018, ADR-019, ADR-028

## Problema

Quando uma oferta vai para uma necessidade que não parece a mais óbvia, o admin não consegue explicar a decisão: a pontuação e os componentes ficam gravados na proposta, mas não aparecem em nenhuma tela, e a ordem das instituições que recusaram ou deixaram o prazo vencer só existe no banco. No teste de 10/12/2026, a farinha de trigo foi para a necessidade de arroz e feijão do Projeto Semear, e não para a de farinha de outra instituição; a explicação era que a oferta foi proposta antes de a outra necessidade existir.

## Quem usa

- **Admin** (equipe do Elos), no computador; a tela não quebra no celular.
- Somente leitura: a auditoria explica a decisão, não a altera.

## Contratos e integrações

| Método | Caminho                | Uso                                                      |
| ------ | ---------------------- | -------------------------------------------------------- |
| GET    | `/admin/conexoes/{id}` | Novo, só admin: a auditoria completa de uma conexão      |

**Dados.** A tela lê `Proposta` (pontuação, componentes, pesos, prazos, chegada e situação da entrega), `Oferta`/`Doador`, `Necessidade`/`Instituicao`, `Mensagem`/`Denuncia`, `SituacaoDaEntrega` e `ValorConfirmado`. O admin vê razão social e CNPJ; nunca endereço, CEP, telefone, contato da entrega, valor da entrega ou qualquer dado de pagamento (ADR-018). Sem sessão, a api responde 401; com perfil diferente de admin, 403; id inexistente, 404 com "Conexão não encontrada.".

**Como a explicação é reconstruída.** Os quatro componentes e a pontuação saem da própria `Proposta`. A frase da prioridade usa a nota gravada (100 = alta, 60 = média, 20 = baixa), não a prioridade atual da necessidade, que pode ter sido editada depois. A urgência usa `Proposta.criadaEm` e `Oferta.validade`; a equidade usa `diasSemDoacao` e `aceitasEm30Dias`, também gravados. Os pesos são os do JSON `pesos` da proposta, nunca a configuração atual. A ordem das instituições anteriores sai das outras propostas da mesma oferta, em ordem de `criadaEm`, com situação `recusada` ou `expirada`.

## Critérios de aceite

**Resumo**

- **CA-1** · Dado um admin com sessão, quando abre `/admin/auditoria/conexoes/{id}`, então vê a oferta (produto, categoria e validade), o doador (razão social e CNPJ), a necessidade (descrição, categoria, prioridade, quantidade e atendido, unidade) e a instituição (razão social e CNPJ), além da situação da proposta, da data de criação, da resposta e do prazo; a resposta da api é 200.
- **CA-2** · Dado uma proposta aceita, quando a auditoria abre, então mostra a forma de chegada ("Entrega" ou "Retirada") e a situação atual; na entrega, mostra o histórico de situações com a hora; na retirada, mostra a hora da retirada quando ela terminou. Endereço, contato, telefone e valor da entrega não aparecem.

**Por que esta instituição**

- **CA-3** · Dado a auditoria, quando o admin lê a seção da pontuação, então encontra a pontuação total e os quatro componentes (Prioridade, Urgência, Proximidade e Equidade), cada um com a nota de 0 a 100 e a mesma frase que a instituição viu na proposta (SPEC-011).
- **CA-4** · Dado a auditoria, quando o admin lê os pesos, então encontra os quatro pesos que valiam no momento da proposta, com a frase "Pesos da configuração vigente no momento da proposta."; se a configuração mudou depois, os valores mostrados continuam sendo os gravados na proposta; sem pesos gravados, aparece "Pesos não registrados.".
- **CA-5** · Dado uma oferta que já passou por outras instituições, quando o admin abre a auditoria, então encontra a ordem das que recusaram ou deixaram o prazo vencer antes desta, com a razão social, a situação ("Recusou em ..." ou "Deixou vencer em ...") e a data e hora; sem nenhuma anterior, aparece "Nenhuma instituição recusou ou deixou vencer antes desta.".
- **CA-6** · Dado a seção da pontuação, quando o admin a lê, então não há ranking, média, comparação entre organizações nem sugestão de "melhor instituição"; a única ordem é a cronológica das propostas daquela oferta (ADR-028).

**Linha do tempo**

- **CA-7** · Dado a auditoria, quando o admin lê a linha do tempo, então encontra, em ordem cronológica e com data e hora em Fortaleza, os eventos que existiram: proposta criada, prazo, aceite, recusa, expiração, escolha da chegada, cada situação da entrega, retirada, devolução e valores confirmados; evento que não existiu não aparece.

**Conversa**

- **CA-8** · Dado uma conexão por retirada, quando o admin abre a conversa, então lê todas as mensagens, inclusive depois da retirada, com o autor ("Doador" ou "Instituição"), o texto e a hora; mensagem removida por denúncia procedente aparece com o texto original e o rótulo "Removida pela moderação"; sem mensagens, aparece "Esta conexão não tem conversa.".
- **CA-9** · Dado uma conexão por entrega, quando o admin abre a seção da conversa, então aparece "A conversa existe só nas conexões por retirada.".

**Acesso e visual**

- **CA-10** · Dado uma pessoa sem sessão ou com perfil de doador ou instituição, quando chama `/admin/conexoes/{id}`, então a api responde 401 sem sessão e 403 com outro perfil, sem devolver nenhum dado; no web, a rota leva a pessoa ao próprio painel; id inexistente responde 404 com "Conexão não encontrada.".
- **CA-11** · Dado a tela em 360, 768 e 1440 px, quando o admin a usa, então não há rolagem lateral; as seções usam `Secao`/cartões, cada situação usa `Situacao`, cada categoria usa `IconeDaCategoria`, carregando, vazio e erro usam `Carregando`, `Vazio` e `Recusa`, há um único `h1`, tudo funciona por teclado com foco visível e as cores saem dos tokens do tema (sem `#hex` ou cor da paleta do Tailwind). A revisão de acessibilidade e acabamento (#288) vale para esta tela: o título da aba, os alvos de toque e o restante do padrão dela são aplicados aqui, sem um padrão próprio.
- **CA-12** · Dado que a tela precisa de um padrão novo (por exemplo, uma linha do tempo ou um bloco de pontuação), quando ele é criado, então fica em `compartilhado/` e é aplicado também às telas de admin existentes (Aprovações, Administradores, Pontuação e Denúncias) no mesmo PR, para não haver dois padrões visuais no projeto.
- **CA-13** · Dado a auditoria carregando ou uma falha da api, quando a tela abre, então aparece `Carregando` ou a `Recusa` com a mensagem da api e o botão "Tentar de novo" (#287); o link "Voltar para as conexões" leva a `/admin/auditoria?aba=conexoes` com os filtros que estavam na URL.

## Fora de escopo

- Editar, cancelar ou trocar a instituição de uma conexão.
- Endereços, contatos, telefone, valor da entrega e dados de pagamento (ADR-018).
- Ranking ou comparação entre organizações (ADR-028).
- Exportar a auditoria e registrar quais telas cada admin consultou.
- Conversa de conexões por entrega, que não existe.

## Riscos e perguntas

- **Reconstrução das frases:** a urgência é calculada com a validade da oferta e a data da proposta; a prioridade usa a nota gravada, não a necessidade atual. Se a oferta ou a necessidade forem editadas depois, a explicação continua sendo a do momento da proposta.
- **Pesos antigos:** propostas gravadas antes da SPEC-021 podem não ter todos os pesos; nesse caso, a tela mostra "Pesos não registrados." e não inventa valores.
- **Rótulos de entrega e retirada:** a linha do tempo reutiliza os rótulos das telas das partes; se faltar um estado, ele entra no mapa compartilhado e é aplicado também nas telas das partes, não só no admin (CA-12).
- **Tela estreita:** a conferência em 360 px é manual; o jsdom não mede layout. Quando o comando de captura de telas da #278 existir, ele deve incluir `/admin/auditoria/conexoes/{id}`.
- **SPEC-031 em paralelo:** a spec da quantidade da doação (#290, PR #292) muda a proposta da instituição; esta spec lê a proposta como está e não altera aquele contrato.

---

Conferência antes de aprovar (ou rode a skill `revisar-spec`):

- [x] O campo **HU** aponta para a issue da história, e todo critério de aceite da HU está coberto por um `CA-N` (ou em "Fora de escopo", com o motivo)
- [x] Todo critério vira um teste automático sem interpretação
- [x] Há pelo menos um caso de erro (sem permissão, id inexistente, falha da api) e um de borda (sem mensagens, sem instituições anteriores, tela estreita)
- [x] Todo endpoint ou integração citado existe no contrato, ou está em "Pendências de outros times"
- [x] "Fora de escopo" tem pelo menos um item
- [x] Nenhuma pergunta aberta bloqueia o `CA-1`
