variable "project_name" {
  type    = string
  default = "showtime"
}

variable "environment" {
  type    = string
  default = "dev"
}

variable "common_tags" {
  type = map(string)
  default = {
    Project     = "showtime"
    Environment = "dev"
    Terraform   = "true"
  }
}

# Who may SSH to the bastion and reach the VPN admin/client ports. Narrow this to your own IP (x.x.x.x/32).
# Networks allowed to reach the bastion (SSH) and the VPN server. No default on purpose: these hosts run
# images with well-known logins, so they must not be open to the whole internet.
# infra.sh sets it to your current public IP (/32) when you don't: export TF_VAR_admin_cidrs='["203.0.113.7/32"]'
variable "admin_cidrs" {
  type = list(string)
  validation {
    condition     = length(var.admin_cidrs) > 0 && !contains(var.admin_cidrs, "0.0.0.0/0")
    error_message = "admin_cidrs must list your own networks, not 0.0.0.0/0."
  }
}
