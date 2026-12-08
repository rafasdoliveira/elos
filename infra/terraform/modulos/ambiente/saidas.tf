output "containers" {
  description = "Nomes dos containers do ambiente"
  value = {
    banco = docker_container.banco.name
    api   = docker_container.api.name
    web   = docker_container.web.name
  }
}
