resource "random_password" "db" {
  length  = 24
  special = false # keeps the connection URL simple
}

module "db" {
  source  = "terraform-aws-modules/rds/aws"
  version = "~> 6.10"

  identifier = local.resource_name

  engine               = "postgres"
  engine_version       = "17"
  family               = "postgres17" # parameter group
  major_engine_version = "17"
  instance_class       = "db.t4g.micro"
  allocated_storage    = 20
  storage_encrypted    = true

  db_name                     = "showtime"
  username                    = "showtime"
  password                    = random_password.db.result
  manage_master_user_password = false
  port                        = 5432

  vpc_security_group_ids = [data.aws_ssm_parameter.postgres_sg_id.value]
  create_db_subnet_group = false
  db_subnet_group_name   = data.aws_ssm_parameter.database_subnet_group_name.value

  create_db_option_group = false # Postgres has no option groups worth setting here

  parameters = [
    {
      name  = "rds.force_ssl"
      value = "1"
    }
  ]

  backup_retention_period = 1
  deletion_protection     = false
  skip_final_snapshot     = true

  tags = { Name = local.resource_name }
}

# The backend reads every parameter under /showtime/dev/backend/ at start-up (see infra-dev/ansible).
# verify-full + the RDS CA bundle baked into the AMI = encrypted and verified connection.
resource "aws_ssm_parameter" "database_url" {
  name  = "/${var.project_name}/${var.environment}/backend/DATABASE_URL"
  type  = "SecureString"
  value = "postgres://showtime:${random_password.db.result}@${module.db.db_instance_address}:5432/showtime?sslmode=verify-full"
}

# Friendly name for humans (psql from the VPN). The app uses the RDS endpoint so the TLS name matches.
resource "aws_route53_record" "postgres" {
  zone_id = data.aws_route53_zone.main.zone_id
  name    = "postgres-${var.environment}.${var.domain_name}"
  type    = "CNAME"
  ttl     = 60
  records = [module.db.db_instance_address]
}

output "postgres_endpoint" {
  value = module.db.db_instance_address
}
