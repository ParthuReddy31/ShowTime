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

# 10.1.0.0/16 so it can sit next to expense-dev (10.0.0.0/16): both peer with the default VPC.
variable "vpc_cidr" {
  default = "10.1.0.0/16"
}

variable "public_subnet_cidr" {
  default = ["10.1.1.0/24", "10.1.2.0/24"]
}

variable "private_subnet_cidr" {
  default = ["10.1.11.0/24", "10.1.12.0/24"]
}

variable "database_subnet_cidr" {
  default = ["10.1.21.0/24", "10.1.22.0/24"]
}
