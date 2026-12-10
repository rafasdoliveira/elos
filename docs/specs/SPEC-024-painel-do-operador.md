# SPEC-024 · Operar os pedidos no painel do simulador

- **Situação:** implementada
- **Dono:** @rafasdoliveira
- **Autor:** @daniazevedo7
- **Aprovada por:** @daniazevedo7, 2026-12-09
- **Data:** 2026-12-09
- **HU:** #60
- **Issue:** #217
- **Tipo:** feat
- **Área:** `apps/simulador-entregas` (painel do operador em React e rotas `/operador/*` no servidor), `packages/contratos` (`simulador-entregas.ts`)
- **Origem:** HU #60, terceira parte da divisão de 2026-12-09 (comentário na HU), dividida em 2026-12-09 em duas specs: esta (entrar, pedidos, controles e avisos) e a da configuração (tela 6.4). Decisões do dono de 2026-12-09: reenvio do aviso esgotado no painel; URL e segredo do webhook só como leitura, na spec da configuração.
- **ADRs relacionados:** ADR-022, ADR-012, ADR-014, ADR-008, ADR-034

## Problema

O simulador já recebe pedidos, avança a situação e avisa o serviço de entregas por webhook (SPEC-017 e SPEC-023), mas só por API e pelo relógio. Para demonstrar o fluxo de entrega, quem apresenta precisa esperar os tempos e não consegue provocar uma falta de entregador ou um cancelamento na hora, nem mostrar o que foi avisado ao Elos. O ADR-022 escolheu o simulador com painel justamente por isso, e as telas 6.1 a 6.3 do protótipo (`docs/prototipo.md`) já estão desenhadas.

## Quem usa

- **Operador da simulação:** uma pessoa da equipe, com o único usuário de operador do ambiente (ADR-022). Usa no computador, em demonstrações e testes, no `elos-simulador-homolog.amorlin.dev` e no `elos-simulador.amorlin.dev` (ADR-034).
- Instituição e doador não usam o painel e não veem nada dele.

## Contratos e integrações

As rotas nascem com esta spec, no servidor do simulador, ao lado da API do provedor. Os schemas ficam em `packages/contratos/src/simulador-entregas.ts`. As rotas `/operador/*` pedem a sessão do operador, nunca a chave de API, e a API do provedor (`/cotacoes`, `/pedidos`) continua só com a chave de API e só na rede interna (ADR-022).

| Método | Caminho                                     | Uso                                                        |
| ------ | ------------------------------------------- | ---------------------------------------------------------- |
| POST   | `/operador/sessao`                          | Entrar com usuário e senha                                 |
| GET    | `/operador/sessao`                          | Saber se há sessão                                         |
| DELETE | `/operador/sessao`                          | Sair                                                       |
| GET    | `/operador/pedidos`                         | Lista de pedidos e as métricas da tela 6.1                 |
| GET    | `/operador/pedidos/{id}`                    | Detalhe do pedido, com os pontos, o histórico e os avisos  |
| POST   | `/operador/pedidos/{id}/avanco`             | Passa o pedido para a próxima situação                     |
| POST   | `/operador/pedidos/{id}/sem-entregador`     | Simula a falta de entregador                               |
| POST   | `/operador/pedidos/{id}/cancelamento`       | Simula o cancelamento pelo entregador (tela 6.3)           |
| POST   | `/operador/avisos/{id}/reenvio`             | Volta a enviar um aviso esgotado                           |

**Operador:** usuário em `SIMULADOR_OPERADOR_USUARIO` e hash argon2id da senha em `SIMULADOR_OPERADOR_SENHA_HASH` (ADR-022). **Sessão:** cookie `httpOnly`, `Secure` fora do ambiente local, `SameSite=Strict`, válido por 8 horas, como o ADR-012 manda para a api.

**Rótulos das situações:** "Recebido", "Entregador designado", "Coletado", "A caminho da entrega", "Entregue", "Sem entregador" e "Cancelado". **Rótulos do aviso:** "Entregue", "Pendente" e "Esgotado". Datas e horas no fuso de Fortaleza (`America/Fortaleza`).

## Critérios de aceite

### Entrar e sair

