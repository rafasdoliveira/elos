# SPEC-017 · Cotar, pedir e acompanhar entregas no provedor simulado

- **Situação:** implementada
- **Dono:** @rafasdoliveira
- **Autor:** @rafasdoliveira
- **Aprovada por:** @rafasdoliveira, 2026-12-09
- **Data:** 2026-12-09
- **HU:** #60
- **Issue:** #184
- **Tipo:** feat
- **Área:** app novo `apps/simulador-entregas` (servidor) e `packages/contratos/src/simulador-entregas.ts`
- **Origem:** HU #60, ADR-022 e protótipo (#42), telas 6.1, 6.2 e 6.4. Divisão da HU em três specs e regra da distância decididas com o dono em 2026-12-09
- **ADRs relacionados:** ADR-008, ADR-014, ADR-018, ADR-022, ADR-027

## Problema

O fluxo de entrega do Elos (HUs #54, #55 e #56) depende de uma plataforma de entrega que cote, aceite o pedido e avance a situação até entregar. O ADR-022 decidiu que essa plataforma é uma aplicação externa simulada, `apps/simulador-entregas`, chamada por HTTP como uma plataforma real seria. Ela ainda não existe: sem ela, o serviço de entregas não tem o que chamar, e nenhuma das três HUs de entrega pode começar. Esta é a primeira de três specs da HU #60. Ela cobre a API do provedor e o avanço da situação. Os webhooks ficam na segunda spec e o painel do operador na terceira.

## Quem usa

- **Serviço de entregas do Elos** (`apps/entregas`, planejado; ADR-018): o único cliente da API. Chama pela rede interna, com a chave de API do ambiente. Até ele existir, quem exercita a API são os testes e2e do simulador.
- **Operador da simulação:** não usa esta API diretamente. Os controles e a configuração chegam a ele pelo painel da terceira spec. Aqui a configuração tem só os valores iniciais.

## Contratos e integrações

Os endpoints nascem com esta spec, no servidor do simulador. Os schemas ficam em `packages/contratos/src/simulador-entregas.ts`, separados dos de `entregas.ts` (ADR-022). Toda chamada leva o cabeçalho `Authorization: Bearer <chave>`, com a chave da variável `SIMULADOR_CHAVE_DE_API`. Os erros saem no formato `respostaDeErro` dos contratos.

| Método | Caminho                          | Uso                                                         |
| ------ | -------------------------------- | ----------------------------------------------------------- |
| POST   | `/cotacoes`                      | Cotar uma entrega: veículo e os CEPs de coleta e de entrega |
| POST   | `/pedidos`                       | Pedir a entrega a partir de uma cotação válida              |
| GET    | `/pedidos/{id}`                  | Consultar a situação e o histórico de um pedido             |
| POST   | `/pedidos/{id}/cancelamento`     | Cancelar o pedido a pedido do cliente                       |

**Cotação:** o corpo é `{ veiculo: 'moto' | 'carro', coleta: { cep }, entrega: { cep } }`, com o CEP em 8 dígitos (com ou sem hífen). A resposta traz `id` (uuid), `veiculo`, `distanciaEmKm` (uma casa decimal), `valorEmCentavos`, `prazoEmMinutos` e `validaAte` (15 minutos depois da cotação).

**Distância (fictícia, decidida em 2026-12-09):** o simulador não geocodifica endereços. A distância sai dos dois CEPs, sempre a mesma para o mesmo par e igual nos dois sentidos:

- uma parte inteira pela quantidade de dígitos iguais no começo dos dois CEPs: 8 iguais → 1 km; 5 a 7 → 3 km; 4 → 6 km; 3 → 12 km; 2 → 25 km; 0 ou 1 → 50 km;
- mais uma casa decimal: a soma dos 16 dígitos dos dois CEPs, módulo 10, em décimos de km.

Exemplo: `60110-000` e `60115-150` têm 4 dígitos iguais no começo (6 km). A soma dos dígitos é 8 + 19 = 27, então o decimal é 0,7. O resultado é 6,7 km.

**Valor:** tarifa base + distância × tarifa por km do veículo. A conta é em centavos e décimos de km, e o resultado é arredondado ao centavo, com meio para cima. O prazo é o prazo médio do veículo. Valores iniciais da configuração, os mesmos da tela 6.4:

| Veículo | Tarifa base | Por km  | Prazo médio |
| ------- | ----------- | ------- | ----------- |
| Moto    | R$ 6,00     | R$ 1,22 | 40 min      |
| Carro   | R$ 12,00    | R$ 3,07 | 70 min      |

Tempos iniciais: designar o entregador, 2 min; até a coleta, 10 min; da coleta até a entrega, 30 min. Falhas iniciais: sem entregador, 10%; cancelamento pelo entregador, 5%. O modo manual começa desligado. O painel (terceira spec) altera esses valores. Nesta spec eles ficam no banco do simulador, com esses valores iniciais.

**Pedido:** o corpo é:

```
{ cotacao, referencia,
  coleta:  { endereco, cep, contato },
  entrega: { endereco, cep, contato },
  itens:   { volumes, pesoEmKg, volumeEmM3 } }
```

- `referencia` é o id opaco do serviço de entregas, com até 64 caracteres.
- `contato` é um telefone.
- O schema é estrito: campo fora do contrato é recusado. Assim nome, razão social, CNPJ ou id de conta não entram nem por engano (ADR-008, ADR-022).

A resposta, igual à do `GET /pedidos/{id}`, traz:

- `id` do pedido (`ENT-` e 4 caracteres do alfabeto da SPEC-012, sorteados com gerador criptográfico);
- `referencia`, `veiculo`, `distanciaEmKm`, `valorEmCentavos` e `situacao`;
- `motivoDoCancelamento`, `cliente` ou `entregador`, quando houver;
- `historico`: uma lista de `{ situacao, em }`, do mais antigo ao mais novo.

A resposta não traz endereço nem contato. Quem os tem é o serviço de entregas.

**Situações do pedido:** `recebido`, `entregador-designado`, `coletado`, `a-caminho-da-entrega` e `entregue`, no caminho feliz, mais as finais `sem-entregador` e `cancelado`. `entregue`, `sem-entregador` e `cancelado` são finais: o pedido não muda mais.

## Critérios de aceite

**Cotação**

- **CA-1** · Dado a configuração inicial, quando o cliente chama `POST /cotacoes` com `veiculo: 'carro'`, coleta `60110-000` e entrega `60115-150`, então a api responde 201 com `distanciaEmKm: 6.7`, `valorEmCentavos: 3257`, `prazoEmMinutos: 70` e `validaAte` 15 minutos depois de agora.
- **CA-2** · Dado o mesmo par de CEPs com `veiculo: 'moto'`, quando o cliente cota, então a resposta traz `valorEmCentavos: 1417` e `prazoEmMinutos: 40`.
- **CA-3** · Dado dois CEPs iguais (`60110-000` e `60110000`), quando o cliente cota, então `distanciaEmKm` é `1.6`. Dado os CEPs trocados de lugar no exemplo do CA-1, então a distância e o valor são os mesmos.
- **CA-4** · Dado um CEP que não tem 8 dígitos, ou um veículo fora de `moto` e `carro`, quando o cliente cota, então a api responde 400 com "Dados da cotação inválidos." e não grava nada.

**Pedido**

- **CA-5** · Dado uma cotação válida, quando o cliente chama `POST /pedidos` com essa cotação, com os mesmos CEPs dela, então a api responde 201 com o `id` no formato `ENT-XXXX`, `situacao: 'recebido'`, o veículo, a distância e o valor da cotação, e o `historico` com um item `recebido`.
- **CA-6** · Dado um pedido já criado com uma `referencia`, quando o cliente chama `POST /pedidos` de novo com a mesma `referencia`, então a api responde 200 com o mesmo pedido e não cria outro.
- **CA-7** · Dado uma cotação com `validaAte` no passado, quando o cliente pede com ela, então a api responde 409 com "Cotação vencida. Peça uma nova cotação.". Dado uma cotação que não existe, responde 404 com "Cotação não encontrada.".
- **CA-8** · Dado uma cotação válida, quando o cliente pede com um CEP de coleta ou de entrega diferente do cotado, então a api responde 422 com "Os CEPs não são os da cotação.".
- **CA-9** · Dado um corpo com um campo fora do contrato (por exemplo, `razaoSocial` ou `cnpj`), ou sem `endereco` ou `contato` num dos pontos, quando o cliente pede, então a api responde 400 com "Dados do pedido inválidos." e não grava nada.

**Consulta e cancelamento**

- **CA-10** · Dado um pedido, quando o cliente chama `GET /pedidos/{id}`, então a resposta traz a situação e o histórico, sem endereço nem contato. Dado um id que não existe, responde 404 com "Pedido não encontrado.".
- **CA-11** · Dado um pedido em `recebido` ou `entregador-designado`, quando o cliente chama `POST /pedidos/{id}/cancelamento`, então a api responde 200 com `situacao: 'cancelado'`, `motivoDoCancelamento: 'cliente'` e o item `cancelado` no histórico.
- **CA-12** · Dado um pedido em `coletado` ou depois, ou já em uma situação final, quando o cliente cancela, então a api responde 409 com "Este pedido não pode mais ser cancelado.".

**Avanço automático (modo manual desligado)**

- **CA-13** · Dado um pedido `recebido` e um sorteio sem falha, quando passam os 2 minutos de designar o entregador e a rodada de avanço roda, então o pedido passa a `entregador-designado`. Quando passam mais 10 minutos, passa a `coletado`. Um minuto depois, passa a `a-caminho-da-entrega`. Quando os 30 minutos desde a coleta se completam, passa a `entregue`. Cada mudança entra no histórico com a hora.
- **CA-14** · Dado a falha "sem entregador" em 100%, quando o tempo de designar vence, então o pedido passa a `sem-entregador` em vez de `entregador-designado`.
- **CA-15** · Dado a falha "cancelamento pelo entregador" em 100% e um pedido em `entregador-designado`, quando o tempo até a coleta vence, então o pedido passa a `cancelado` com `motivoDoCancelamento: 'entregador'` em vez de `coletado`.
- **CA-16** · Dado as duas falhas em 0%, quando os tempos vencem, então nenhum pedido falha. O sorteio de cada falha acontece uma vez por pedido, no momento em que ela poderia acontecer.
- **CA-17** · Dado o modo manual ligado, quando todos os tempos vencem, então o pedido continua na mesma situação, e nenhuma falha é sorteada.

**Acesso, dados e logs**

- **CA-18** · Dado uma chamada sem o cabeçalho `Authorization` ou com uma chave errada, quando ela chega a qualquer endpoint desta spec, então a api responde 401 com "Chave de API inválida." e não grava nada.
- **CA-19** · Dado um pedido que chegou a uma situação final há mais de 30 dias, quando a limpeza diária roda, então os endereços e contatos dele são apagados do banco. A situação, o valor e o histórico continuam.
- **CA-20** · Dado qualquer chamada, quando o simulador registra o log, então o log tem o `X-Trace-Id` recebido (ou um gerado) e o id do pedido, e não tem endereço, contato, CEP nem a chave de API (ADR-014).

## Fora de escopo

- **Webhooks de mudança de situação**, com assinatura HMAC, idempotência e novas tentativas (ADR-022): é a segunda spec da HU #60. Até lá, o cliente acompanha o pedido pelo `GET /pedidos/{id}`.
- **Painel do operador**: login, lista de pedidos, controles da simulação, histórico de webhooks e configuração (telas 6.1 a 6.4). É a terceira spec da HU #60. Os controles manuais (avançar a situação e provocar falha num pedido) entram nela.
- **Implantação do simulador** (container, Compose, Terraform, subdomínio, database `simulador_entregas`): vai numa issue `build` própria, ligada a esta HU.
- **O `ProvedorHttp` do `apps/entregas`** e o próprio microsserviço de entregas: ficam com a HU #54.
- **Recusar itens refrigerados ou acima do limite do carro:** a escolha do veículo e a regra de só retirada são do serviço de entregas (ADR-018, `modoDaEntrega`). O simulador só cobra pelo veículo pedido (ADR-022).
- **Distância real** por geocodificação ou rota.

## Riscos e perguntas

- **Distância fictícia** (decidido em 2026-12-09: derivada dos CEPs). Os valores ficam plausíveis para Fortaleza, mas não batem com mapa nenhum. Se a demonstração precisar de valores parecidos com os do protótipo (4,2 km), basta escolher CEPs de exemplo que deem essa distância. Não bloqueia nenhum `CA-N`.
- **Tempo de "a caminho da entrega"** (CA-13). O protótipo tem `coletado` e `a-caminho-da-entrega` como situações separadas, mas a tela 6.4 só tem três tempos. Por isso, `a-caminho-da-entrega` vem um minuto depois da coleta, e o tempo de "coleta até a entrega" conta a partir da coleta. É um valor fixo, ajustável sem mudar a spec.
- **Ordem com o serviço de entregas.** A API é testada sozinha, sem o `apps/entregas`. O contrato de `simulador-entregas.ts` é o que o `ProvedorHttp` vai consumir na HU #54, e mudar o contrato depois exige mudar as duas pontas.
- **Texto das telas.** Esta spec não tem tela. Os nomes das situações na interface ("Procurando entregador", "Coletando"…) ficam com a terceira spec.

---

Conferência antes de aprovar (ou rode a skill `revisar-spec`):

- [x] O campo **HU** aponta para a issue da história, e todo critério de aceite da HU está coberto por um `CA-N` (ou em "Fora de escopo", com o motivo)
- [x] Todo critério vira um teste automático sem interpretação
- [x] Há pelo menos um caso de erro (recusa, sem permissão, dado inválido) e um de borda (lista vazia, limite, fuso, tela estreita)
- [x] Todo endpoint ou integração citado existe no contrato, ou está em "Pendências de outros times"
- [x] "Fora de escopo" tem pelo menos um item
- [x] Nenhuma pergunta aberta bloqueia o `CA-1`

## Implementação

Branch `184-api-do-provedor-simulado`. Os e2e ficam em `apps/simulador-entregas/test/`; o `calculo.spec.ts`, em `src/modulos/cotacoes/`; e os testes dos contratos, em `packages/contratos/src/simulador-entregas.test.ts`.

| Critério | Teste | Situação |
| -------- | ----- | -------- |
| CA-1 | `calculo.spec.ts`; `cotacoes.e2e-spec.ts` | ✅ |
| CA-2 | `calculo.spec.ts`; `cotacoes.e2e-spec.ts` | ✅ |
| CA-3 | contratos; `calculo.spec.ts`; `cotacoes.e2e-spec.ts` | ✅ |
| CA-4 | contratos; `cotacoes.e2e-spec.ts` | ✅ |
| CA-5 | contratos; `pedidos.e2e-spec.ts` | ✅ |
| CA-6 | `pedidos.e2e-spec.ts` | ✅ |
| CA-7 | `pedidos.e2e-spec.ts` | ✅ |
| CA-8 | `pedidos.e2e-spec.ts` | ✅ |
| CA-9 | contratos; `pedidos.e2e-spec.ts` | ✅ |
| CA-10 | `pedidos.e2e-spec.ts` | ✅ |
| CA-11 | `pedidos.e2e-spec.ts` | ✅ |
| CA-12 | `pedidos.e2e-spec.ts` | ✅ |
| CA-13 | `avanco.e2e-spec.ts` | ✅ |
| CA-14 | `avanco.e2e-spec.ts` | ✅ |
| CA-15 | `avanco.e2e-spec.ts` | ✅ |
| CA-16 | `avanco.e2e-spec.ts` | ✅ |
| CA-17 | `avanco.e2e-spec.ts` | ✅ |
| CA-18 | `acesso-e-logs.e2e-spec.ts` | ✅ |
| CA-19 | `avanco.e2e-spec.ts` | ✅ |
| CA-20 | `acesso-e-logs.e2e-spec.ts` | ✅ |

- **Correção do exemplo da distância:** o CEP de entrega do exemplo e do CA-1 era `60115-160`, cujos dígitos somam 20, e não os 19 da conta. Passou a `60115-150`. A regra e os valores aprovados não mudaram.
- O CA-19 apaga também os CEPs da cotação, que fazem parte do endereço.
- O telefone de contato aceita de 10 a 13 dígitos, para um CNPJ não passar por contato.
