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

# Country allow-list for CloudFront, e.g. ["IN", "US"]. Empty = no restriction.
variable "allowed_countries" {
  type    = list(string)
  default = []
}