- **CA-1** · Dado o usuário e a senha do operador, quando ele entra pela tela de login, então o servidor responde 200 com o cookie da sessão e o painel abre na lista de pedidos.
- **CA-2** · Dado um usuário ou uma senha errados, quando alguém tenta entrar, então o servidor responde 401 e a tela mostra "Usuário ou senha incorretos.", sem dizer qual dos dois errou.
- **CA-3** · Dado 10 tentativas de login do mesmo IP em 15 minutos, quando chega a 11ª, então o servidor responde 429 e a tela mostra "Muitas tentativas. Tente de novo em alguns minutos." (ADR-012).
- **CA-4** · Dado uma chamada a qualquer rota `/operador/*` além do login sem sessão, com sessão vencida ou só com a chave de API do provedor, quando ela chega, então o servidor responde 401.
- **CA-5** · Dado o painel aberto sem sessão ou com a sessão vencida, quando ele carrega uma tela, então leva à tela de login.
- **CA-6** · Dado o operador com sessão, quando ele clica em "Sair", então o cookie é apagado e a próxima chamada `/operador/*` responde 401.
- **CA-7** · Dado uma chamada que altera dados em `/operador/*` com o cabeçalho `Origin` de outro endereço que não o do painel, quando ela chega, então o servidor responde 403 e nada muda (ADR-012).
- **CA-8** · Dado o simulador sem `SIMULADOR_OPERADOR_USUARIO` ou sem `SIMULADOR_OPERADOR_SENHA_HASH`, ou com um hash que não é argon2id, quando ele sobe, então ele não sobe e o erro diz "Configure SIMULADOR_OPERADOR_USUARIO e SIMULADOR_OPERADOR_SENHA_HASH (argon2id).".

### Pedidos (tela 6.1)

- **CA-9** · Dado pedidos no banco, quando o operador abre a lista, então vê os pedidos do mais novo para o mais antigo, cada um com o código (`ENT-XXXX`), a situação pelo rótulo, o veículo, o valor em reais, o momento em que foi recebido e o da última mudança, sem nome, CNPJ, endereço nem contato.
- **CA-10** · Dado pedidos em várias situações, quando o operador abre a lista, então os cartões mostram "Em andamento" (fora das situações finais), "Entregues", "Com falha" (sem entregador ou cancelados) e "Avisos esgotados" (avisos ao serviço de entregas que pararam de tentar), com a contagem de todos os pedidos guardados.
- **CA-11** · Dado mais de 50 pedidos, quando o operador abre a lista, então vê os 50 mais novos e o botão "Mostrar mais", que traz os 50 seguintes.
- **CA-12** · Dado nenhum pedido no banco, quando o operador abre a lista, então vê "Nenhum pedido recebido ainda." e os quatro cartões com 0.

### Pedido (tela 6.2)

- **CA-13** · Dado um pedido, quando o operador o abre, então vê os pontos como "Coleta" e "Entrega", cada um com endereço, CEP e contato, sem nome nem CNPJ (ADR-022), os itens (volumes, peso e volume), o veículo, a distância, o valor e o histórico de situações com o momento de cada uma.
- **CA-14** · Dado um pedido cujos endereços e contatos já foram apagados pela limpeza de 30 dias (SPEC-017), quando o operador o abre, então cada ponto mostra "Apagado 30 dias depois do fim do pedido." no lugar do endereço e do contato.
- **CA-15** · Dado um código que não existe, quando o operador abre `/operador/pedidos/{id}`, então o servidor responde 404 com "Pedido não encontrado." e a tela mostra a mesma mensagem com o link "Voltar aos pedidos".

### Controles da simulação (telas 6.2 e 6.3)

