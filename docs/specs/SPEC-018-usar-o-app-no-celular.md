# SPEC-018 · Usar o app no celular, inclusive sem conexão

- **Situação:** implementada
- **Dono:** @rafasdoliveira
- **Autor:** @AMorlin
- **Aprovada por:** @AMorlin, 2026-12-09
- **Data:** 2026-12-09
- **HU:** #61
- **Issue:** #190
- **Tipo:** feat
- **Área:** web (`apps/web`): manifesto, service worker, dados guardados no aparelho e telas de propostas, necessidades, ofertas, retirada e mensagens
- **Origem:** HU #61; protótipo (#42), telas 5.1 (convite de instalação) e 5.9 (sem conexão)
- **ADRs relacionados:** ADR-008, ADR-012, ADR-013, ADR-018, ADR-029

## Problema

A instituição consulta propostas e faz a retirada fora da sede, pelo celular, onde o sinal falha. Hoje o Elos só abre pelo navegador e, sem conexão, as telas ficam em "Carregando…": a instituição não vê o prazo das propostas nem o código para mostrar ao doador na hora da retirada (SPEC-012). O ADR-029 decidiu o que pode ficar guardado no aparelho e por quanto tempo, e deixou para esta spec a forma de guardar.

## Quem usa

- **Responsável pela instituição** (perfil `instituicao`), no celular: propostas, necessidades e retirada.
- **Doador** (perfil `empresa`), no celular: ofertas e confirmação da retirada.
- O admin usa só a versão de computador (protótipo, seção 5); nada dele é guardado.

## Contratos e integrações

Nenhum endpoint novo: o app guarda respostas que já existem.

| Resposta guardada (ADR-029)                        | De onde vem                          | Perfil      |
| -------------------------------------------------- | ------------------------------------ | ----------- |
| Lista de propostas                                 | `GET /api/propostas`                 | instituição |
| Lista de necessidades                              | `GET /api/necessidades`              | instituição |
| Lista de ofertas                                   | `GET /api/ofertas`                   | doador      |
| Código e endereço da retirada em andamento         | `GET /api/propostas/:id` (só `codigoDeRetirada` e `enderecoDeRetirada`) | instituição |

**Como guarda:** no armazenamento local do navegador, com a hora em que cada resposta chegou; nunca no cache do service worker. O service worker guarda só os arquivos do app (HTML, JS, CSS, fonte, ícones) e não toca nas respostas de `/api`. Sem biblioteca: o service worker é um arquivo do próprio web, porque só serve o app sem conexão, e o que é guardado da api fica com o TanStack Query (ADR-013), que já faz as consultas.

## Critérios de aceite

- **CA-1** · Dado o web publicado, quando o navegador do celular lê o manifesto, então ele encontra o nome "Elos", os ícones de 192 e 512 px, a cor do tema `#008236`, a exibição `standalone` e um service worker registrado, que são as condições para o navegador oferecer a instalação.
- **CA-2** · Dado o celular sem o app instalado e o navegador oferecendo a instalação, quando a pessoa abre `/entrar`, então aparece o aviso "Instalar o Elos", com a frase "Abra pela tela inicial do celular.", e os botões "Instalar" (abre a instalação do navegador) e "Agora não" (esconde o aviso até a próxima visita).
- **CA-3** · Dado a instituição que abriu a lista de propostas com conexão às 09:41, quando ela abre a lista sem conexão, então vê as mesmas propostas e o aviso "Sem conexão. Mostrando dados de 09:41.".
- **CA-4** · Dado a instituição sem conexão, com a lista de necessidades guardada, e o doador sem conexão, com a lista de ofertas guardada, quando cada um abre a própria lista, então ela aparece com o mesmo aviso "Sem conexão. Mostrando dados de HH:MM.".
- **CA-5** · Dado a instituição com uma retirada em andamento, que abriu a proposta com conexão, quando ela abre a proposta sem conexão, então vê o código e o endereço de retirada guardados.
- **CA-6** · Dado uma tela com ação sem conexão (aceitar ou recusar proposta, confirmar retirada, enviar mensagem), quando o celular está sem conexão, então o botão da ação fica desativado e a tela mostra "Aceitar, recusar e enviar mensagens precisam de conexão. A resposta a uma proposta só vale quando chega ao servidor, dentro do prazo."; com a conexão de volta, o botão volta a funcionar.
- **CA-7** · Dado uma lista guardada há mais de 24 horas, quando a pessoa a abre sem conexão, então ela não aparece, e a tela mostra "Sem conexão e sem dados guardados nas últimas 24 horas.".
- **CA-8** · Dado o código e o endereço de retirada guardados, quando a proposta é aberta com conexão e a retirada já terminou (`retiradaEm` preenchido) ou a proposta não é mais da instituição (404), então o código e o endereço são apagados do aparelho.
- **CA-9** · Dado dados guardados no aparelho, quando a pessoa sai da conta, ou a api responde que a sessão terminou, então nada do que foi guardado continua no armazenamento do navegador.
- **CA-10** · Dado o uso do app com conexão, quando se olha o armazenamento do navegador e o cache do service worker, então não há mensagens, dados de cadastro, token nem resposta de `/api`, só as respostas da tabela de "Contratos e integrações".
- **CA-11** · Dado uma versão nova publicada, quando a pessoa abre o app com conexão, então o service worker busca a página na rede antes do cache, e a versão nova aparece nessa abertura.

