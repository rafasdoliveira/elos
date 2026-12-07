variable "cloudflare_tunnel_token" {
  description = "Token do túnel, do secret CLOUDFLARE_TUNNEL_TOKEN (ADR-034). Vazio: o cloudflared não sobe"
  type        = string
  sensitive   = true
  default     = ""
}

variable "ambientes" {
  description = "Ambientes atrás do nginx de borda e o domínio de cada um (ADR-034)"
  type = list(object({
    nome    = string
    dominio = string
  }))
  default = [
    { nome = "producao", dominio = "elos.amorlin.dev" },
    { nome = "homologacao", dominio = "elos-homolog.amorlin.dev" },
  ]
}
