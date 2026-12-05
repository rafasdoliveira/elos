# ADR-018 · Entregar as doações por plataformas de entrega simuladas num microsserviço, ou por retirada combinada

- **Situação:** aceita; a seção "Provedor simulado" foi substituída pelo ADR-022
- **Data:** 2026-12-05
- **Decisores:** dono do projeto
- **Relacionadas:** #23, ADR-008, ADR-009, ADR-010, ADR-014, ADR-019

## Contexto

O ADR-008 deixou em aberto como a doação chega à instituição sem que as partes se conheçam. O dono decidiu:

- a plataforma conecta a necessidade à oferta e pede a entrega a uma plataforma de entrega (como Uber e 99), num microsserviço próprio, informando tamanho e quantidade dos itens para escolher o veículo (moto ou carro);
- a instituição paga a entrega;
- no projeto, a entrega é só simulada: não há contrato nem integração real com os provedores;
- sem entrega possível, a doação espera ou a instituição combina a retirada no doador.

## Decisão

**Microsserviço `entregas`**

- Novo app `apps/entregas` (NestJS, mesma stack do ADR-009), container próprio em cada ambiente. É dono de tudo sobre a entrega: cotação, escolha do veículo, pedido, acompanhamento e cancelamento.
- Banco próprio: o database `entregas` no PostgreSQL do ambiente, com usuário e schema Prisma próprios. A api não lê esse banco nem o serviço lê o da api.
- Comunicação só pela rede interna do ambiente, nunca pelo nginx público:
  - a api pede cotação e entrega (`POST /cotacoes`, `POST /entregas`) com endereços, contatos para o entregador, itens com peso e dimensões e o código da conexão, com chave de idempotência;
  - o serviço avisa a api das mudanças de situação em `POST /interno/entregas/eventos`, com novas tentativas até a api confirmar;
  - as duas direções autenticam com um token de serviço por ambiente (secret).
- Os formatos dessas chamadas ficam em `packages/contratos` (`entregas.ts`). O trace id (ADR-014) passa no `X-Trace-Id`.

**Provedor simulado**

- Interface `ProvedorDeEntrega` (cotar, criar, cancelar, acompanhar). A única implementação é a **simulada**, em todos os ambientes, inclusive produção: ela calcula a cotação pelo veículo e pela distância com uma tabela de valores em configuração, aceita o pedido e avança a situação sozinha (entregador a caminho, retirada, entregue), com tempos configuráveis.
- A simulação também produz falhas configuráveis (nenhum entregador disponível, cancelamento pelo entregador), para exercitar a espera e a retirada.
- Integrar Uber Direct ou 99Entrega é escrever outra implementação da interface, com contrato comercial, webhooks públicos assinados e novo ADR.

**Veículo**

- Toda oferta informa, por item, quantidade, peso e dimensões da embalagem, e se é frágil ou refrigerado.
- O serviço soma peso e volume e escolhe **moto** quando cabem no limite de moto, senão **carro**. Acima do limite de carro, a entrega não é oferecida e só a retirada fica disponível. Os limites ficam em configuração.
- Itens refrigerados não vão por entrega: só retirada.

**Custo**

- A instituição paga a entrega. Ao aceitar a proposta (ADR-019), ela vê a cotação (veículo, valor e prazo) e escolhe entre **entrega** e **retirada**.
- No projeto o pagamento é simulado: a conexão registra o valor e a confirmação da instituição, sem cobrança real. Meio de pagamento real exige novo ADR.
- Escolher a retirada ou recusar pelo custo não reduz a pontuação da instituição nas próximas propostas.

**Retirada combinada**

- Se a instituição escolher a retirada, ela passa a ver o **endereço de retirada** da oferta, e só ele: nem nome, razão social, CNPJ ou contato do doador.
- Instituição e doador combinam dia e hora por **mensagens dentro da plataforma**, ligadas à conexão. Cada lado aparece só como "Doador" e "Instituição" e o código da conexão.
- As mensagens não aceitam telefone, e-mail, CNPJ nem links (bloqueados ao enviar, com aviso), e qualquer lado pode denunciar uma mensagem ao admin.
- Na retirada, a instituição mostra o **código de retirada** (texto e QR); o doador o informa na plataforma, e a conexão fica concluída.
- Concluída a retirada, ou a proposta devolvida à fila, o endereço e as mensagens deixam de aparecer para a instituição; ficam guardados só para auditoria do admin.

**Espera**

- Se nenhuma entrega for possível e a instituição não escolher a retirada, a plataforma cota de novo periodicamente.
- O prazo de espera depende da validade que resta na oferta (curto para perecíveis); os valores ficam na spec.
- Vencido o prazo sem entrega nem retirada, a proposta passa à próxima instituição da pontuação (ADR-019), sem penalizar a que não conseguiu.

**Anonimato (exceções do ADR-008)**

- Na **entrega**, só o serviço de entregas recebe os dois endereços e um contato de cada lado, e só depois do aceite. Doador e instituição veem só o código e a situação da entrega.
- Na **retirada**, a instituição vê o endereço de retirada do doador, da escolha até o fim da retirada. O doador nunca vê nada da instituição.
- Quem vai buscar pode se identificar pessoalmente; esse risco é aceito, e a tela de retirada pede que a instituição não se identifique.

## Alternativas consideradas

- **Módulo `entregas` dentro da api:** mais simples, mas o dono quer a integração isolada: provedores caem, mudam de api e cobram por chamada; um serviço próprio isola falhas, segredos e deploys.
- **Fila (RabbitMQ, Redis) entre api e serviço:** garante as mensagens, mas é mais um container; HTTP com idempotência e novas tentativas basta no volume esperado.
- **Retirada só em janelas cadastradas pelo doador, sem mensagens:** expõe o endereço por menos tempo e evita conversa, mas é menos flexível para combinar o horário.
- **Ponto de coleta neutro:** nenhum lado vê o endereço do outro, mas exige pontos parceiros e um perfil a mais.
- **Integração real com Uber Direct e 99Entrega já no projeto:** depende de contrato comercial e de disponibilidade nas cidades.

## Consequências

- **Ganhamos:** o fluxo completo de entrega exercitado sem custo nem contrato; a troca para um provedor real fica presa a uma implementação; a retirada garante que a doação chegue mesmo sem entrega.
- **Pagamos:**
  - um app, um container e um database a mais por ambiente;
  - consistência eventual entre a conexão e a entrega;
  - um módulo de mensagens com filtro e denúncia;
  - na retirada, a instituição passa a saber onde fica o doador, o que enfraquece o anonimato daquela relação.
- **Rever quando:** houver contrato com um provedor real (webhooks públicos e pagamento), ou as denúncias mostrarem que as mensagens estão sendo usadas para revelar as partes.
- **Regra no código:** `apps/entregas`, `packages/contratos/src/entregas.ts`, módulos `conexoes` e `mensagens` da api, C2 e implantação em `docs/arquitetura/`, "Dados sensíveis e segurança" no `AGENTS.md`.
