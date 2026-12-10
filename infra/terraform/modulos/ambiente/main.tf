# Um ambiente do Elos no servidor (ADR-010, ADR-032): PostgreSQL 17 com um database e um usuário
# por serviço, api, web, serviço de entregas e simulador. O banco, as entregas e o simulador ficam
# só na rede interna, sem saída; a api e o web também entram na rede de borda, onde o nginx os
# encontra por <ambiente>-api e <ambiente>-web.

locals {
  prefixo = "elos-${var.nome}"
  # Um database e um usuário por serviço (ADR-018, ADR-022)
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

# Token de serviço entre a api e o serviço de entregas, nos dois sentidos (ADR-018)
resource "random_password" "token_das_entregas" {
  length  = 48
  special = false
}

# Chave de API do simulador, que só o serviço de entregas usa (ADR-022)
resource "random_password" "chave_do_simulador" {
  length  = 48
  special = false
}

# Assina os avisos do simulador ao serviço de entregas, conferidos do outro lado (SPEC-023)
resource "random_password" "segredo_do_webhook" {
  length  = 48
  special = false
}

# Único operador do painel do simulador (SPEC-024): a senha é sorteada aqui e lida no servidor pela
# saída senha_do_operador_do_simulador (docs/agentes/infra.md); o simulador recebe só o hash argon2id
resource "random_password" "senha_do_operador" {
  length  = 24
  special = false
}

# Sal fixo do hash: com a mesma senha, o hash não muda a cada deploy e o simulador não é recriado
resource "random_password" "sal_do_operador" {
  length  = 22
  special = false
}

# O Terraform não tem argon2: um container de uma vez só, com a imagem da api (que já traz o argon2),
# calcula o hash e o devolve na saída dele, sem rede
resource "docker_container" "hash_do_operador" {
  name         = "${local.prefixo}-hash-do-operador"
  image        = docker_image.api.image_id
  command      = ["-e", "const a = require('argon2'); a.hash(process.env.SENHA, { type: a.argon2id, salt: Buffer.from(process.env.SAL) }).then((h) => process.stdout.write(h))"]
  env          = ["SENHA=${random_password.senha_do_operador.result}", "SAL=${random_password.sal_do_operador.result}"]
  network_mode = "none"
  read_only    = true
  attach       = true
  logs         = true
  must_run     = false
  tty          = true

  lifecycle {
    # A imagem nova da api, a cada deploy, não refaz o hash: ele só muda com a senha ou o sal
    ignore_changes = [image]

    postcondition {
      condition     = can(regex("^\\$argon2id\\$v=\\d+\\$m=\\d+,t=\\d+,p=\\d+\\$[A-Za-z0-9+/]+\\$[A-Za-z0-9+/]+$", trimspace(self.container_logs)))
      error_message = "O hash da senha do operador do simulador não saiu no formato argon2id."
    }
  }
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

resource "docker_image" "entregas" {
  name         = var.imagem_das_entregas
  keep_locally = true
}

resource "docker_image" "simulador" {
  name         = var.imagem_do_simulador
  keep_locally = true
}

resource "docker_container" "banco" {
  name    = "${local.prefixo}-banco"
  image   = docker_image.postgres.image_id
  restart = "unless-stopped"
  wait    = true
  # Sem ele, o provider remove o container à força e o PostgreSQL não desliga de forma limpa
  destroy_grace_seconds = 60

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

  # Só o banco e o Alloy nesta rede, sem saída: o Alloy não alcança a api nem os outros serviços
  dynamic "networks_advanced" {
    for_each = var.rede_de_monitoracao != "" ? [var.rede_de_monitoracao] : []
    content {
      name = networks_advanced.value
    }
  }

  healthcheck {
    test         = ["CMD-SHELL", "pg_isready -U postgres"]
    interval     = "5s"
    timeout      = "3s"
    retries      = 10
    start_period = "10s"
  }
}

# O usuário de monitoração (ADR-024): um container de uma vez só, com o psql da imagem do banco, pela
# rede interna. Refeito quando a senha dele, a do superusuário ou o SQL mudam
resource "docker_container" "usuario_de_monitoracao" {
  count    = var.senha_de_monitoracao != "" ? 1 : 0
  name     = "${local.prefixo}-usuario-de-monitoracao"
  image    = docker_image.postgres.image_id
  command  = ["psql", "-h", "banco", "-U", "postgres", "-d", "postgres", "-X", "-q", "-f", "/monitoracao.sql"]
  env      = ["PGPASSWORD=${var.senha_do_postgres}", "SENHA_DE_MONITORACAO=${var.senha_de_monitoracao}"]
  attach   = true
  logs     = true
  must_run = false
  tty      = true

  upload {
    file    = "/monitoracao.sql"
    content = file("${path.module}/monitoracao.sql")
  }

  networks_advanced {
    name = docker_network.interna.name
  }

  lifecycle {
    # A imagem nova do PostgreSQL não refaz o usuário
    ignore_changes = [image]

    postcondition {
      condition     = strcontains(self.container_logs, "monitoracao pronta")
      error_message = "O usuário de monitoração do PostgreSQL não foi criado; veja os logs do container."
    }
  }

  depends_on = [docker_container.banco]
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
    # Serviço de entregas pela rede interna (ADR-018, SPEC-019)
    "ENTREGAS_URL=http://entregas:3001",
    "ENTREGAS_TOKEN=${random_password.token_das_entregas.result}",
  ]

  # O serviço de entregas avisa a api por "api", na rede interna
  networks_advanced {
    name    = docker_network.interna.name
    aliases = ["api"]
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

# Serviço de entregas (ADR-018): só na rede interna, com a api, o banco e o simulador
resource "docker_container" "entregas" {
  name      = "${local.prefixo}-entregas"
  image     = docker_image.entregas.image_id
  restart   = "unless-stopped"
  read_only = true
  tmpfs     = { "/tmp" = "rw,noexec,nosuid" }

  labels {
    label = "elos.ambiente"
    value = var.nome
  }

  labels {
    label = "elos.servico"
    value = "entregas"
  }

  env = [
    "ENTREGAS_DATABASE_URL=postgresql://entregas:${random_password.database["entregas"].result}@banco:5432/entregas",
    "ENTREGAS_PORTA=3001",
    "ENTREGAS_TOKEN=${random_password.token_das_entregas.result}",
    "API_URL=http://api:3000",
    "SIMULADOR_URL=http://simulador:3002",
    "SIMULADOR_CHAVE_DE_API=${random_password.chave_do_simulador.result}",
    "SIMULADOR_SEGREDO_DO_WEBHOOK=${random_password.segredo_do_webhook.result}",
    "AMBIENTE=${var.nome}",
  ]

  networks_advanced {
    name    = docker_network.interna.name
    aliases = ["entregas"]
  }

  healthcheck {
    test         = ["CMD", "node", "-e", "fetch('http://localhost:3001/saude').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
    interval     = "10s"
    timeout      = "3s"
    retries      = 6
    start_period = "30s"
  }

  depends_on = [docker_container.banco]
}

# Plataforma de entrega simulada (ADR-022), tratada como sistema externo: só na rede interna
resource "docker_container" "simulador" {
  name      = "${local.prefixo}-simulador"
  image     = docker_image.simulador.image_id
  restart   = "unless-stopped"
  read_only = true
  tmpfs     = { "/tmp" = "rw,noexec,nosuid" }

  labels {
    label = "elos.ambiente"
    value = var.nome
  }

  labels {
    label = "elos.servico"
    value = "simulador"
  }

  env = [
    "SIMULADOR_DATABASE_URL=postgresql://simulador_entregas:${random_password.database["simulador_entregas"].result}@banco:5432/simulador_entregas",
    "SIMULADOR_PORTA=3002",
    "SIMULADOR_CHAVE_DE_API=${random_password.chave_do_simulador.result}",
    # Para onde vão os avisos assinados de mudança de situação (SPEC-023)
    "ENTREGAS_URL=http://entregas:3001",
    "SIMULADOR_SEGREDO_DO_WEBHOOK=${random_password.segredo_do_webhook.result}",
    # Operador do painel (SPEC-024)
    "SIMULADOR_OPERADOR_USUARIO=operador",
    "SIMULADOR_OPERADOR_SENHA_HASH=${trimspace(docker_container.hash_do_operador.container_logs)}",
    "AMBIENTE=${var.nome}",
  ]

  networks_advanced {
    name    = docker_network.interna.name
    aliases = ["simulador"]
  }

  # Só para o nginx de borda chegar ao painel do operador (SPEC-024, ADR-034); a API do provedor
  # (/cotacoes, /pedidos) a borda não encaminha
  networks_advanced {
    name    = var.rede_de_borda
    aliases = ["${var.nome}-simulador"]
  }

  # Sem rota de saúde no simulador: basta a porta aceitar conexão
  healthcheck {
    test         = ["CMD", "node", "-e", "require('node:net').connect(3002, '127.0.0.1').on('connect', () => process.exit(0)).on('error', () => process.exit(1))"]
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
