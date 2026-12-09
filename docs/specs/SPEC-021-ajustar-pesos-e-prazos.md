# SPEC-021 · Ajustar pesos e prazos da pontuação

- **Situação:** implementada
- **Dono:** @rafasdoliveira
- **Autor:** @daniazevedo7
- **Aprovada por:** @daniazevedo7, 2026-12-09
- **Data:** 2026-12-09
- **HU:** #53
- **Issue:** #201
- **Tipo:** feat
- **Área:** api, módulo `conexoes` (configuração usada pela rodada da SPEC-010) e rotas novas de `/pontuacao`; web, tela nova do admin e item na barra lateral; `packages/contratos` (`pontuacao.ts`)
- **Origem:** HU #53; protótipo (#42), tela 4.2; fora de escopo da SPEC-010
- **ADRs relacionados:** ADR-019, ADR-026, ADR-014

## Problema

Os pesos da pontuação, os prazos para a instituição responder e a regra de distância estão fixos no código desde a SPEC-010, que deixou a configuração pelo admin para uma HU própria. O ADR-019 pede que o admin ajuste os pesos, com histórico de quem mudou e quando, e o ADR-026 põe os prazos nessa mesma configuração. Sem isso, calibrar a distribuição exige mudar o código e publicar uma versão, sem registro de quem decidiu.

## Quem usa

- **Admin** (perfil `admin`), na tela "Pontuação e prazos".
- A rodada da conexão (SPEC-010) passa a ler a configuração atual, em vez dos valores fixos.

## Contratos e integrações

As rotas nascem com esta spec, todas com `@Perfis('admin')`; os schemas ficam em `packages/contratos/src/pontuacao.ts`.

| Método | Caminho                       | Uso                                                                             |
| ------ | ----------------------------- | ------------------------------------------------------------------------------- |
| GET    | `/api/pontuacao`              | A configuração atual: os quatro pesos, os dois prazos, os dígitos do CEP e a versão |
| PUT    | `/api/pontuacao`              | Salva uma configuração nova, com a versão que o admin leu                       |
| GET    | `/api/pontuacao/historico`    | As mudanças, da mais recente à mais antiga                                      |

**Valores e limites:**

| Campo                          | Valor inicial (SPEC-010) | Limite                                     |
| ------------------------------ | ------------------------ | ------------------------------------------ |
| Pesos de prioridade, urgência, proximidade e equidade | 30, 25, 20 e 25 | inteiros de 0 a 100, que somam 100 |
| Prazo para perecíveis          | 2 horas                  | de 2 a 24 horas (mínimo do ADR-026)        |
| Prazo para as demais           | 24 horas                 | de 24 a 72 horas (mínimo do ADR-026)       |
| Dígitos do CEP iguais          | 2                        | de 2 a 5                                   |

"Dígitos do CEP iguais" é a distância máxima do ADR-019 no MVP: doador e instituição só concorrem se os primeiros N dígitos do CEP forem iguais (SPEC-010, "Proximidade pelo CEP"). A nota da proximidade continua a da SPEC-010. A regra do que é perecível (validade em até 3 dias) não muda.

Cada salvamento grava uma versão nova, com quem salvou e quando; a configuração atual é a versão mais recente, e sem nenhuma versão valem os valores iniciais.

## Critérios de aceite

**Ver e salvar (tela 4.2)**

