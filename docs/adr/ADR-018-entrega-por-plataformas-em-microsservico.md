# ADR-018 · Entregar as doações por plataformas de entrega, num microsserviço de entregas

- **Situação:** proposta
- **Data:** 2026-12-05
- **Decisores:** dono do projeto
- **Relacionadas:** #23, ADR-008, ADR-009, ADR-010, ADR-014, ADR-019

## Contexto

O ADR-008 deixou em aberto como a doação chega à instituição sem que as partes se conheçam. O dono decidiu que a plataforma conecta a necessidade à oferta e chama uma plataforma de entrega (Uber, 99) por api externa, informando tamanho e quantidade dos itens para escolher o veículo (moto ou carro), num microsserviço próprio. O entregador precisa dos dois endereços; doador e instituição não.

## Decisão

**Microsserviço `entregas`**

- Novo app `apps/entregas` (NestJS, mesma stack do ADR-009), container próprio em cada ambiente. É dono de tudo sobre a entrega: cotação, escolha do veículo, pedido ao provedor, acompanhamento e cancelamento.
- Banco próprio: o database `entregas` no PostgreSQL do ambiente, com usuário e schema Prisma próprios. A api não lê esse banco nem o serviço lê o da api.
- Comunicação pela rede interna do ambiente, nunca pelo nginx público:
  - a api pede a entrega com `POST /entregas` (endereços de retirada e destino, contatos para o entregador, itens com peso e dimensões, código da conexão), com chave de idempotência;
  - o serviço avisa a api das mudanças de situação em `POST /interno/entregas/eventos`, com novas tentativas até a api confirmar;
  - as duas direções autenticam com um token de serviço por ambiente (secret).
- Os formatos dessas chamadas ficam em `packages/contratos` (`entregas.ts`), como qualquer contrato.
- Só os webhooks dos provedores ficam públicos, em `/entregas/webhooks/<provedor>`, com a assinatura do provedor conferida antes de qualquer processamento.
- O trace id (ADR-014) passa da api para o serviço no `X-Trace-Id`, e o serviço loga no mesmo formato.

**Provedores**

- Interface `ProvedorDeEntrega` (cotar, criar, cancelar, ler webhook), uma implementação por provedor: Uber (Uber Direct) e 99 (99Entrega), conforme os contratos comerciais e as apis disponíveis.
- Implementação `simulada` (aceita, "busca" e "entrega" sozinha) no desenvolvimento, nos testes e em homologação; homologação nunca chama um entregador real.
- Escolha do provedor: o de menor cotação que atende ao veículo; se um falhar, tenta o outro.

**Veículo**

- Toda oferta informa, por item, quantidade, peso e dimensões da embalagem (ou volume), e se precisa de cuidado no transporte (frágil, refrigerado).
- O serviço soma peso e volume e escolhe **moto** quando cabem no limite de moto do provedor, senão **carro**. Acima do limite de carro, a oferta é dividida em mais de uma entrega ou a conexão não é oferecida. Os limites ficam em configuração, com os valores de cada provedor.
- Itens refrigerados não vão por plataforma de entrega comum.

**Anonimato (exceção do ADR-008)**

- Só o provedor e o entregador recebem os dois endereços e um contato de cada lado, e só depois de a instituição aceitar a conexão (ADR-019).
- O doador vê "Instituição atendida pelo Prato Cheio" e o código da entrega; a instituição vê "Doação Prato Cheio" e o código. Nenhum dos dois vê o endereço, o nome ou o contato do outro.
- O link de rastreamento do provedor só é mostrado se não exibir o endereço da outra parte (conferir por provedor); senão, a plataforma mostra só a situação (a caminho da retirada, retirada, entregue).
- O nome que o entregador vê em cada ponta é o do responsável pelo recebimento, sem razão social.

## Alternativas consideradas

- **Módulo `entregas` dentro da api:** mais simples de operar, mas o dono quer a integração isolada: provedores caem, mudam de api e cobram por chamada; um serviço próprio isola falhas, segredos e deploys.
- **Fila (RabbitMQ, Redis) entre api e serviço:** entrega garantida das mensagens, mas é mais um container; HTTP com idempotência e novas tentativas basta no volume esperado e pode virar fila depois.
- **Ponto de coleta ou retirada pela instituição:** dispensa provedor, mas exige parceiros físicos ou revela o endereço do doador.

## Consequências

- **Ganhamos:** a entrega sem que as partes se conheçam; falhas e mudanças dos provedores presas a um serviço; veículo adequado à carga.
- **Pagamos:** um app, um container e um database a mais por ambiente; contratos entre serviços para versionar; consistência eventual entre a conexão e a entrega.
- **Perguntas abertas (por isso a proposta):**
  - quem paga a entrega: a plataforma (com patrocínio ou doação), o doador ou a instituição;
  - se Uber Direct e 99Entrega oferecem api para este uso no Brasil, em quais cidades e com qual contrato;
  - o que acontece quando nenhum provedor atende (a conexão espera, é cancelada ou volta para a fila).
- **Rever quando:** o volume pedir fila, ou um provedor exigir dados que quebrem o anonimato.
- **Regra no código:** `apps/entregas`, `packages/contratos/src/entregas.ts`, C2 e implantação em `docs/arquitetura/`, "Dados sensíveis e segurança" no `AGENTS.md`.
