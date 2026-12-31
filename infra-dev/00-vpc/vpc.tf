module "vpc" {
  source               = "git::https://github.com/ParthuReddy31/terraform-aws-vpc.git?ref=89885385318f41f255e44d9703722106711d0f89" # main as of 2026-12-31
  project_name         = var.project_name
  environment          = var.environment
  vpc_cidr             = var.vpc_cidr
  common_tags          = var.common_tags
  public_subnet_cidr   = var.public_subnet_cidr
  private_subnet_cidr  = var.private_subnet_cidr
  database_subnet_cidr = var.database_subnet_cidr
  is_peering_required  = true # lets a Jenkins/agent in the default VPC reach the private subnets
}

resource "aws_db_subnet_group" "showtime" {
  name       = "${var.project_name}-${var.environment}"
  subnet_ids = module.vpc.database_subnet_ids
  tags       = { Name = "${var.project_name}-${var.environment}" }
}

resource "aws_elasticache_subnet_group" "showtime" {
  name       = "${var.project_name}-${var.environment}"
  subnet_ids = module.vpc.database_subnet_ids
}