- **CA-1** · Dado nenhuma mudança feita, quando o admin abre `/admin/pontuacao` pelo item "Pontuação" da barra lateral, então a tela "Pontuação e prazos" mostra os pesos "Prioridade" 30, "Urgência" 25, "Proximidade" 20 e "Equidade" 25 com a linha "Soma: 100", "Prazo para perecíveis (horas)" 2, "Prazo para as demais (horas)" 24 e "Dígitos do CEP iguais" 2.
- **CA-2** · Dado o admin com os pesos mudados para 40, 20, 20 e 20, quando ele clica em "Salvar", então a api responde 200, grava uma versão nova com o id opaco do admin e a hora, e a tela mostra "Configuração salva." com os valores novos.
- **CA-3** · Dado pesos que somam 95, quando o admin clica em "Salvar", então a tela mostra "Os pesos precisam somar 100 (hoje: 95)." e nada é enviado; um `PUT /api/pontuacao` com essa soma responde 400 e nada é gravado.
- **CA-4** · Dado um peso vazio, negativo, com casas decimais ou acima de 100, quando o admin clica em "Salvar", então o campo mostra "Informe um número inteiro de 0 a 100." e nada é enviado.
- **CA-5** · Dado o prazo para perecíveis fora de 2 a 24, ou o das demais fora de 24 a 72, quando o admin clica em "Salvar", então o campo mostra "Use de 2 a 24 horas." ou "Use de 24 a 72 horas.", e nada é enviado; um `PUT` com esses valores responde 400.
- **CA-6** · Dado os dígitos do CEP fora de 2 a 5, quando o admin clica em "Salvar", então o campo mostra "Use de 2 a 5 dígitos." e nada é enviado; um `PUT` com esse valor responde 400.
- **CA-7** · Dado dois admins com a tela aberta na mesma versão, quando o segundo salva depois do primeiro, então a api responde 409, a tela mostra "A configuração mudou enquanto você editava. Confira os valores novos." com os valores salvos pelo primeiro, e nada do segundo é gravado.

**Efeito nas conexões (ADR-019: vale para as seguintes)**

- **CA-8** · Dado pesos salvos de 40, 20, 20 e 20, quando a rodada cria a próxima proposta, então ela grava esses pesos e a pontuação calculada com eles; as propostas já pendentes mantêm a pontuação, os pesos e o prazo que tinham.
- **CA-9** · Dado o prazo para perecíveis salvo em 6 horas, quando a rodada cria uma proposta de oferta perecível, então o prazo dela é de 6 horas; a proposta pendente criada antes mantém o prazo de 2 horas e o lembrete calculado sobre ele.
- **CA-10** · Dado os dígitos do CEP salvos em 3, e uma oferta e uma necessidade cujos CEPs só têm os 2 primeiros dígitos iguais, quando a rodada roda, então nenhuma proposta é criada entre elas.

**Histórico**

- **CA-11** · Dado duas mudanças salvas, quando o admin vê "Histórico de mudanças" na mesma tela, então a mais recente vem primeiro, cada uma com a data e a hora no horário de Fortaleza ("09/12/2026 15:05"), o e-mail do admin que salvou e uma linha por campo mudado ("Peso da prioridade: 30 → 40"), sem os campos que não mudaram.
- **CA-12** · Dado nenhuma mudança salva, quando o admin vê o histórico, então ele mostra "Nenhuma mudança ainda. Valem os valores iniciais.".
- **CA-13** · Dado uma mudança salva, quando a api grava, então o log registra pelo `RegistroDeAcoes` a ação `pontuacao.alterada`, com o id opaco e o perfil do admin, sem os valores (ADR-014).

**Permissões e bordas**

- **CA-14** · Dado uma sessão de doador ou de instituição, quando ela chama qualquer rota de `/api/pontuacao`, então a api responde 403; sem sessão, responde 401.
- **CA-15** · Dado uma tela de 360 px de largura, quando o admin abre `/admin/pontuacao`, então os campos ficam em uma coluna e a página não tem rolagem horizontal.

## Fora de escopo