- **CA-16** · Dado um pedido em `recebido`, `entregador-designado`, `coletado` ou `a-caminho-da-entrega`, quando o operador clica em "Avançar situação", então o pedido passa para a seguinte (`entregador-designado`, `coletado`, `a-caminho-da-entrega` ou `entregue`), a mudança entra no histórico e gera o aviso ao serviço de entregas como na SPEC-023; com o modo manual ligado ou desligado.
- **CA-17** · Dado um pedido em `recebido`, quando o operador clica em "Simular sem entregador", então o pedido passa a `sem-entregador`, com o histórico e o aviso como no CA-16.
- **CA-18** · Dado um pedido em `entregador-designado`, quando o operador clica em "Simular cancelamento" e confirma no diálogo "Cancelar o pedido ENT-XXXX? O serviço de entregas será avisado do cancelamento pelo entregador.", então o pedido passa a `cancelado` com `motivoDoCancelamento: 'entregador'`, com o histórico e o aviso como no CA-16. Fechar o diálogo em "Voltar" não muda nada.
- **CA-19** · Dado um pedido, quando o operador o abre, então só aparecem os controles que valem para a situação dele: "Avançar situação" nas quatro do CA-16, "Simular sem entregador" só em `recebido`, "Simular cancelamento" só em `entregador-designado`; num pedido em situação final, nenhum controle, e o texto "Este pedido já terminou.".
- **CA-20** · Dado um controle chamado numa situação em que não vale (por exemplo, o pedido mudou pelo relógio depois que a tela abriu), quando a chamada chega, então o servidor responde 409 com "A situação do pedido mudou. Atualize a página.", nada muda, e a tela mostra a mensagem e a situação atual.

### Avisos ao serviço de entregas (tela 6.2)

- **CA-21** · Dado um pedido com avisos, quando o operador o abre, então vê cada aviso com a situação avisada, o momento, o estado pelo rótulo ("Entregue", "Pendente" ou "Esgotado"), a próxima tentativa quando houver, e cada tentativa com o número, o momento e o status da resposta, ou "Sem resposta".
- **CA-22** · Dado um aviso esgotado, quando o operador clica em "Reenviar", então o aviso volta a "Pendente" com a próxima tentativa na hora, segue as novas tentativas da SPEC-023 com as 24 horas contadas a partir do reenvio, mantém o mesmo `id` (o serviço de entregas ignora se já o tinha) e as tentativas antigas continuam no histórico.
- **CA-23** · Dado um aviso entregue ou pendente, quando o operador abre o pedido, então ele não tem o botão "Reenviar"; e a chamada de reenvio para esse aviso responde 409 com "Só o aviso esgotado pode ser reenviado.".

### Registro

- **CA-24** · Dado qualquer entrada, recusa de login, controle ou reenvio, quando o log é gravado, então ele registra `operador.entrou`, `operador.recusado`, `operador.saiu`, `operador.avancou`, `operador.sem-entregador`, `operador.cancelou` ou `operador.reenviou`, com o id do pedido quando houver, sem o usuário digitado, a senha, o cookie, endereço ou contato (ADR-014).

## Fora de escopo

