variable "project_name" {
  default = "showtime"
}

variable "environment" {
  default = "dev"
}

variable "common_tags" {
  default = {
    Project     = "showtime"
    Environment = "dev"
    Terraform   = "true"
  }
}

# Who may SSH to the bastion and reach the VPN admin/client ports. Narrow this to your own IP (x.x.x.x/32).
variable "admin_cidrs" {
  default = ["0.0.0.0/0"]
}