- **Pesos diferentes por frente ou categoria** e **simular o efeito antes de salvar** (fora do escopo da HU #53).
- **Distância em km** e geocodificação: a distância máxima continua pelos dígitos do CEP, como na SPEC-010.
- **Mudar a regra do que é perecível** (validade em até 3 dias) e **o momento do lembrete** (um quarto do prazo, ADR-026).
- **Voltar a uma versão anterior** com um clique: o admin digita os valores de novo.
- **Recalcular as propostas pendentes** com a configuração nova.

## Riscos e perguntas

- **Tamanho.** São 15 critérios (XL). Dá para dividir em duas specs, configuração e efeito (CA-1 a CA-10, CA-13 a CA-15) e histórico (CA-11 e CA-12), se o dono preferir. Não bloqueia o `CA-1`.
- **E-mail do admin no histórico.** Só admins veem a tela, e a lista de administradores já mostra os e-mails (SPEC-009). Não chega a doador nem a instituição (ADR-008). Não bloqueia nenhum `CA-N`.
- **Texto das telas.** Os textos são uma proposta; falta conferir com a tela 4.2 do Figma. Não bloqueia o `CA-1`.

---

Conferência antes de aprovar (ou rode a skill `revisar-spec`):

- [x] O campo **HU** aponta para a issue da história, e todo critério de aceite da HU está coberto por um `CA-N` (ou em "Fora de escopo", com o motivo)
- [x] Todo critério vira um teste automático sem interpretação
- [x] Há pelo menos um caso de erro (recusa, sem permissão, dado inválido) e um de borda (lista vazia, limite, fuso, tela estreita)
- [x] Todo endpoint ou integração citado existe no contrato, ou está em "Pendências de outros times"
- [x] "Fora de escopo" tem pelo menos um item
- [x] Nenhuma pergunta aberta bloqueia o `CA-1`

## Implementação

Branch `201-ajustar-pesos-e-prazos`. Arquivos de teste: contrato em `packages/contratos/src/pontuacao.test.ts`; regras em `apps/api/src/modulos/conexoes/pontuacao.spec.ts`; service em `apps/api/src/modulos/pontuacao/pontuacao.service.spec.ts`; banco real em `apps/api/test/pontuacao.e2e-spec.ts`; web em `apps/web/src/modulos/pontuacao/pontuacao.test.tsx`.

| Critério | Teste | Situação |
| -------- | ----- | -------- |
| CA-1 | contrato (valores iniciais); service; e2e; web (pelo item da barra lateral) | ✅ |
| CA-2 | contrato (números vindos como texto); service (os mesmos valores não gravam versão); e2e (quem e quando); web | ✅ |
| CA-3 | contrato; e2e (400); web | ✅ |
| CA-4 | contrato; web (vazio, negativo, decimal e acima de 100) | ✅ |
| CA-5 | contrato; e2e; web | ✅ |
| CA-6 | contrato; e2e; web | ✅ |
| CA-7 | service; e2e (409); web (o aviso e os valores do outro admin) | ✅ |
| CA-8 | regras (pontuação com os pesos salvos); e2e (a seguinte com os pesos novos; a pendente com a pontuação, os pesos e o prazo de antes) | ✅ |
| CA-9 | regras; e2e (6 horas na seguinte, 2 na pendente). O lembrete é calculado sobre o `prazo` e o `criadaEm` gravados na proposta, coberto pelos testes da SPEC-010 | ✅ |
| CA-10 | regras (2 e 3 dígitos); e2e | ✅ |
| CA-11 | contrato; service (só os campos mudados, da mais recente à mais antiga); e2e; web (hora em Fortaleza) | ✅ |
| CA-12 | service; e2e; web | ✅ |
| CA-13 | service (`pontuacao.alterada`, sem os valores) | ✅ |
| CA-14 | e2e (doador e instituição nas três rotas, e sem sessão) | ✅ |
| CA-15 | 👁 uma coluna abaixo de `sm`; conferir em 360 px na homologação | 👁 |

Notas:

- **Busca da configuração:** a tela não busca de novo ao voltar para a aba; os campos só trocam depois de salvar, para o aviso do CA-7 aparecer.
- **Mesmos valores:** salvar sem mudar nada não grava versão nem log, para o histórico não ganhar uma linha vazia; a tela mostra "Configuração salva." do mesmo jeito.
- **Regras puras:** `escolher`, `pontuacao` e `prazoParaResponder` recebem a configuração, com os valores iniciais como padrão; a rodada passa sempre a atual. O `PESOS` virou o nome dos pesos iniciais.
- **Código compartilhado:** a trava de transação do PostgreSQL saiu do `AdminsService` para `compartilhado/prisma/travas.ts`, porque a pontuação também a usa.
- **e2e:** a configuração vale para o banco inteiro; o `pontuacao.e2e-spec.ts` a apaga antes de cada teste e no fim, para não mudar os outros e2e.

