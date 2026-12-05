# C2 · Containers do Prato Cheio

- **Nível:** 2 containers
- **Escopo:** o sistema inteiro
- **Atualizado em:** 2026-12-04
- **Relacionados:** ADR-008, ADR-009, ADR-012, ADR-013, ADR-015, [C1 · Contexto](c1-contexto.md)

## Propósito

O que roda separado no Prato Cheio, com qual tecnologia, e como as partes conversam entre si e com os sistemas externos do [C1](c1-contexto.md).

## Diagrama

Os três containers existem e rodam localmente; o domínio (cadastros, ofertas, necessidades, conexões) ainda é planejado (ADR-009).

```mermaid
C4Container
  title Containers do Prato Cheio

  Person(doador, "Doador", "Estabelecimento comercial")
  Person(instituicao, "Instituição", "ONG ou instituição social")
  Person(admin, "Administrador", "Equipe do Prato Cheio")

  System_Boundary(pratoCheio, "Prato Cheio") {
    Container(web, "Aplicação web", "React, React Router, TanStack Query, shadcn/ui", "Telas por perfil; valida respostas e formulários pelos contratos")
    Container(api, "API", "NestJS, Prisma", "Regras de negócio, sessão por cookie JWT, conexões e anonimato (ADR-008, ADR-012)")
    ContainerDb(banco, "Banco de dados", "PostgreSQL 17", "Cadastros, ofertas, necessidades e conexões")
  }

  Rel(doador, web, "Usa", "HTTPS")
  Rel(instituicao, web, "Usa", "HTTPS")
  Rel(web, api, "Chama", "HTTP/JSON")
  Rel(admin, web, "Usa", "HTTPS")
  Rel(api, banco, "Lê e grava", "SQL")

  System_Ext(resend, "Resend (planejado)", "Envio de e-mails")
  Rel(api, resend, "Envia e-mails", "HTTPS")
```

## Elementos

| Elemento        | Tipo      | Tecnologia                        | Responsabilidade                                                  | Onde mora            |
| --------------- | --------- | --------------------------------- | ----------------------------------------------------------------- | -------------------- |
| Aplicação web   | Container | React 19, Vite 8, Tailwind 4, shadcn/ui | Interface de doadores e instituições                        | `apps/web`           |
| API             | Container | NestJS 12, Prisma 7               | Regras de negócio, conexões e anonimato                           | `apps/api`           |
| Banco de dados  | Container | PostgreSQL 17                     | Dados do domínio; só a api acessa                                 | `docker-compose.yml` (local), service do CI |
| Resend          | Sistema externo | API HTTP                    | E-mails de confirmação, senha e avisos (ADR-015)                  | resend.com           |

## Relações que merecem nota

- O web não acessa o banco nem importa código da api: a fronteira é HTTP, e os formatos são os schemas de `packages/contratos`.
- A api é a única que vê a identidade das duas partes; nenhuma resposta leva a identidade de uma à outra (ADR-008).
