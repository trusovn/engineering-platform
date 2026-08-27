output "service_url" {
  description = "URL exposed by the Terraform-managed container."
  value       = "http://localhost:${var.external_port}"
}
