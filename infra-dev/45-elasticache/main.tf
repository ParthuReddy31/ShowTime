resource "aws_elasticache_cluster" "redis" {
  cluster_id           = "${var.project_name}-${var.environment}"
  engine               = "redis"
  engine_version       = "7.1"
  parameter_group_name = "default.redis7"
  node_type            = "cache.t4g.micro"
  num_cache_nodes      = 1
  port                 = 6379
  subnet_group_name    = data.aws_ssm_parameter.elasticache_subnet_group_name.value
  security_group_ids   = [data.aws_ssm_parameter.redis_sg_id.value]

  tags = { Name = "${var.project_name}-${var.environment}" }
}

resource "aws_ssm_parameter" "redis_url" {
  name  = "/${var.project_name}/${var.environment}/backend/REDIS_URL"
  type  = "String"
  value = "redis://${aws_elasticache_cluster.redis.cache_nodes[0].address}:6379"
}

resource "aws_route53_record" "redis" {
  zone_id = data.aws_route53_zone.main.zone_id
  name    = "redis-${var.environment}.${var.domain_name}"
  type    = "CNAME"
  ttl     = 60
  records = [aws_elasticache_cluster.redis.cache_nodes[0].address]
}

output "redis_endpoint" {
  value = aws_elasticache_cluster.redis.cache_nodes[0].address
}
