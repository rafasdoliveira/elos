# Estado observabilidade do servidor (ADR-014, #19): Loki, Alloy e Grafana, compartilhados pelos dois
# ambientes, com os mesmos arquivos de infra/observabilidade que o perfil "observabilidade" do
# docker-compose.yml usa. Depende do estado base (rede de borda, onde o nginx acha o Grafana).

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
    path = "/srv/elos/terraform/observabilidade.tfstate"
  }
}

provider "docker" {}

locals {
  # Os ambientes cujo PostgreSQL o Alloy coleta (ADR-024)
  ambientes       = toset(["homologacao", "producao"])
  configuracao    = "${path.module}/../../observabilidade"
  paineis         = fileset("${local.configuracao}/grafana/paineis", "*.json")
  provisionamento = fileset("${local.configuracao}/grafana/provisionamento", "**/*.yaml")
}

# Interna: o Loki e o Alloy não saem para a internet. O Grafana também entra na rede de borda, para
# o nginx chegar a ele e para ele enviar os e-mails dos alertas
resource "docker_network" "observabilidade" {
  name     = "elos-observabilidade"
  internal = true
}

resource "docker_image" "loki" {
  name         = "grafana/loki:3.7.11"
  keep_locally = true
}

resource "docker_image" "alloy" {
  name         = "grafana/alloy:v1.22.0"
  keep_locally = true
}

resource "docker_image" "prometheus" {
  name         = "prom/prometheus:v3.16.0"
  keep_locally = true
}

resource "docker_image" "grafana" {
  name         = "grafana/grafana:13.3.2"
  keep_locally = true
}

resource "docker_volume" "loki" {
  name = "elos-loki"
}

# Posição de leitura de cada container: num restart, o Alloy não reenvia os logs
resource "docker_volume" "alloy" {
  name = "elos-alloy"
}

resource "docker_volume" "grafana" {
  name = "elos-grafana"
}

resource "docker_volume" "prometheus" {
  name = "elos-prometheus"
}

# Só a api de cada ambiente e o Alloy, que recebe as métricas por OTLP (ADR-024). Interna e
# separada da rede da observabilidade: a api não alcança o Loki, o Prometheus nem o Grafana
resource "docker_network" "telemetria" {
  name     = "elos-telemetria"
  internal = true
}

# Uma rede por ambiente, só com o banco dele e o Alloy, sem saída (ADR-024, #175): o Alloy não
# alcança a api nem os outros serviços, e os bancos dos dois ambientes não se enxergam. O banco
# entra nela pelo estado do ambiente, aplicado depois deste
resource "docker_network" "monitoracao" {
  for_each = local.ambientes
  name     = "elos-monitoracao-${each.key}"
  internal = true
}

# A senha do usuário monitoracao de cada PostgreSQL, que o estado do ambiente lê deste para criar o
# usuário. Fica só nos estados, no servidor
resource "random_password" "monitoracao" {
  for_each = local.ambientes
  length   = 32
  special  = false
}

# Recebe só do Alloy, por remote write; sem scrape dos serviços e sem porta publicada (ADR-024).
# 30 dias, com no máximo 10 GB em disco
resource "docker_container" "prometheus" {
  name    = "elos-prometheus"
  image   = docker_image.prometheus.image_id
  restart = "unless-stopped"
  command = [
    "--config.file=/etc/prometheus/elos.yml",
    "--storage.tsdb.path=/prometheus",
    "--storage.tsdb.retention.time=30d",
    "--storage.tsdb.retention.size=10GB",
    "--web.enable-remote-write-receiver",
  ]

  upload {
    file    = "/etc/prometheus/elos.yml"
    content = file("${local.configuracao}/prometheus.yml")
  }

  volumes {
    volume_name    = docker_volume.prometheus.name
    container_path = "/prometheus"
  }

  networks_advanced {
    name    = docker_network.observabilidade.name
    aliases = ["prometheus"]
  }
}

# Sem porta publicada: só o Alloy escreve e só o Grafana lê, pelo nome loki na rede interna
resource "docker_container" "loki" {
  name    = "elos-loki"
  image   = docker_image.loki.image_id
  restart = "unless-stopped"
  command = ["-config.file=/etc/loki/elos.yaml"]

  upload {
    file    = "/etc/loki/elos.yaml"
    content = file("${local.configuracao}/loki.yaml")
  }

  volumes {
    volume_name    = docker_volume.loki.name
    container_path = "/loki"
  }

  networks_advanced {
    name    = docker_network.observabilidade.name
    aliases = ["loki"]
  }
}

