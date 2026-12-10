#!/bin/sh
# Lê uma saída de um estado do Terraform no servidor, como o aplicar.sh roda o apply. Uso, como o
# usuário do runner: infra/terraform/saida.sh homologacao senha_do_operador_do_simulador
set -eu

estado="${1:?Informe o estado: homologacao ou producao}"
saida="${2:?Informe a saída}"
raiz="$(cd "$(dirname "$0")" && pwd)"
pasta_do_projeto=/srv/elos

docker run --rm \
  --user "$(id -u):$(stat -c %g /var/run/docker.sock)" \
  -e HOME=/tmp -e TF_IN_AUTOMATION=1 \
  -e TF_PLUGIN_CACHE_DIR="$pasta_do_projeto/terraform/plugins" \
  -v "$pasta_do_projeto:$pasta_do_projeto" \
  -v "$raiz:$raiz" -w "$raiz/$estado" \
  --entrypoint sh hashicorp/terraform:1.17.3 -c 'terraform init -input=false -no-color >/dev/null && terraform output -raw "$0"' "$saida"
echo
