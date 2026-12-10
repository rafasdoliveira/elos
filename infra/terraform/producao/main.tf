# Estado do ambiente de producao (ADR-010, ADR-032). Depende do estado base (rede de borda).

terraform {
  required_version = "~> 1.17"

  required_providers {
    docker = {
      source  = "kreuzwerker/docker"
      version = "~> 4.7"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.9"
    }
  }

  # No servidor; nunca no repositório (docs/agentes/infra.md)
  backend "local" {
    path = "/srv/elos/terraform/producao.tfstate"
  }
}

provider "docker" {}

variable "imagem_da_api" {
  description = "Imagem da api com a tag, escolhida pelo workflow de deploy (#13)"
  type        = string
}

variable "imagem_do_web" {
  description = "Imagem do web com a tag, escolhida pelo workflow de deploy (#13)"
  type        = string
}

variable "imagem_das_entregas" {
  description = "Imagem do serviço de entregas com a tag, escolhida pelo workflow de deploy"
  type        = string
}

variable "imagem_do_simulador" {
  description = "Imagem do simulador de entregas com a tag, escolhida pelo workflow de deploy"
  type        = string
}

variable "senha_do_postgres" {
  description = "Do secret PRODUCAO_POSTGRES_PASSWORD, como TF_VAR_senha_do_postgres"
  type        = string
  sensitive   = true
}

variable "chave_do_resend" {
  description = "Do secret PRODUCAO_RESEND_CHAVE, como TF_VAR_chave_do_resend. Vazia, a api só registra o e-mail no log"
  type        = string
  sensitive   = true
  default     = ""
}

# A rede e a senha do usuário de monitoração do PostgreSQL vêm do estado observabilidade, no mesmo
# servidor: nenhuma senha passa pelo GitHub nem pelo repositório (#175)
data "terraform_remote_state" "observabilidade" {
  backend = "local"

  config = {
    path = "/srv/elos/terraform/observabilidade.tfstate"
  }
}

module "ambiente" {
  source = "../modulos/ambiente"

  nome                = "producao"
  dominio             = "elos.amorlin.dev"
  imagem_da_api       = var.imagem_da_api
  imagem_do_web       = var.imagem_do_web
  imagem_das_entregas = var.imagem_das_entregas
  imagem_do_simulador = var.imagem_do_simulador
  senha_do_postgres   = var.senha_do_postgres
  chave_do_resend     = var.chave_do_resend

  # Do estado observabilidade, aplicado antes deste em todo deploy (ADR-024)
  # Sem as saídas (servidor novo, estado antigo), o ambiente sobe sem a monitoração
  rede_de_monitoracao  = try(data.terraform_remote_state.observabilidade.outputs.redes_de_monitoracao["producao"], "")
  senha_de_monitoracao = try(data.terraform_remote_state.observabilidade.outputs.senhas_de_monitoracao["producao"], "")
}

output "containers" {
  value = module.ambiente.containers
}

# Lida no servidor com infra/terraform/saida.sh (docs/agentes/infra.md)
output "senha_do_operador_do_simulador" {
  value     = module.ambiente.senha_do_operador_do_simulador
  sensitive = true
}

# Backup do banco (ADR-017, #21): pg_dump diário, cifrado pelo restic e enviado ao Cloudflare R2,
# com teste de restauração semanal. Só sobe com os secrets PRODUCAO_BACKUP_*; sem eles, o alerta
# "sem backup" do Grafana continua disparando
variable "repositorio_do_backup" {
  description = "Do secret PRODUCAO_BACKUP_REPOSITORIO: s3:https://<conta>.r2.cloudflarestorage.com/<bucket>"
  type        = string
  default     = ""
}

variable "chave_id_do_backup" {
  description = "Do secret PRODUCAO_BACKUP_CHAVE_ID: id da chave de acesso do R2, só com permissão no bucket"
  type        = string
  sensitive   = true
  default     = ""
}

variable "chave_secreta_do_backup" {
  description = "Do secret PRODUCAO_BACKUP_CHAVE_SECRETA"
  type        = string
  sensitive   = true
  default     = ""
}

variable "senha_do_restic" {
  description = "Do secret PRODUCAO_BACKUP_SENHA_RESTIC; o dono guarda uma cópia fora do GitHub (sem ela, o backup não abre)"
  type        = string
  sensitive   = true
  default     = ""
}

variable "grupo_do_estado" {
  description = "Grupo dono de /srv/elos/terraform, passado pelo aplicar.sh: o backup entra nele para ler os estados"
  type        = string
  default     = ""
}

locals {
  backup_ativo       = var.repositorio_do_backup != ""
  pasta_do_backup    = "${path.module}/../../backup"
  arquivos_do_backup = fileset(local.pasta_do_backup, "*")
}

# Rede só do backup, com saída para a internet: a rede interna do banco não tem
resource "docker_network" "backup" {
  count = local.backup_ativo ? 1 : 0
  name  = "elos-producao-backup"
}

resource "docker_volume" "backup" {
  count = local.backup_ativo ? 1 : 0
  name  = "elos-producao-backups"

  lifecycle {
    prevent_destroy = true
  }
}

resource "docker_image" "backup" {
  count = local.backup_ativo ? 1 : 0
  name  = "elos-backup:local"

  build {
    context = local.pasta_do_backup
  }

  # Constrói de novo quando o Dockerfile ou o script mudam
  triggers = {
    arquivos = sha1(join("", [for arquivo in local.arquivos_do_backup : filesha1("${local.pasta_do_backup}/${arquivo}")]))
  }
}

resource "docker_container" "backup" {
  count     = local.backup_ativo ? 1 : 0
  name      = "elos-producao-backup"
  image     = docker_image.backup[0].image_id
  restart   = "unless-stopped"
  read_only = true
  # O teste de restauração sobe um PostgreSQL descartável aqui
  tmpfs = { "/tmp" = "rw,noexec,nosuid,size=1g" }

  labels {
    label = "elos.ambiente"
    value = "producao"
  }

  labels {
    label = "elos.servico"
    value = "backup"
  }

  env = [
    "PGHOST=banco",
    "PGUSER=postgres",
    "PGPASSWORD=${var.senha_do_postgres}",
    "DATABASES=elos entregas simulador_entregas",
    "RESTIC_REPOSITORY=${var.repositorio_do_backup}",
    "RESTIC_PASSWORD=${var.senha_do_restic}",
    "AWS_ACCESS_KEY_ID=${var.chave_id_do_backup}",
    "AWS_SECRET_ACCESS_KEY=${var.chave_secreta_do_backup}",
  ]

  volumes {
    volume_name    = docker_volume.backup[0].name
    container_path = "/backups"
  }

  # A pasta dos estados só abre para o grupo do runner; o container roda como postgres (uid 70)
  group_add = var.grupo_do_estado == "" ? [] : [var.grupo_do_estado]

  # Os estados do Terraform, só leitura (docs/agentes/infra.md)
  volumes {
    host_path      = "/srv/elos/terraform"
    container_path = "/estado"
    read_only      = true
  }

  networks_advanced {
    name = module.ambiente.rede_interna
  }

  networks_advanced {
    name = docker_network.backup[0].name
  }
}
