data "aws_ssm_parameter" "redis_sg_id" {
  name = "/${var.project_name}/${var.environment}/redis_sg_id"
}

data "aws_ssm_parameter" "elasticache_subnet_group_name" {
  name = "/${var.project_name}/${var.environment}/elasticache_subnet_group_name"
}
