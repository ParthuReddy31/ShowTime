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

variable "domain_name" {
  default = "parthudevops.space"
}

# Where the bake instance pulls the app and the Ansible playbook from. Push your changes before baking.
variable "app_repo" {
  default = "https://github.com/ParthuReddy31/ShowTime.git"
}

variable "app_branch" {
  default = "main"
}

variable "instance_type" {
  default = "t3.micro"
}

# Login of the RHEL-9-DevOps-Practice image, used only to bake the AMI.
variable "ssh_user" {
  default = "ec2-user"
}

variable "ssh_password" {
  default   = "DevOps321"
  sensitive = true
}

# Pass it without saving it in a file: export TF_VAR_tmdb_api_key=...
variable "tmdb_api_key" {
  type      = string
  sensitive = true
}