- A tela de configuração (6.4): tarifas por veículo, tempos, falhas automáticas, modo manual e a URL do webhook e o segredo só como leitura. Fica para a próxima spec da HU #60, que fecha a HU.
- Mais de um operador, perfis de operador e troca de senha pelo painel (HU #60, fora do escopo).
- Busca e filtro na lista de pedidos.
- Layout para celular: o painel é uma ferramenta de demonstração no computador, como no protótipo, que só tem as telas de 1440 px.
- Plataforma de entrega real (ADR-018, ADR-022).

## Riscos e perguntas

- **Usuário pelo ambiente** (ADR-022): trocar a senha do operador exige trocar a variável e reiniciar o simulador. Aceito para um único operador.
- **Controles com o modo automático ligado** (CA-16): o relógio e o operador podem mudar o mesmo pedido ao mesmo tempo; quem chegar depois recebe o 409 do CA-20, e nada se desfaz.

## Pendências de outros times

- **Borda e domínios** (@rafasdoliveira, @AMorlin): `elos-simulador-homolog.amorlin.dev` e `elos-simulador.amorlin.dev` (ADR-034) precisam chegar ao painel pelo nginx e pelo Cloudflare Tunnel, encaminhando só o painel e as rotas `/operador/*`, nunca `/cotacoes` e `/pedidos` (ADR-022). Hoje a borda (`infra/terraform/base/borda.conf.tftpl`) não tem o simulador.
- **Credenciais por ambiente** (@rafasdoliveira): `SIMULADOR_OPERADOR_USUARIO` e `SIMULADOR_OPERADOR_SENHA_HASH` no Terraform dos dois ambientes, com a senha guardada onde a equipe consiga usá-la na apresentação. A implementação entrega as variáveis no `.env.example` e no compose, com valor só local.

---

Conferência antes de aprovar (ou rode a skill `revisar-spec`):

- [x] O campo **HU** aponta para a issue da história, e todo critério de aceite da HU está coberto por um `CA-N` (ou em "Fora de escopo", com o motivo)
- [x] Todo critério vira um teste automático sem interpretação
- [x] Há pelo menos um caso de erro (recusa, sem permissão, dado inválido) e um de borda (lista vazia, limite, fuso, tela estreita)
- [x] Todo endpoint ou integração citado existe no contrato, ou está em "Pendências de outros times"
- [x] "Fora de escopo" tem pelo menos um item
- [x] Nenhuma pergunta aberta bloqueia o `CA-1`

## Implementação

Branch `217-operar-os-pedidos-no-painel-do-simulador`. Os testes do servidor (`apps/simulador-entregas/test/operador.e2e-spec.ts`, `test/painel-estatico.e2e-spec.ts` e `src/modulos/operador/sessao.service.spec.ts`) vieram antes do código; os das telas (`apps/simulador-entregas/painel/src/modulos/`) foram escritos junto com elas.

| Critério | Teste | Situação |
| -------- | ----- | -------- |
| CA-1 | `operador.e2e-spec.ts`; `painel-estatico.e2e-spec.ts`; `sessao/sessao.test.tsx` | ✅ |
| CA-2 | `operador.e2e-spec.ts`; `sessao/sessao.test.tsx`; contratos | ✅ |
| CA-3 | `operador.e2e-spec.ts`; `sessao/sessao.test.tsx` | ✅ |
| CA-4 | `operador.e2e-spec.ts`; `painel-estatico.e2e-spec.ts` | ✅ |
| CA-5 | `sessao/sessao.test.tsx` | ✅ |
| CA-6 | `operador.e2e-spec.ts`; `sessao/sessao.test.tsx` | ✅ |
| CA-7 | `operador.e2e-spec.ts` | ✅ |
| CA-8 | `sessao.service.spec.ts` | ✅ |
| CA-9 | `operador.e2e-spec.ts`; `pedidos/PaginaPedidos.test.tsx` | ✅ |
| CA-10 | `operador.e2e-spec.ts`; `pedidos/PaginaPedidos.test.tsx` | ✅ |
| CA-11 | `operador.e2e-spec.ts`; `pedidos/PaginaPedidos.test.tsx` | ✅ |
| CA-12 | `operador.e2e-spec.ts`; `pedidos/PaginaPedidos.test.tsx` | ✅ |
| CA-13 | `operador.e2e-spec.ts`; `pedidos/PaginaPedido.test.tsx`; contratos | ✅ |
| CA-14 | `operador.e2e-spec.ts`; `pedidos/PaginaPedido.test.tsx` | ✅ |
| CA-15 | `operador.e2e-spec.ts`; `pedidos/PaginaPedido.test.tsx` | ✅ |
| CA-16 | `operador.e2e-spec.ts`; `pedidos/PaginaPedido.test.tsx` | ✅ |
| CA-17 | `operador.e2e-spec.ts`; `pedidos/PaginaPedido.test.tsx` | ✅ |
| CA-18 | `operador.e2e-spec.ts`; `pedidos/PaginaPedido.test.tsx` | ✅ |
| CA-19 | `pedidos/situacao.test.ts`; `pedidos/PaginaPedido.test.tsx` | ✅ |
| CA-20 | `operador.e2e-spec.ts`; `pedidos/PaginaPedido.test.tsx` | ✅ |
| CA-21 | `operador.e2e-spec.ts`; `pedidos/PaginaPedido.test.tsx` | ✅ |
| CA-22 | `operador.e2e-spec.ts`; `pedidos/PaginaPedido.test.tsx` | ✅ |
| CA-23 | `operador.e2e-spec.ts`; `pedidos/PaginaPedido.test.tsx` | ✅ |
| CA-24 | `operador.e2e-spec.ts` | ✅ |

Conferido também no `pnpm completo`, pela borda local em `http://localhost:8081`: a raiz leva a `/painel/`, a API do provedor responde 404 nessa porta, o login com a senha local funciona e a chamada com `Origin` de outro endereço responde 403. O painel nos servidores depende das "Pendências de outros times".

