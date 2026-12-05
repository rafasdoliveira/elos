# C1 · Contexto do Prato Cheio

- **Nível:** 1 contexto
- **Escopo:** o sistema inteiro
- **Atualizado em:** 2026-12-05
- **Relacionados:** ADR-008, ADR-012, ADR-015, ADR-018, ADR-021, ADR-022, [C2 · Containers](c2-containers.md)

## Propósito

Quem usa o Prato Cheio e com quais sistemas externos ele conversa, para quem chega ao projeto.

## Diagrama

O domínio ainda é planejado. Sistemas externos entram aqui quando uma spec ou um ADR os decidir; o Resend foi decidido no ADR-015.

```mermaid
C4Context
  title Contexto do Prato Cheio (planejado)

  Person(doador, "Doador", "Estabelecimento comercial: restaurante, padaria, supermercado, farmácia")
  Person(instituicao, "Instituição", "ONG ou instituição de trabalho social")
  Person(admin, "Administrador", "Equipe do Prato Cheio")
  System(pratoCheio, "Prato Cheio (planejado)", "Conecta ofertas de doação às necessidades das instituições, sem revelar uma parte à outra")

  Rel(doador, pratoCheio, "Informa as ofertas, com quantidade e condições")
  Rel(instituicao, pratoCheio, "Cadastra as necessidades prioritárias")
  Rel(pratoCheio, doador, "Avisa das conexões feitas, sem identificar a instituição")
  Rel(pratoCheio, instituicao, "Avisa das doações conectadas, sem identificar o doador")
  Rel(admin, pratoCheio, "Administra cadastros")

  System_Ext(resend, "Resend (planejado)", "Envio de e-mails")
  Rel(pratoCheio, resend, "Envia confirmações, recuperação de senha e avisos")

  System_Ext(brasilapi, "BrasilAPI (planejado)", "Consulta pública de CNPJ")
  Rel(pratoCheio, brasilapi, "Confere CNPJ ativo e natureza jurídica no cadastro")

  Person(operador, "Operador da simulação", "Quem demonstra e testa as entregas")
  System_Ext(simulador, "Simulador de entregas (planejado)", "Faz o papel da plataforma de entrega, como Uber ou 99 (ADR-022)")
  Rel(pratoCheio, simulador, "Pede cotação e entrega, com endereços e contatos só depois do aceite")
  Rel(simulador, pratoCheio, "Avisa a situação da entrega por webhook assinado")
  Rel(operador, simulador, "Avança as entregas e provoca falhas")
```

## Elementos

| Elemento     | Tipo           | Tecnologia | Responsabilidade                                                             | Onde mora |
| ------------ | -------------- | ---------- | ---------------------------------------------------------------------------- | --------- |
| Doador       | Pessoa         | —          | Oferece produtos nas frentes de alimentação, saúde e assistência social      | —         |
| Instituição  | Pessoa         | —          | Cadastra necessidades e recebe as doações conectadas                         | —         |
| Administrador | Pessoa        | —          | Perfil `admin`: administra cadastros (ADR-012)                               | —         |
| Resend       | Sistema externo | API HTTP  | Entrega os e-mails da plataforma (ADR-015)                                   | resend.com |
| BrasilAPI    | Sistema externo | API HTTP  | Situação e natureza jurídica do CNPJ (ADR-021)                               | brasilapi.com.br |
| Simulador de entregas | Sistema externo (simulado) | NestJS, React | Plataforma de entrega simulada, com painel do operador (ADR-022, proposto) | `apps/simulador-entregas` (planejado) |
| Operador da simulação | Pessoa | — | Avança as entregas e provoca falhas no painel do simulador | — |
| Prato Cheio  | Sistema        | ver C2     | Cadastros, ofertas, necessidades e conexões, com anonimato entre as partes (ADR-008) | este repositório (planejado) |

## Relações que merecem nota

- Nenhuma relação leva a identidade de uma parte à outra (ADR-008); as exceções da entrega e da retirada estão no ADR-018.
- A entrega é simulada por uma aplicação externa (ADR-022), que o Prato Cheio trata como trataria a Uber Direct ou a 99Entrega: só HTTP, com webhook assinado. Uma plataforma real entra aqui, no lugar do simulador, com novo ADR.