## Fora de escopo

- **Barra de abas no rodapé** do protótipo (5.x): no celular, a barra lateral da #178 já vira menu; a barra de abas fica para outra spec da mesma HU.
- **Leitura do QR code** pela câmera na confirmação da retirada (5.8): continua digitando o código (SPEC-012).
- **Notificação push** e aviso de propostas pelo app instalado: fora do ADR-026, como a HU já diz.
- **Aplicativo nas lojas** (Android e iOS).
- **Fila de ações para enviar depois:** recusada pelo ADR-029.

## Riscos e perguntas

- **Cache velho.** Service worker é fonte conhecida de versão velha presa no aparelho (ADR-029). O CA-11 cobre a página; os arquivos JS e CSS têm o hash no nome, então uma versão nova sempre pede arquivos novos.
- **iOS.** O Safari não mostra convite de instalação: lá a pessoa usa "Adicionar à Tela de Início". O CA-2 vale para os navegadores que oferecem a instalação; não bloqueia nenhum `CA-N`.
- **Testes sem conexão.** Os CA-3 a CA-9 são testados no Vitest, com o navegador marcado como sem conexão e a api falsa sem resposta; o CA-1 e o CA-11, pelo manifesto e pelo service worker no build, e conferidos à mão no celular na homologação.

## Pendências de outros times

- Nenhuma.

## Implementação

Branch `190-usar-o-app-no-celular`. Testes em `apps/web/src/`.

| Critério | Teste | Situação |
| -------- | ----- | -------- |
| CA-1 | `pwa.test.ts` (manifesto, ícones, link na página e registro); conferido no Chrome do perfil `completo`: service worker `activated` | ✅ |
| CA-2 | `compartilhado/paginas/ConviteDeInstalacao.test.tsx`; o convite apareceu no Chrome do perfil `completo` em 390 px | ✅ |
| CA-3 | `compartilhado/semConexao.test.tsx` (sem conexão e com sinal sem resposta da api); conferido no Chrome sem rede | ✅ |
| CA-4 | `semConexao.test.tsx` (necessidades e ofertas) | ✅ |
| CA-5 | `semConexao.test.tsx` | ✅ |
| CA-6 | `semConexao.test.tsx` (aceitar e recusar, a volta da conexão, enviar mensagem e confirmar retirada) | ✅ |
| CA-7 | `semConexao.test.tsx`; `compartilhado/guardados.test.ts` (o limite de 24 h) | ✅ |
| CA-8 | `semConexao.test.tsx` (retirada terminada e 404) | ✅ |
| CA-9 | `semConexao.test.tsx` (sair); `modulos/auth/sessao.test.tsx` (sessão terminada); `guardados.test.ts` | ✅ |
| CA-10 | `semConexao.test.tsx` (só a retirada, sem a mensagem); `pwa.test.ts` (o service worker não responde `/api`); no Chrome, o cache só tinha arquivos do app | ✅ |
| CA-11 | `pwa.test.ts` (a página vem da rede antes do cache) | ✅ |

Notas:

- O que a api respondeu fica no `localStorage`, com o prefixo `elos:`; o service worker não guarda nada de `/api`. A consulta continua no TanStack Query, e `useGuardadoSemConexao` guarda cada resposta e a devolve sem conexão.
- Os envios do TanStack Query passaram a falhar na hora sem conexão (`networkMode: 'always'`), em vez de ficar pausados para depois, que seria a fila de ações recusada pelo ADR-029.
- O TanStack Query começa sempre "conectado": o `main.tsx` lê o `navigator.onLine` ao abrir, e uma falha de rede (status 0) também conta como sem conexão.
- Sem conexão, a sessão não pode ser conferida: as áreas com sessão abrem só com o que está guardado no aparelho, e a api continua decidindo tudo quando a conexão volta.

---

Conferência antes de aprovar (ou rode a skill `revisar-spec`):

- [x] O campo **HU** aponta para a issue da história, e todo critério de aceite da HU está coberto por um `CA-N` (ou em "Fora de escopo", com o motivo)
- [x] Todo critério vira um teste automático sem interpretação
- [x] Há pelo menos um caso de erro (recusa, sem permissão, dado inválido) e um de borda (lista vazia, limite, fuso, tela estreita)
- [x] Todo endpoint ou integração citado existe no contrato, ou está em "Pendências de outros times"
- [x] "Fora de escopo" tem pelo menos um item
- [x] Nenhuma pergunta aberta bloqueia o `CA-1`
