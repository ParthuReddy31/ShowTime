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

# Country allow-list for CloudFront, e.g. ["IN", "US"]. Empty = no restriction.
variable "allowed_countries" {
  type    = list(string)
  default = []
}
