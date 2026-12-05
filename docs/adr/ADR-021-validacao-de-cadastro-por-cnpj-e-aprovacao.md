# ADR-021 · Validar o cadastro pelo CNPJ na BrasilAPI e pela aprovação do admin

- **Situação:** aceita
- **Data:** 2026-12-05
- **Decisores:** dono do projeto
- **Relacionadas:** #23, ADR-008, ADR-012, ADR-015, ADR-020

## Contexto

Só estabelecimentos e instituições reais devem doar e receber. O dono escolheu a consulta automática do CNPJ mais a aprovação de um admin (perfil do ADR-012).

## Decisão

- No cadastro de empresa ou instituição, a api consulta o CNPJ na BrasilAPI (`/api/cnpj/v1/{cnpj}`, pública e gratuita) e exige **situação cadastral ativa**. Razão social e endereço vêm preenchidos da consulta.
- Instituição precisa ter natureza jurídica de entidade sem fins lucrativos (associação, fundação, organização religiosa); a lista de códigos fica na spec do cadastro.
- O cadastro fica **pendente** até um admin aprovar ou recusar, com motivo. A pessoa é avisada por e-mail (ADR-015) e só usa a plataforma depois de aprovada.
- Se a BrasilAPI não responder, o cadastro fica pendente com a consulta marcada para nova tentativa; o admin não aprova sem a consulta feita.
- Um CNPJ tem um cadastro só; o resultado da consulta e a decisão do admin ficam registrados (quem, quando, motivo).
- Responsável técnico das instituições de saúde (ADR-020) é conferido pelo admin na mesma aprovação.
- O admin vê os dados das duas partes para aprovar, mas não participa da conexão (ADR-019).

## Alternativas consideradas

- **Só aprovação do admin:** sem dependência externa, mas mais trabalho e mais erro.
- **Só a consulta automática:** imediato, mas qualquer pessoa com o CNPJ de um terceiro se cadastra.
- **Api paga de CNPJ (Receita, Serpro):** mais garantia de disponibilidade, com custo; entra se a BrasilAPI falhar demais.

## Consequências

- **Ganhamos:** barra CNPJ inexistente ou baixado e entidade com fins lucrativos se passando por instituição; decisão humana registrada.
- **Pagamos:** dependência de um serviço público sem garantia; fila de aprovação para o admin.
- **Rever quando:** a BrasilAPI ficar instável ou o volume de cadastros passar do que o admin consegue aprovar.
- **Regra no código:** módulos `doadores` e `instituicoes` e a fila de aprovação da api; C1 em `docs/arquitetura/`.
