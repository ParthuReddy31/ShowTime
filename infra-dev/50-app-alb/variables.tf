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
