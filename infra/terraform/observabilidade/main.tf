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
  }

  # No servidor; nunca no repositório (docs/agentes/infra.md)
  backend "local" {
    path = "/srv/elos/terraform/observabilidade.tfstate"
  }
}

provider "docker" {}

locals {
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
  command = ["run", "--storage.path=/var/lib/alloy/data", "/etc/alloy/elos.alloy"]

  upload {
    file    = "/etc/alloy/elos.alloy"
    content = file("${local.configuracao}/config.alloy")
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

  networks_advanced {
    name = docker_network.observabilidade.name
  }

  depends_on = [docker_container.loki]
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

  depends_on = [docker_container.loki]
}
