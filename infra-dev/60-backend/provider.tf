terraform {
  required_version = ">= 1.5.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.84"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.6"
    }
    null = {
      source  = "hashicorp/null"
      version = "~> 3.2"
    }
  }
  backend "s3" {
    bucket         = "parthu-tf-remote-state"
    key            = "showtime-dev-backend" # unique per layer; never reuse a key from another repo
    region         = "us-east-1"
    dynamodb_table = "parthu-state-locking"
  }
}

provider "aws" {
  region = "us-east-1"
  default_tags {
    tags = var.common_tags
  }
}
