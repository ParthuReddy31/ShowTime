data "aws_ssm_parameter" "postgres_sg_id" {
  name = "/${var.project_name}/${var.environment}/postgres_sg_id"
}

data "aws_ssm_parameter" "database_subnet_group_name" {
  name = "/${var.project_name}/${var.environment}/database_subnet_group_name"
}
