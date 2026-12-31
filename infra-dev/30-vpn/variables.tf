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

# Public key for SSH to the VPN server (create with: ssh-keygen -f ~/Desktop/jdevops/openvpnas)
variable "vpn_public_key_path" {
  type    = string
  default = "/Users/parthureddy/Desktop/jdevops/openvpnas.pub"
}
