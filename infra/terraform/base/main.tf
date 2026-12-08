# Estado base do servidor (ADR-010, ADR-034): a rede de borda, o cloudflared e o nginx de borda.
# Nenhuma porta é publicada: o cloudflared abre a conexão de saída com a Cloudflare e entrega o
# tráfego ao nginx pela rede Docker. As rotas do túnel apontam para http://elos-borda-nginx:8080.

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
    path = "/srv/elos/terraform/base.tfstate"
  }
}

provider "docker" {}

locals {
  # IPs fixos: o nginx só aceita o CF-Connecting-IP vindo do cloudflared
  subrede          = "172.30.0.0/24"
  gateway          = "172.30.0.1"
  faixa_automatica = "172.30.0.128/25"
  ip_cloudflared   = "172.30.0.2"
  ip_do_nginx      = "172.30.0.3"
}

resource "docker_network" "borda" {
  name = "elos-borda"

  # Gateway explícito: sem ele o Docker preenche o valor e o Terraform recria a rede a cada plan.
  # Os containers dos ambientes pegam IP só da metade de cima (ip_range), longe dos fixos abaixo
  ipam_config {
    subnet   = local.subrede
    gateway  = local.gateway
    ip_range = local.faixa_automatica
  }
}

resource "docker_image" "nginx" {
  name         = "nginxinc/nginx-unprivileged:1.29-alpine"
  keep_locally = true
}

resource "docker_image" "cloudflared" {
  name         = "cloudflare/cloudflared:2026.12.0"
  keep_locally = true
}

# Sem read_only: o Terraform grava a configuração no container antes de ele subir, e o Docker
# recusa a cópia num rootfs só de leitura. A imagem já roda sem root
resource "docker_container" "nginx" {
  name    = "elos-borda-nginx"
  image   = docker_image.nginx.image_id
  restart = "unless-stopped"

  # O Alloy só coleta os containers com elos.servico (#19); o ambiente de cada linha vem do log
  labels {
    label = "elos.ambiente"
    value = "borda"
  }

  labels {
    label = "elos.servico"
    value = "borda"
  }

  upload {
    file = "/etc/nginx/conf.d/default.conf"
    content = templatefile("${path.module}/borda.conf.tftpl", {
      ambientes          = var.ambientes
      dominio_do_grafana = var.dominio_do_grafana
      ip_cloudflared     = local.ip_cloudflared
    })
  }

  networks_advanced {
    name         = docker_network.borda.name
    ipv4_address = local.ip_do_nginx
  }

  healthcheck {
    test     = ["CMD", "wget", "-q", "-O", "/dev/null", "http://127.0.0.1:8080/saude-da-borda"]
    interval = "10s"
    timeout  = "3s"
    retries  = 3
  }
}

# O primeiro apply criou o cloudflared com count; o moved evita recriá-lo
moved {
  from = docker_container.cloudflared[0]
  to   = docker_container.cloudflared
}

resource "docker_container" "cloudflared" {
  name      = "elos-borda-cloudflared"
  image     = docker_image.cloudflared.image_id
  restart   = "unless-stopped"
  read_only = true
  command   = ["tunnel", "--no-autoupdate", "run"]
  env       = ["TUNNEL_TOKEN=${var.cloudflare_tunnel_token}"]

  labels {
    label = "elos.ambiente"
    value = "borda"
  }

  labels {
    label = "elos.servico"
    value = "cloudflared"
  }

  networks_advanced {
    name         = docker_network.borda.name
    ipv4_address = local.ip_cloudflared
  }

  depends_on = [docker_container.nginx]
}
