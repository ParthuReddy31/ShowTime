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
