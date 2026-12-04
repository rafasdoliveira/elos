# C1 · Contexto do Prato Cheio

- **Nível:** 1 contexto
- **Escopo:** o sistema inteiro
- **Atualizado em:** —
- **Relacionados:** [C2 · Containers](c2-containers.md)

## Propósito

Quem usa o Prato Cheio e com quais sistemas externos ele conversa, para quem chega ao projeto.

## Diagrama

<!-- PREENCHER: troque os elementos de exemplo pelos perfis de quem usa e pelos sistemas
externos reais (pagamento, e-mail, mapas, autenticação...). A skill iniciar-projeto faz isso
lendo o código ou perguntando ao dono. Modelo e regras em docs/modelos/c4.md. -->

```mermaid
C4Context
  title Contexto do Prato Cheio

  Person(pessoa, "<Perfil>", "<o que a pessoa faz com o sistema>")
  System(pratoCheio, "Prato Cheio", "<o que o sistema faz>")
  System_Ext(externo, "<Sistema externo>", "<o que ele oferece>")

  Rel(pessoa, pratoCheio, "<usa para...>", "<HTTPS>")
  Rel(pratoCheio, externo, "<chama para...>", "<REST/JSON>")
```

## Elementos

| Elemento | Tipo | Tecnologia | Responsabilidade | Onde mora |
| -------- | ---- | ---------- | ---------------- | --------- |
