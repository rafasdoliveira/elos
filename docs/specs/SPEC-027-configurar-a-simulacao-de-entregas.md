# SPEC-027 · Configurar a simulação de entregas

- **Situação:** implementada
- **Dono:** @rafasdoliveira
- **Autor:** @rafasdoliveira
- **Aprovada por:** @rafasdoliveira, 2026-12-10
- **Data:** 2026-12-10
- **HU:** #60
- **Issue:** #225
- **Tipo:** feat
- **Área:** `apps/simulador-entregas` (rotas `/operador/configuracao` no servidor e a tela no painel do operador), `packages/contratos` (`simulador-entregas.ts`)
- **Origem:** HU #60, última parte; protótipo, tela 6.4. Decisões do dono: URL e segredo do webhook só como leitura (2026-12-09); o servidor entra antes da tela, sem mexer na #217 (2026-12-10)
- **ADRs relacionados:** ADR-014, ADR-022

## Problema

As tarifas, os tempos e as falhas da simulação têm valores iniciais gravados no banco (SPEC-017), e só se mudam por SQL. Numa demonstração, esperar 42 minutos por uma entrega não é viável, e uma falha sorteada na hora errada estraga a apresentação. A HU #60 pede que o operador ajuste esses valores e ligue ou desligue o modo manual.

## Quem usa

- **Operador da simulação:** a pessoa da SPEC-024, com a mesma sessão, no computador. Usa antes e durante as demonstrações.

## Contratos e integrações

| Método | Caminho                  | Uso                                      |
| ------ | ------------------------ | ---------------------------------------- |
| GET    | `/operador/configuracao` | Ler a configuração e a URL do webhook    |
| PUT    | `/operador/configuracao` | Trocar a configuração inteira            |

