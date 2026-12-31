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

# 10.1.0.0/16 so it can sit next to expense-dev (10.0.0.0/16): both peer with the default VPC.
variable "vpc_cidr" {
  type    = string
  default = "10.1.0.0/16"
}

variable "public_subnet_cidr" {
  type    = list(string)
  default = ["10.1.1.0/24", "10.1.2.0/24"]
}

variable "private_subnet_cidr" {
  type    = list(string)
  default = ["10.1.11.0/24", "10.1.12.0/24"]
}

variable "database_subnet_cidr" {
  type    = list(string)
  default = ["10.1.21.0/24", "10.1.22.0/24"]
}