# Lê os logs pelo socket do Docker. Quem tem o socket manda no Docker do servidor, como root, mesmo
# montado só leitura: por isso o Alloy fica só na rede interna, sem saída para a internet
resource "docker_container" "alloy" {
  name    = "elos-alloy"
  image   = docker_image.alloy.image_id
  restart = "unless-stopped"
  # A pasta inteira: o Alloy junta os arquivos .alloy dela numa configuração só
  command = ["run", "--storage.path=/var/lib/alloy/data", "/etc/alloy"]

  # Conexão de cada PostgreSQL, só com o usuário de estatísticas, lida pelo postgres.alloy
  env = [for ambiente in local.ambientes :
    "ELOS_POSTGRES_${upper(ambiente)}=postgresql://monitoracao:${random_password.monitoracao[ambiente].result}@elos-${ambiente}-banco:5432/postgres?sslmode=disable"
  ]

  upload {
    file    = "/etc/alloy/elos.alloy"
    content = file("${local.configuracao}/config.alloy")
  }

  upload {
    file    = "/etc/alloy/postgres.alloy"
    content = file("${local.configuracao}/postgres.alloy")
  }

  volumes {
    host_path      = "/var/run/docker.sock"
    container_path = "/var/run/docker.sock"
    read_only      = true
  }

  volumes {
    volume_name    = docker_volume.alloy.name
    container_path = "/var/lib/alloy/data"
  }

  # Métricas do servidor e dos containers (ADR-024), tudo só leitura. O socket do containerd é
  # por onde o cAdvisor lista os containers do Docker; dá o mesmo poder que o do Docker
  dynamic "volumes" {
    for_each = {
      "/proc"                           = "/host/proc"
      "/sys"                            = "/host/sys"
      "/"                               = "/host/root"
      "/var/lib/docker"                 = "/var/lib/docker"
      "/sys/fs/cgroup"                  = "/sys/fs/cgroup"
      "/run/containerd/containerd.sock" = "/run/containerd/containerd.sock"
    }
    content {
      host_path      = volumes.key
      container_path = volumes.value
      read_only      = true
    }
  }

  networks_advanced {
    name = docker_network.observabilidade.name
  }

  networks_advanced {
    name    = docker_network.telemetria.name
    aliases = ["alloy"]
  }

  dynamic "networks_advanced" {
    for_each = docker_network.monitoracao
    content {
      name = networks_advanced.value.name
    }
  }

  depends_on = [docker_container.loki, docker_container.prometheus]
}

resource "docker_container" "grafana" {
  name    = "elos-grafana"
  image   = docker_image.grafana.image_id
  restart = "unless-stopped"

  env = [
    "GF_SERVER_ROOT_URL=https://${var.dominio_do_grafana}",
    "GF_SECURITY_ADMIN_USER=admin",
    "GF_SECURITY_ADMIN_PASSWORD=${var.senha_do_grafana}",
    "GF_SECURITY_COOKIE_SECURE=true",
    "GF_SECURITY_DISABLE_GRAVATAR=true",
    "GF_AUTH_ANONYMOUS_ENABLED=false",
    "GF_USERS_ALLOW_SIGN_UP=false",
    "GF_ANALYTICS_REPORTING_ENABLED=false",
    "GF_ANALYTICS_CHECK_FOR_UPDATES=false",
    "GF_NEWS_NEWS_FEED_ENABLED=false",
    # SMTP do Resend (ADR-015); sem a chave, os alertas aparecem só na tela
    "GF_SMTP_ENABLED=${var.chave_do_resend != "" ? "true" : "false"}",
    "GF_SMTP_HOST=smtp.resend.com:465",
    "GF_SMTP_USER=resend",
    "GF_SMTP_PASSWORD=${var.chave_do_resend}",
    "GF_SMTP_FROM_ADDRESS=${var.remetente_dos_alertas}",
    "GF_SMTP_FROM_NAME=Alertas do Elos",
    "ALERTAS_EMAIL=${var.email_dos_alertas}",
  ]

  dynamic "upload" {
    for_each = local.provisionamento
    content {
      file    = "/etc/grafana/provisioning/${upload.value}"
      content = file("${local.configuracao}/grafana/provisionamento/${upload.value}")
    }
  }

  dynamic "upload" {
    for_each = local.paineis
    content {
      file    = "/etc/grafana/paineis/${upload.value}"
      content = file("${local.configuracao}/grafana/paineis/${upload.value}")
    }
  }

  volumes {
    volume_name    = docker_volume.grafana.name
    container_path = "/var/lib/grafana"
  }

  networks_advanced {
    name = docker_network.observabilidade.name
  }

  # O nginx de borda o acha por este nome (borda.conf.tftpl)
  networks_advanced {
    name    = var.rede_de_borda
    aliases = ["elos-grafana"]
  }

  healthcheck {
    test     = ["CMD", "wget", "-q", "-O", "/dev/null", "http://127.0.0.1:3000/api/health"]
    interval = "10s"
    timeout  = "3s"
    retries  = 6
  }

  depends_on = [docker_container.loki, docker_container.prometheus]
}

output "redes_de_monitoracao" {
  description = "Rede de monitoração de cada ambiente, onde o Alloy acha o banco dele (ADR-024)"
  value       = { for ambiente, rede in docker_network.monitoracao : ambiente => rede.name }
}

output "senhas_de_monitoracao" {
  description = "Senha do usuário monitoracao do PostgreSQL de cada ambiente, lida pelo estado do ambiente"
  value       = { for ambiente, senha in random_password.monitoracao : ambiente => senha.result }
  sensitive   = true
}