As duas pedem a sessão do operador, que nasce com a SPEC-024 (#217), e seguem as regras de acesso dela (CA-4 e CA-7). Os schemas ficam em `packages/contratos/src/simulador-entregas.ts`, estritos.

| Campo                                                        | Valores aceitos (inteiros)      |
| ------------------------------------------------------------ | ------------------------------- |
| `modoManual`                                                 | verdadeiro ou falso             |
| `minutosAteDesignar`, `minutosAteColeta`, `minutosAteEntrega` | 0 a 1.440 minutos               |
| `falhaSemEntregador`, `falhaCancelamento`                    | 0 a 100%                        |
| `tarifas.moto` e `tarifas.carro`, cada uma com:              |                                 |
| `baseEmCentavos`                                             | 1 a 100.000 (R$ 1.000,00)       |
| `porKmEmCentavos`                                            | 0 a 10.000 (R$ 100,00)          |
| `prazoEmMinutos`                                             | 1 a 1.440 minutos               |

A leitura traz também `urlDoWebhook`. O segredo da assinatura nunca sai do servidor: a tela só diz que ele vem do ambiente.

## Critérios de aceite

### Servidor

- **CA-1** · Dado a configuração gravada, quando o operador com sessão chama `GET /operador/configuracao`, então o servidor responde 200 com todos os campos da tabela e a `urlDoWebhook`, sem o segredo da assinatura.
- **CA-2** · Dado uma configuração válida, quando o operador chama `PUT /operador/configuracao`, então o servidor responde 204, a leitura seguinte traz os valores novos, e a cotação seguinte usa a tarifa e o prazo novos.
- **CA-3** · Dado uma cotação feita antes da mudança, quando a tarifa muda e o pedido é feito com ela, então o pedido sai pelo valor cotado.
- **CA-4** · Dado um pedido em andamento, quando os tempos ou as chances de falha mudam, então a rodada seguinte já usa os valores novos.
- **CA-5** · Dado um pedido parado pelo modo manual, com o tempo vencido, quando o operador desliga o modo manual, então a rodada seguinte o avança. Ligado, nenhum pedido avança sozinho.
- **CA-6** · Dado um valor fora da tabela, um campo a mais ou um campo a menos, quando o operador chama `PUT /operador/configuracao`, então o servidor responde 400 com "Configuração inválida. Confira os valores." e nada muda.
- **CA-7** · Dado uma chamada sem a sessão do operador, inclusive com a chave de API do provedor, quando ela chega a uma das duas rotas, então o servidor responde 401 e nada muda. Até a sessão da SPEC-024 existir, toda chamada recebe 401.
- **CA-8** · Dado uma configuração salva, quando o log é gravado, então ele registra `operador.configurou`, sem os valores (ADR-014).

### Tela (6.4)

- **CA-9** · Dado o operador no painel, quando abre "Configuração", então vê os valores atuais em "Tarifas" (moto e carro, em reais), "Tempos" (em minutos), "Falhas" (em %) e "Modo manual".
- **CA-10** · Dado a tela aberta, quando o operador muda valores e clica em "Salvar", então vê "Configuração salva." e os valores novos continuam na tela.
- **CA-11** · Dado um valor fora da tabela, quando o operador clica em "Salvar", então a tela mostra no campo "Use um valor de X a Y." e não chama o servidor.
- **CA-12** · Dado uma falha ao salvar, quando ela acontece, então a tela mostra "Não foi possível salvar. Tente de novo." e mantém o que foi digitado.
- **CA-13** · Dado a tela aberta, quando o operador olha "Webhook", então vê a URL só como leitura e "Segredo da assinatura: definido no ambiente".

## Fora de escopo

- Histórico das mudanças de configuração e volta aos valores iniciais.
- Trocar a URL ou o segredo do webhook pelo painel: vêm do ambiente.
- O minuto fixo entre a coleta e a saída para a entrega (SPEC-017).
- Login, sessão e o resto do painel: SPEC-024 (#217).

## Riscos e perguntas

- **Depende da #217.** O servidor (CA-1 a CA-8) entra antes, com as rotas fechadas: sem a sessão, respondem 401 a todos. A tela (CA-9 a CA-13) entra depois do painel, e só então esta spec fica `implementada` e a HU #60 fecha.
- **Mudança vale na hora**, inclusive para pedidos em andamento (CA-4). É o que a demonstração pede.

---

Conferência antes de aprovar (ou rode a skill `revisar-spec`):

- [x] O campo **HU** aponta para a issue da história, e todo critério de aceite da HU está coberto por um `CA-N` (ou em "Fora de escopo", com o motivo)
- [x] Todo critério vira um teste automático sem interpretação
- [x] Há pelo menos um caso de erro (recusa, sem permissão, dado inválido) e um de borda (lista vazia, limite, fuso, tela estreita)
- [x] Todo endpoint ou integração citado existe no contrato, ou está em "Pendências de outros times"
- [x] "Fora de escopo" tem pelo menos um item
- [x] Nenhuma pergunta aberta bloqueia o `CA-1`

## Implementação

O servidor (CA-1 a CA-8) saiu na branch `225-configurar-a-simulacao`; a tela (CA-9 a CA-13), na `225-tela-de-configuracao-do-simulador`, sobre o painel da #217. Os testes da tela vieram antes do código.

| Critério | Teste | Situação |
| -------- | ----- | -------- |
| CA-1 | `apps/simulador-entregas/test/configuracao.e2e-spec.ts` | ✅ |
| CA-2 | `configuracao.e2e-spec.ts`; contratos | ✅ |
| CA-3 | `configuracao.e2e-spec.ts` | ✅ |
| CA-4 | `configuracao.e2e-spec.ts` | ✅ |
| CA-5 | `configuracao.e2e-spec.ts` | ✅ |
| CA-6 | `configuracao.e2e-spec.ts`; contratos | ✅ |
| CA-7 | `configuracao.e2e-spec.ts` | ✅ |
| CA-8 | `configuracao.e2e-spec.ts` | ✅ |
| CA-9 | `painel/src/modulos/configuracao/configuracao.test.tsx`; `formulario.test.ts` | ✅ |
| CA-10 | `configuracao.test.tsx`; `formulario.test.ts` | ✅ |
| CA-11 | `configuracao.test.tsx`; `formulario.test.ts` | ✅ |
| CA-12 | `configuracao.test.tsx` | ✅ |
| CA-13 | `configuracao.test.tsx` | ✅ |

Conferido também no `pnpm completo`, pela borda local em `http://localhost:8081`: com a sessão do operador, a leitura e o `PUT` (204) funcionam e a leitura seguinte traz o valor novo; o `PUT` com `Origin` de outro endereço responde 403, e sem sessão, 401. Os limites do formulário vêm de `LIMITES_DA_CONFIGURACAO`, nos contratos, os mesmos do schema do servidor.

Na #217, o `ConfiguracaoController` passou para o módulo `operador` do simulador, com os guards da sessão e do `Origin` da SPEC-024 e fora da chave de API (`@SemChaveDeApi()`); o `GuardaDoOperador`, que recusava todos, saiu, e a frase do CA-7 "Até a sessão da SPEC-024 existir, toda chamada recebe 401" deixou de valer: com a sessão, as rotas respondem; sem ela, continuam 401. O e2e entra como operador e confere também o 403 com `Origin` de outro endereço.
