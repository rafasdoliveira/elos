# C2 · Containers do Prato Cheio

- **Nível:** 2 containers
- **Escopo:** o sistema inteiro
- **Atualizado em:** —
- **Relacionados:** [C1 · Contexto](c1-contexto.md)

## Propósito

O que roda separado no Prato Cheio, com qual tecnologia, e como as partes conversam entre si e com os sistemas externos do [C1](c1-contexto.md).

## Diagrama

<!-- PREENCHER: troque os containers de exemplo pelos reais (aplicação web, API, worker,
banco, fila), com a tecnologia de cada um, a mesma do "Stack" do AGENTS.md. Modelo e regras
em docs/modelos/c4.md. -->

```mermaid
C4Container
  title Containers do Prato Cheio

  Person(pessoa, "<Perfil>", "<o que faz>")

  System_Boundary(pratoCheio, "Prato Cheio") {
    Container(web, "<Aplicação web>", "<tecnologia>", "<responsabilidade>")
    Container(api, "<API>", "<tecnologia>", "<responsabilidade>")
    ContainerDb(banco, "<Banco>", "<tecnologia>", "<o que guarda>")
  }

  System_Ext(externo, "<Sistema externo>", "<o que oferece>")

  Rel(pessoa, web, "<usa>", "<HTTPS>")
  Rel(web, api, "<chama>", "<REST/JSON>")
  Rel(api, banco, "<lê e grava>", "<SQL>")
  Rel(api, externo, "<chama para...>", "<REST/JSON>")
```

## Elementos

| Elemento | Tipo | Tecnologia | Responsabilidade | Onde mora |
| -------- | ---- | ---------- | ---------------- | --------- |
