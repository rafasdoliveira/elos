# C2 · Containers do Elos

- **Nível:** 2 containers
- **Escopo:** o sistema inteiro
- **Atualizado em:** 2026-12-05
- **Relacionados:** ADR-008, ADR-009, ADR-012, ADR-013, ADR-015, ADR-018, ADR-021, ADR-022, [C1 · Contexto](c1-contexto.md)

## Propósito

O que roda separado no Elos, com qual tecnologia, e como as partes conversam entre si e com os sistemas externos do [C1](c1-contexto.md).

## Diagrama

Os três containers existem e rodam localmente; o domínio (cadastros, ofertas, necessidades, conexões) ainda é planejado (ADR-009).

```mermaid
C4Container
  title Containers do Elos

  Person(doador, "Doador", "Estabelecimento comercial")
  Person(instituicao, "Instituição", "ONG ou instituição social")
  Person(admin, "Administrador", "Equipe do Elos")

  System_Boundary(elos, "Elos") {
    Container(web, "Aplicação web", "React, React Router, TanStack Query, shadcn/ui", "Telas por perfil; valida respostas e formulários pelos contratos")
    Container(api, "API", "NestJS, Prisma", "Regras de negócio, sessão por cookie JWT, conexões e anonimato (ADR-008, ADR-012)")
    ContainerDb(banco, "Banco de dados", "PostgreSQL 17", "Cadastros, ofertas, necessidades e conexões")
    Container(entregas, "Entregas", "NestJS, Prisma", "Cotação, pedido e acompanhamento, com provedor simulado")
    ContainerDb(bancoEntregas, "Banco de entregas", "PostgreSQL 17, database entregas", "Entregas e a última situação avisada")
  }

  Rel(doador, web, "Usa", "HTTPS")
  Rel(instituicao, web, "Usa", "HTTPS")
  Rel(web, api, "Chama", "HTTP/JSON")
  Rel(admin, web, "Usa", "HTTPS")
  Rel(api, banco, "Lê e grava", "SQL")

  System_Ext(resend, "Resend (planejado)", "Envio de e-mails")
  Rel(api, resend, "Envia e-mails", "HTTPS")

  System_Ext(brasilapi, "BrasilAPI (planejado)", "Consulta de CNPJ")
  Rel(api, entregas, "Pede a entrega", "HTTP/JSON, rede interna")
  Rel(entregas, api, "Avisa a situação", "HTTP/JSON, rede interna")
  Rel(entregas, bancoEntregas, "Lê e grava", "SQL")
  Rel(api, brasilapi, "Consulta CNPJ", "HTTPS")

  Person(operador, "Operador da simulação", "Demonstra e testa as entregas")
  System_Boundary(simuladorEntregas, "Simulador de entregas (sistema externo)") {
    Container(painel, "Painel do operador", "React, Vite, shadcn/ui", "Pedidos, controles da simulação e avisos; configuração (planejada)")
    Container(simulador, "Servidor do simulador", "NestJS, Prisma", "API do provedor; webhooks assinados")
    ContainerDb(bancoSimulador, "Banco do simulador", "PostgreSQL 17, database simulador_entregas", "Pedidos, tarifas e eventos enviados")
  }
  Rel(operador, painel, "Usa", "HTTPS")
  Rel(painel, simulador, "Chama /operador, com a sessão do operador", "HTTP/JSON, cookie")
  Rel(entregas, simulador, "Cota, pede e cancela", "HTTP/JSON, rede interna, chave de API")
  Rel(entregas, simulador, "Cota, pede e, sem evento há 5 min, consulta a entrega", "HTTP/JSON, rede interna")
  Rel(simulador, entregas, "Avisa a mudança de situação", "webhook HMAC, rede interna")
  Rel(simulador, bancoSimulador, "Lê e grava", "SQL")
```

## Elementos

| Elemento        | Tipo      | Tecnologia                        | Responsabilidade                                                  | Onde mora            |
| --------------- | --------- | --------------------------------- | ----------------------------------------------------------------- | -------------------- |
| Aplicação web   | Container | React 19, Vite 8, Tailwind 4, shadcn/ui | Interface de doadores e instituições                        | `apps/web`           |
| API             | Container | NestJS 12, Prisma 7               | Regras de negócio, conexões e anonimato                           | `apps/api`           |
| Banco de dados  | Container | PostgreSQL 17                     | Dados do domínio; só a api acessa                                 | `docker-compose.yml` (local), service do CI |
| Resend          | Sistema externo | API HTTP                    | E-mails de confirmação, senha e avisos (ADR-015)                  | resend.com           |
| Entregas        | Container | NestJS 12, Prisma 7               | Microsserviço de entregas, com provedor simulado (ADR-018, SPEC-019) | `apps/entregas` |
| Banco de entregas | Container | PostgreSQL 17                   | Database `entregas`, separado do da api                           | mesmo PostgreSQL do ambiente |
| Simulador de entregas | Sistema externo (simulado) | NestJS 12, React 19, Prisma 7 | Plataforma de entrega simulada: API do provedor, webhooks assinados e painel do operador, com a configuração planejada (ADR-022) | `apps/simulador-entregas` |
| Banco do simulador | Container do simulador | PostgreSQL 17           | Database `simulador_entregas`, separado dos outros                | mesmo PostgreSQL do ambiente |

## Relações que merecem nota

- O web não acessa o banco nem importa código da api: a fronteira é HTTP, e os formatos são os schemas de `packages/contratos`.
- A api é a única que vê a identidade das duas partes; nenhuma resposta leva a identidade de uma à outra (ADR-008). O serviço de entregas recebe só endereços e contatos de entrega, depois do aceite (ADR-018).
- Api e entregas não compartilham banco nem código: só contratos e HTTP na rede interna, com token de serviço.
- O simulador é tratado como sistema externo: não compartilha código nem banco com a api ou com entregas, recebe só endereços, itens e um contato de cada ponto (nunca nomes ou CNPJ) e avisa por webhook assinado com HMAC, com idempotência e novas tentativas (ADR-022). Trocar por uma plataforma real é trocar a implementação de `ProvedorDeEntrega` no `apps/entregas`.
