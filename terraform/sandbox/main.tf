resource "docker_image" "nginx" {
  name         = "nginx:1.29.1-alpine"
  keep_locally = true
}

resource "docker_container" "nginx" {
  name  = "globalbooks-terraform-sandbox"
  image = docker_image.nginx.image_id

  ports {
    internal = 80
    external = var.external_port
  }
}
