# Um ambiente do Elos no servidor (ADR-010, ADR-032): PostgreSQL 17 com um database e um usuário
# por serviço, api e web. O banco fica numa rede interna, sem saída; a api e o web também entram
# na rede de borda, onde o nginx os encontra por <ambiente>-api e <ambiente>-web.

locals {
  prefixo = "elos-${var.nome}"
  # Um database e um usuário por serviço. entregas e simulador_entregas ficam prontos para
  # quando esses apps existirem
  databases = ["elos", "entregas", "simulador_entregas"]
}

resource "random_password" "database" {
  for_each = toset(local.databases)
  length   = 32
  special  = false
}

# Assina o JWT do cookie de acesso (ADR-012). Trocá-lo encerra todas as sessões do ambiente
resource "random_password" "jwt" {
  length  = 64
  special = false
}

resource "docker_network" "interna" {
  name     = "${local.prefixo}-interna"
  internal = true
}

resource "docker_volume" "banco" {
  name = "${local.prefixo}-banco"

  lifecycle {
    prevent_destroy = true
  }
}

resource "docker_image" "postgres" {
  name         = "postgres:17-alpine"
  keep_locally = true
}

resource "docker_image" "api" {
  name         = var.imagem_da_api
  keep_locally = true
}

resource "docker_image" "web" {
  name         = var.imagem_do_web
  keep_locally = true
}

resource "docker_container" "banco" {
  name    = "${local.prefixo}-banco"
  image   = docker_image.postgres.image_id
  restart = "unless-stopped"
  wait    = true

  # O Alloy só coleta os containers com elos.servico (#19)
  labels {
    label = "elos.ambiente"
    value = var.nome
  }

  labels {
    label = "elos.servico"
    value = "banco"
  }

  env = concat(
    ["POSTGRES_USER=postgres", "POSTGRES_PASSWORD=${var.senha_do_postgres}"],
    [for db in local.databases : "SENHA_DE_${upper(db)}=${random_password.database[db].result}"],
  )

  # Só roda com o volume vazio: trocar as senhas depois exige ALTER USER à mão
  upload {
    file       = "/docker-entrypoint-initdb.d/10-databases.sh"
    executable = true
    content = templatefile("${path.module}/databases.sh.tftpl", {
      databases = local.databases
    })
  }

  volumes {
    volume_name    = docker_volume.banco.name
    container_path = "/var/lib/postgresql/data"
  }

  networks_advanced {
    name    = docker_network.interna.name
    aliases = ["banco"]
  }

  healthcheck {
    test         = ["CMD-SHELL", "pg_isready -U postgres"]
    interval     = "5s"
    timeout      = "3s"
    retries      = 10
    start_period = "10s"
  }
}

resource "docker_container" "api" {
  name      = "${local.prefixo}-api"
  image     = docker_image.api.image_id
  restart   = "unless-stopped"
  read_only = true
  tmpfs     = { "/tmp" = "rw,noexec,nosuid" }

  labels {
    label = "elos.ambiente"
    value = var.nome
  }

  labels {
    label = "elos.servico"
    value = "api"
  }

  # A imagem roda o prisma migrate deploy antes de subir (ADR-010), sem root (distroless nonroot)
  env = [
    "DATABASE_URL=postgresql://elos:${random_password.database["elos"].result}@banco:5432/elos",
    "PORT=3000",
    "AMBIENTE=${var.nome}",
    "WEB_URL=https://${var.dominio}",
    "JWT_SEGREDO=${random_password.jwt.result}",
    "RESEND_CHAVE=${var.chave_do_resend}",
    "EMAIL_REMETENTE=${var.remetente_dos_emails}",
    # A api só lê a lista em homologação; em produção, o e-mail vai para quem se cadastrou
    "EMAIL_DESTINOS_PERMITIDOS=${var.nome == "homologacao" ? var.destinos_permitidos : ""}",
    # Métricas por OTLP ao Alloy, pela rede de telemetria (ADR-024)
    "OTEL_EXPORTER_OTLP_ENDPOINT=${var.rede_de_telemetria != "" ? "http://alloy:4318" : ""}",
  ]

  networks_advanced {
    name = docker_network.interna.name
  }

  networks_advanced {
    name    = var.rede_de_borda
    aliases = ["${var.nome}-api"]
  }

  # Só a api e o Alloy: a api não alcança o Loki, o Prometheus nem o Grafana
  dynamic "networks_advanced" {
    for_each = var.rede_de_telemetria != "" ? [var.rede_de_telemetria] : []
    content {
      name = networks_advanced.value
    }
  }

  healthcheck {
    test         = ["CMD", "node", "-e", "fetch('http://localhost:3000/saude').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
    interval     = "10s"
    timeout      = "3s"
    retries      = 6
    start_period = "30s"
  }

  depends_on = [docker_container.banco]
}

resource "docker_container" "web" {
  name      = "${local.prefixo}-web"
  image     = docker_image.web.image_id
  restart   = "unless-stopped"
  read_only = true
  tmpfs     = { "/tmp" = "rw,noexec,nosuid" }

  labels {
    label = "elos.ambiente"
    value = var.nome
  }

  labels {
    label = "elos.servico"
    value = "web"
  }

  networks_advanced {
    name    = var.rede_de_borda
    aliases = ["${var.nome}-web"]
  }

  healthcheck {
    # 127.0.0.1, não localhost: na imagem do web o localhost resolve primeiro para o IPv6, onde o
    # nginx não escuta
    test     = ["CMD", "wget", "-q", "--spider", "http://127.0.0.1:8080/"]
    interval = "10s"
    timeout  = "3s"
    retries  = 3
  }
}
