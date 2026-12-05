# C1 · Contexto do Prato Cheio

- **Nível:** 1 contexto
- **Escopo:** o sistema inteiro
- **Atualizado em:** 2026-12-04
- **Relacionados:** ADR-008, [C2 · Containers](c2-containers.md)

## Propósito

Quem usa o Prato Cheio e com quais sistemas externos ele conversa, para quem chega ao projeto.

## Diagrama

Tudo ainda é planejado: o projeto não tem código. Sistemas externos (e-mail, mapas, consulta de CNPJ, autenticação) entram aqui quando uma spec ou um ADR os decidir.

```mermaid
C4Context
  title Contexto do Prato Cheio (planejado)

  Person(doador, "Doador", "Estabelecimento comercial: restaurante, padaria, supermercado, farmácia")
  Person(instituicao, "Instituição", "ONG ou instituição de trabalho social")
  System(pratoCheio, "Prato Cheio (planejado)", "Conecta ofertas de doação às necessidades das instituições, sem revelar uma parte à outra")

  Rel(doador, pratoCheio, "Informa as ofertas, com quantidade e condições")
  Rel(instituicao, pratoCheio, "Cadastra as necessidades prioritárias")
  Rel(pratoCheio, doador, "Avisa das conexões feitas, sem identificar a instituição")
  Rel(pratoCheio, instituicao, "Avisa das doações conectadas, sem identificar o doador")
```

## Elementos

| Elemento     | Tipo           | Tecnologia | Responsabilidade                                                             | Onde mora |
| ------------ | -------------- | ---------- | ---------------------------------------------------------------------------- | --------- |
| Doador       | Pessoa         | —          | Oferece produtos nas frentes de alimentação, saúde e assistência social      | —         |
| Instituição  | Pessoa         | —          | Cadastra necessidades e recebe as doações conectadas                         | —         |
| Prato Cheio  | Sistema        | a definir  | Cadastros, ofertas, necessidades e conexões, com anonimato entre as partes (ADR-008) | este repositório (planejado) |

## Relações que merecem nota

- Nenhuma relação leva a identidade de uma parte à outra (ADR-008). Como a doação é entregue continua em aberto no ADR-008.
