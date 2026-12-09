#!/bin/sh
# Backup do banco de produção (ADR-017, #21). Comandos:
#   backup.sh agendar   todo dia às 3h de Fortaleza (6h UTC); aos domingos, também o teste de restauração
#   backup.sh agora     um backup na hora
#   backup.sh testar    restaura o último backup num PostgreSQL descartável e confere
# Do ambiente: PGHOST, PGUSER e PGPASSWORD (o banco), DATABASES (separados por espaço),
# RESTIC_REPOSITORY, RESTIC_PASSWORD, AWS_ACCESS_KEY_ID e AWS_SECRET_ACCESS_KEY (o R2).
# Cada resultado sai numa linha JSON, que o Loki guarda e os alertas do Grafana leem.
set -eu

PASTA=/backups
GUARDAR_NO_SERVIDOR=3
HOST_DO_RESTIC=elos-producao
export RESTIC_CACHE_DIR="$PASTA/.cache"

log() {
  printf '{"nivel":"%s","msg":"%s","hora":"%s"%s}\n' "$1" "$2" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "${3:+,$3}"
}

preparar_repositorio() {
  restic cat config >/dev/null 2>&1 || restic init >/dev/null
}

fazer_backup() {
  inicio=$(date +%s)
  pasta="$PASTA/$(date -u +%Y%m%dT%H%M%SZ)"
  mkdir -p "$pasta"
  for database in $DATABASES; do
    pg_dump --format=custom --file="$pasta/$database.dump" "$database"
  done
  # O estado do Terraform tem os ids e as senhas geradas dos containers: sem ele, reconstruir o
  # servidor recria tudo com senhas novas
  if ls /estado/*.tfstate >/dev/null 2>&1; then
    mkdir -p "$pasta/terraform"
    cp /estado/*.tfstate "$pasta/terraform/"
  else
    log aviso backup.sem-estado-do-terraform
  fi

  preparar_repositorio
  restic backup --quiet --host "$HOST_DO_RESTIC" --tag diario "$pasta"
  # Cada backup tem uma pasta com a data: a retenção agrupa pelo host e pela tag, não pela pasta
  restic forget --quiet --prune --host "$HOST_DO_RESTIC" --group-by host,tags \
    --keep-daily 7 --keep-weekly 4 --keep-monthly 6

  ls -1d "$PASTA"/2* | sort -r | tail -n +$((GUARDAR_NO_SERVIDOR + 1)) | xargs -r rm -rf
  bytes=$(du -sk "$pasta" | cut -f1)
  log info backup.concluido "\"kb\":$bytes,\"duracaoS\":$(($(date +%s) - inicio))"
}

testar_restauracao() {
  inicio=$(date +%s)
  teste=$(mktemp -d /tmp/restauracao-XXXXXX)
  # O PostgreSQL descartável escuta só no socket da pasta do teste; -h e -U em todo comando, para
  # nada ir ao banco de produção por engano
  conectar="-h $teste -U teste"
  limpar() {
    pg_ctl -D "$teste/dados" -m immediate stop >/dev/null 2>&1 || true
    rm -rf "$teste"
  }
  trap limpar EXIT

  restic restore latest --quiet --host "$HOST_DO_RESTIC" --target "$teste/restaurado" >/dev/null
  dump=$(find "$teste/restaurado" -name elos.dump | head -n 1)
  [ -n "$dump" ] || { log erro restauracao.falhou '"motivo":"sem elos.dump no backup"'; exit 1; }

  initdb --pgdata="$teste/dados" --username=teste --auth=trust >/dev/null 2>&1
  pg_ctl -D "$teste/dados" -l "$teste/postgres.log" -o "-k $teste -c listen_addresses=''" -w start >/dev/null
  # shellcheck disable=SC2086 # conectar tem duas opções
  createdb $conectar elos
  # shellcheck disable=SC2086
  pg_restore $conectar --dbname=elos --no-owner --no-acl "$dump"
  # shellcheck disable=SC2086
  tabelas=$(psql $conectar -d elos -Atc "select count(*) from information_schema.tables where table_schema = 'public'")
  # shellcheck disable=SC2086
  migrations=$(psql $conectar -d elos -Atc "select count(*) from _prisma_migrations where finished_at is not null")

  if [ "$tabelas" -lt 1 ] || [ "$migrations" -lt 1 ]; then
    log erro restauracao.falhou "\"tabelas\":$tabelas,\"migrations\":$migrations"
    exit 1
  fi
  log info restauracao.conferida "\"tabelas\":$tabelas,\"migrations\":$migrations,\"duracaoS\":$(($(date +%s) - inicio))"
}

# Cada execução num processo próprio: com o set -e valendo, a falha de um passo para o backup, e o
# agendador registra o erro e continua
rodar() {
  "$0" "$1" || log erro "$2"
}

segundos_ate_as_3h() {
  agora=$(date -u +%s)
  alvo=$(date -u -d "$(date -u +%Y-%m-%d) 06:00:00" +%s)
  [ "$alvo" -gt "$agora" ] || alvo=$((alvo + 86400))
  echo $((alvo - agora))
}

agendar() {
  log info backup.agendado
  # Container novo ou parado por mais de um dia: o backup sai na hora, sem esperar as 3h
  ultimo=$(ls -1d "$PASTA"/2* 2>/dev/null | sort | tail -n 1)
  if [ -z "$ultimo" ] || [ -n "$(find "$ultimo" -maxdepth 0 -mmin +1440)" ]; then
    rodar agora backup.falhou
  fi
  while true; do
    sleep "$(segundos_ate_as_3h)"
    rodar agora backup.falhou
    # Domingo em UTC às 6h é domingo às 3h em Fortaleza
    if [ "$(date -u +%u)" = 7 ]; then rodar testar restauracao.falhou; fi
  done
}

case "${1:-}" in
  agendar) agendar ;;
  agora) fazer_backup ;;
  testar) testar_restauracao ;;
  *)
    echo "Uso: backup.sh agendar | agora | testar" >&2
    exit 1
    ;;
esac
