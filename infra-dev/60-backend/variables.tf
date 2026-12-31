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

variable "domain_name" {
  type    = string
  default = "parthudevops.space"
}

# Where the bake instance pulls the app and the Ansible playbook from. Push your changes before baking.
variable "app_repo" {
  type    = string
  default = "https://github.com/ParthuReddy31/ShowTime.git"
}

variable "app_branch" {
  type    = string
  default = "main"
}

variable "instance_type" {
  type    = string
  default = "t3.micro"
}

# Login of the RHEL-9-DevOps-Practice image, used only to bake the AMI.
variable "ssh_user" {
  type    = string
  default = "ec2-user"
}

# Key pair Terraform uses to SSH to the bake instance (no password login).
# Any unencrypted key works; create a dedicated one with: ssh-keygen -t ed25519 -N "" -f ~/.ssh/showtime-bake
variable "bake_public_key_path" {
  type    = string
  default = "~/.ssh/id_ed25519.pub"
}

variable "bake_private_key_path" {
  type    = string
  default = "~/.ssh/id_ed25519"
}

# Pass it without saving it in a file: export TF_VAR_tmdb_api_key=...
variable "tmdb_api_key" {
  type      = string
  sensitive = true
}
