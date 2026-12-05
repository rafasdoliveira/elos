# ADR-022 · Simular a plataforma de entrega numa aplicação externa do monorepo, com painel do operador

- **Situação:** proposta
- **Data:** 2026-12-05
- **Decisores:** dono do projeto
- **Relacionadas:** #25, #27, ADR-008, ADR-010, ADR-012, ADR-014, ADR-018

## Contexto

O ADR-018 decidiu que a entrega é simulada, com o provedor simulado como uma implementação da interface `ProvedorDeEntrega` **dentro** do `apps/entregas`. Assim a integração com uma plataforma de entrega nunca é exercitada de verdade: não há chamada de rede ao provedor, nem webhook, nem assinatura, nem nova tentativa, nem falha de rede. O dono quer uma aplicação externa que faça o papel da plataforma (como Uber Direct ou 99Entrega), para que o `apps/entregas` fale com ela como falaria com uma plataforma real. O dono também quer acompanhar e provocar as situações da entrega ao vivo, para demonstrar o fluxo. O protótipo do painel está na seção 6 do Figma (`docs/prototipo.md`).

## Decisão

**Aplicação `apps/simulador-entregas`**

- App novo no monorepo, tratado como **sistema externo** ao Prato Cheio: não importa código de `apps/api` nem de `apps/entregas`, e eles não importam o dele. A única dependência compartilhada é `packages/contratos`.
- Duas partes, um container por ambiente:
  - **servidor** (NestJS, mesma stack do ADR-009): a API do provedor e o envio dos webhooks;
  - **painel** (React, Vite e shadcn/ui, com o tema do web): o painel do operador, servido como arquivos estáticos pelo servidor.
- Banco próprio: o database `simulador_entregas` no PostgreSQL do ambiente, com usuário e schema Prisma próprios. Nem a api nem o `apps/entregas` leem esse banco.

**Integração com o `apps/entregas`**

- O `apps/entregas` ganha a implementação `ProvedorHttp` da interface `ProvedorDeEntrega` (cotar, criar, cancelar, acompanhar), que chama o simulador por HTTP. Ela substitui o provedor simulado em memória do ADR-018. Trocar para uma plataforma real continua sendo escrever outra implementação, com novo ADR.
- O `apps/entregas` chama a API do simulador (`POST /cotacoes`, `POST /pedidos`, `POST /pedidos/:id/cancelamento`, `GET /pedidos/:id`) com uma chave de API por ambiente.
- O simulador avisa cada mudança de situação por **webhook** em `POST /provedor/eventos` do `apps/entregas`:
  - corpo assinado com HMAC-SHA256 e um segredo por ambiente (cabeçalhos `X-Assinatura` e `X-Timestamp`); o `apps/entregas` recusa assinatura inválida e evento com mais de 5 minutos;
  - cada evento tem um id; o `apps/entregas` ignora o id repetido (idempotência);
  - sem resposta 2xx, o simulador tenta de novo com intervalo crescente, por até 24 horas.
- As duas direções andam só pela **rede interna** do ambiente, nunca pelo nginx público. O trace id passa no `X-Trace-Id` (ADR-014).
- Os formatos das chamadas e dos eventos ficam em `packages/contratos/src/simulador-entregas.ts`, separados dos de `entregas.ts` (api ↔ entregas).

**Comportamento simulado**

- Continua o que o ADR-018 descreve: cotação pela tarifa do veículo e pela distância, situação que avança sozinha com tempos configuráveis, e falhas configuráveis (nenhum entregador disponível, cancelamento pelo entregador).
- O **modo manual** desliga o avanço automático: a situação só muda pelos controles do painel.
- A escolha do veículo continua no `apps/entregas` (ADR-018). O simulador só cobra pelo veículo pedido.

**Painel do operador**

- Telas: pedidos, detalhe do pedido com os controles da simulação e o histórico de webhooks, simulação de falhas, e configuração de tarifas, tempos e falhas.
- O nginx de cada ambiente expõe o painel num subdomínio próprio (`simulador.<dominio>` e `simulador.homolog.<dominio>`), só com login do operador:
  - usuário e senha vêm de variáveis de ambiente (senha com argon2id);
  - sessão em cookie httpOnly;
  - limite de tentativas no login, como no ADR-012.
- A API do provedor não passa pelo nginx: só o painel fica exposto.

**Dados e anonimato (ADR-008, ADR-018)**

- O simulador recebe o que uma plataforma real receberia, depois do aceite: endereços de coleta e de entrega, itens com peso e volume, e um contato de cada ponto. Nunca recebe nome, razão social, CNPJ ou identificador da conta do doador ou da instituição. O pedido leva só uma referência opaca do `apps/entregas`.
- O painel mostra os pontos como "Coleta" e "Entrega", sem nomes.
- Endereços e contatos são apagados do simulador 30 dias depois do fim do pedido. Ficam a situação, os valores e o histórico de eventos.
- Os logs seguem o ADR-014: nada de endereço, contato ou segredo no log.

**O que continua do ADR-018**

Tudo menos a seção "Provedor simulado": o microsserviço `apps/entregas` e o banco dele, a escolha do veículo, o custo pago pela instituição, a retirada combinada, a espera e as exceções ao anonimato. Quando este ADR for aceito, o ADR-018 ganha a nota "seção Provedor simulado substituída pelo ADR-022".

## Alternativas consideradas

- **Manter o provedor simulado dentro do `apps/entregas` (ADR-018):** menos um container, mas a integração (rede, assinatura, nova tentativa, idempotência) nunca é exercitada, e não há onde demonstrar o fluxo ao vivo.
- **Simulador em repositório separado:** isola mais, mas duplica pipeline, configuração e contratos num projeto de uma pessoa só. O isolamento que importa (sem código nem banco compartilhado) vale também dentro do monorepo.
- **Mock HTTP genérico (WireMock, Postman Mock Server):** responde às chamadas, mas não avança a situação sozinho, não envia webhook assinado nem tem painel para provocar falhas.
- **Sem painel, só API com tempos configuráveis:** mais simples, mas a demonstração depende de esperar os tempos e não permite provocar uma falha na hora.

## Consequências

- **Ganhamos:**
  - a integração com a plataforma de entrega é exercitada de ponta a ponta: rede, assinatura, nova tentativa e idempotência;
  - trocar o simulador por uma plataforma real fica restrito a uma implementação de `ProvedorDeEntrega`;
  - o fluxo pode ser demonstrado ao vivo, com as falhas provocadas pelo painel.
- **Pagamos:**
  - um app, um container, um database e um subdomínio a mais por ambiente;
  - um segredo de webhook e uma chave de API a mais por ambiente;
  - um login de operador fora do modelo de perfis do ADR-012;
  - testes e2e do `apps/entregas` que dependem do simulador no ar (ou de um dublê do contrato).
- **Rever quando:** houver contrato com uma plataforma real (o simulador passa a servir só aos testes e à homologação), ou o painel precisar de mais de um operador.
- **Regra no código:** `apps/simulador-entregas`, `packages/contratos/src/simulador-entregas.ts`, `ProvedorHttp` em `apps/entregas`, C1, C2 e implantação em `docs/arquitetura/`, seção "Estrutura" do `AGENTS.md`.
