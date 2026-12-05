# ADR-017 · Fazer backup do banco com pg_dump e restic, com cópia fora do servidor

- **Situação:** aceita; o backup principal passou a ser o do CloudNativePG pelo ADR-025, e este dump continua como cópia independente
- **Data:** 2026-12-04
- **Decisores:** dono do projeto
- **Relacionadas:** #15, ADR-008, ADR-010, ADR-014

## Contexto

Os bancos rodam num servidor próprio (ADR-010), ponto único de falha. Uma cópia no mesmo disco não protege contra perda do servidor, e os dados são sensíveis (ADR-008, LGPD), então a cópia precisa ser cifrada. O estado do Terraform também precisa de backup.

## Decisão

- **O que:** o banco de produção, todo dia às 3h, com `pg_dump --format=custom`; o estado do Terraform junto. Homologação não tem backup: é recriável e não guarda dado real.
- **Como:** um container de backup gerenciado pelo Terraform (imagem com `pg_dump` 17, restic e agendador), na rede interna de produção.
- **Para onde:** um repositório restic, cifrado no servidor antes de sair, num bucket do Cloudflare R2 (compatível com S3, 10 GB gratuitos e sem custo de saída), fora do servidor. Os três últimos dumps ficam também no servidor, para restauração rápida.
- **Retenção:** 7 diários, 4 semanais e 6 mensais (`restic forget --prune`).
- **Teste de restauração:** toda semana, o job restaura o último backup num PostgreSQL descartável, confere se as tabelas e as migrations batem e o apaga. Dado de produção nunca é restaurado em homologação.
- **Aviso:** o job registra o resultado no log (Loki); o Grafana alerta se não houver backup com sucesso há mais de 26 horas ou se o teste de restauração falhar (ADR-014).
- **Metas:** perda máxima de 24 horas de dados (RPO) e volta em até 2 horas (RTO), com o passo a passo de restauração em `docs/agentes/infra.md`.
- Senha do restic e credenciais do armazenamento em secrets (`PRODUCAO_BACKUP_*`); a senha do restic também guardada pelo dono fora do GitHub, porque sem ela o backup não abre.

## Alternativas consideradas

- **Só snapshot do volume ou do servidor:** pega o banco no meio de uma escrita e fica no mesmo provedor.
- **pgBackRest com arquivamento de WAL:** perda de minutos em vez de um dia e restauração em qualquer instante, mas bem mais complexo de operar; entra se o RPO de 24 horas não bastar.
- **Backblaze B2:** também barato e compatível com S3, mas cobra a saída acima da franquia; o R2 não cobra.
- **Cópia para o Google Drive ou outro disco do dono (rclone):** gratuito, mas depende de conta pessoal e de máquina ligada.

## Consequências

- **Ganhamos:** o banco sobrevive à perda do servidor; cópia cifrada; restauração testada toda semana, não só no dia do problema.
- **Pagamos:** um container e um serviço de armazenamento a mais; até 24 horas de dados perdidos no pior caso.
- **Rever quando:** o volume de dados ou a criticidade pedirem RPO menor (pgBackRest).
- **Regra no código:** `infra/terraform/modulos/backup`, `docs/agentes/infra.md`.
