# Backup do banco de produção (ADR-017, #21): o pg_dump e o PostgreSQL do teste de restauração
# vêm da mesma versão do banco (postgres:17-alpine), e o restic cifra e envia ao Cloudflare R2.
# Construída no servidor pelo Terraform (infra/terraform/producao), sem passar pelo GHCR.
FROM postgres:17-alpine

RUN apk add --no-cache restic

COPY --chmod=755 backup.sh /usr/local/bin/backup.sh

# O volume novo herda o dono desta pasta; o container roda sem root
RUN mkdir -p /backups && chown postgres:postgres /backups

USER postgres
WORKDIR /backups

ENTRYPOINT ["/usr/local/bin/backup.sh"]
CMD ["agendar"]
