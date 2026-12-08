# ADR-028 · Mostrar o impacto só em totais da plataforma e, para cada organização, só os próprios números

- **Situação:** aceita
- **Data:** 2026-12-05
- **Decisores:** dono do projeto
- **Proposta por:** @AMorlin
- **Aceita por:** @AMorlin, 2026-12-05 (ADR-031)
- **Relacionadas:** #42, ADR-008, ADR-019

## Contexto

O ADR-008 deixou em aberto se relatórios de impacto podem mostrar dados agregados por doador ou por instituição, e com qual agregação mínima. O protótipo não tem nenhuma tela de impacto. Ao mesmo tempo, o impacto é o principal argumento do produto: mostra a doadores e instituições que vale a pena usar a plataforma, e é o número que se apresenta na demonstração. Com poucas organizações cadastradas, qualquer número dividido por bairro, por categoria rara ou por período curto pode revelar quem doou para quem.

## Decisão

- **Impacto geral da plataforma:** quantidade doada (em kg ou unidades, por categoria), doações concluídas, instituições atendidas e estabelecimentos doadores ativos, por mês e no total. Aparece na tela de entrada (sem login) e no painel de todos os perfis. Só totais da plataforma inteira: nenhum número por doador, por instituição, por bairro ou por outra divisão geográfica.
- **Impacto próprio:** cada organização vê no próprio painel só os próprios números (o doador, o que doou; a instituição, o que recebeu), sem nada da outra parte.
- **Agregação mínima:** um total só aparece quando o período tem pelo menos **5 instituições atendidas e 5 doadores** com doação concluída; abaixo disso, a tela mostra "dados em formação". O mesmo vale para cada categoria.
- Os números saem só de conexões **concluídas** e são recalculados de hora em hora, não a cada doação, para que a mudança de um total não denuncie uma doação específica.
- Conversões como "refeições" ou "CO₂ evitado" só entram com a fonte do fator citada na spec; até lá, só kg e unidades.
- O admin vê os mesmos totais e a auditoria das conexões (ADR-019), nunca um ranking de organizações.

## Alternativas consideradas

- **Ranking público de doadores:** dá reconhecimento e engaja, mas premia a visibilidade, o contrário do que o ADR-008 protege, e expõe quem doa.
- **Totais por bairro ou por cidade:** mais interessantes para a imprensa e para parceiros, mas com poucas organizações por região identificam as partes.
- **Não mostrar impacto:** zero risco de identificação, mas tira o principal argumento do produto.

## Consequências

- **Ganhamos:** um número de impacto que pode ser mostrado em público sem revelar ninguém; responde a pergunta aberta do ADR-008.
- **Pagamos:**
  - o doador não ganha reconhecimento público individual, o que tira uma motivação para doar;
  - no começo, com menos de 5 organizações de cada lado, a tela mostra "dados em formação";
  - um cálculo periódico a mais na api.
- **Rever quando:** a plataforma tiver organizações suficientes para recortes regionais seguros, ou houver demanda por um certificado individual de doação (por exemplo, para o Selo Doador de Alimentos da Lei 15.224/2025), que exigiria um documento só do próprio doador.
- **Regra no código:** módulo de impacto da api e cartões no web (tela de entrada e painéis); spec do impacto; o agente `revisor-codigo` confere que nenhuma consulta de impacto agrupa por organização ou região.

---

Conferência antes de aceitar:

- [x] O contexto se entende sem ter participado da conversa
- [x] Há pelo menos uma alternativa real, com o motivo da recusa
- [x] Há pelo menos uma consequência negativa
- [x] A decisão diz onde é verificada (teste, lint, hook, AGENTS.md)
