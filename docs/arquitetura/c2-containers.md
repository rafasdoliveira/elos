# C2 · Containers do Prato Cheio

- **Nível:** 2 containers
- **Escopo:** o sistema inteiro
- **Atualizado em:** 2026-12-04
- **Relacionados:** ADR-008, ADR-009, [C1 · Contexto](c1-contexto.md)

## Propósito

O que roda separado no Prato Cheio, com qual tecnologia, e como as partes conversam entre si e com os sistemas externos do [C1](c1-contexto.md).

## Diagrama

Os três containers existem e rodam localmente; o domínio (cadastros, ofertas, necessidades, conexões) ainda é planejado (ADR-009).

```mermaid
C4Container
  title Containers do Prato Cheio

  Person(doador, "Doador", "Estabelecimento comercial")
  Person(instituicao, "Instituição", "ONG ou instituição social")

  System_Boundary(pratoCheio, "Prato Cheio") {
    Container(web, "Aplicação web", "React, Vite, Tailwind, shadcn/ui", "Telas de doadores e instituições; valida as respostas pelos contratos")
    Container(api, "API", "NestJS, Prisma", "Regras de negócio, conexões e anonimato entre as partes (ADR-008)")
    ContainerDb(banco, "Banco de dados", "PostgreSQL 17", "Cadastros, ofertas, necessidades e conexões")
  }

  Rel(doador, web, "Usa", "HTTPS")
  Rel(instituicao, web, "Usa", "HTTPS")
  Rel(web, api, "Chama", "HTTP/JSON")
  Rel(api, banco, "Lê e grava", "SQL")
```

## Elementos

| Elemento        | Tipo      | Tecnologia                        | Responsabilidade                                                  | Onde mora            |
| --------------- | --------- | --------------------------------- | ----------------------------------------------------------------- | -------------------- |
| Aplicação web   | Container | React 19, Vite 8, Tailwind 4, shadcn/ui | Interface de doadores e instituições                        | `apps/web`           |
| API             | Container | NestJS 12, Prisma 7               | Regras de negócio, conexões e anonimato                           | `apps/api`           |
| Banco de dados  | Container | PostgreSQL 17                     | Dados do domínio; só a api acessa                                 | `docker-compose.yml` (local), service do CI |

## Relações que merecem nota

- O web não acessa o banco nem importa código da api: a fronteira é HTTP, e os formatos são os schemas de `packages/contratos`.
- A api é a única que vê a identidade das duas partes; nenhuma resposta leva a identidade de uma à outra (ADR-008).
