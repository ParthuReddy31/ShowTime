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

# Public key for SSH to the VPN server (create with: ssh-keygen -f ~/Desktop/jdevops/openvpnas)
variable "vpn_public_key_path" {
  default = "/Users/parthureddy/Desktop/jdevops/openvpnas.pub"
}
