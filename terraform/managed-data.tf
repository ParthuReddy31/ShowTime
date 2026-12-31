# Optional production-grade data tier. When enabled, set helm values postgresql.enabled=false and
# redis.enabled=false and put the outputs below into the showtime-secrets Secret.

resource "random_password" "db" {
  count   = var.enable_managed_data ? 1 : 0
  length  = 32
  special = false
}

resource "aws_security_group" "data" {
  count       = var.enable_managed_data ? 1 : 0
  name        = "${var.cluster_name}-data"
  description = "Postgres/Redis reachable only from EKS nodes"
  vpc_id      = module.vpc.vpc_id

  ingress {
    description     = "Postgres from nodes"
    from_port       = 5432
    to_port         = 5432
    protocol        = "tcp"
    security_groups = [module.eks.node_security_group_id]
  }
  ingress {
    description     = "Redis from nodes"
    from_port       = 6379
    to_port         = 6379
    protocol        = "tcp"
    security_groups = [module.eks.node_security_group_id]
  }
}

resource "aws_db_instance" "postgres" {
  count                        = var.enable_managed_data ? 1 : 0
  copy_tags_to_snapshot        = true
  identifier                   = "${var.cluster_name}-db"
  engine                       = "postgres"
  engine_version               = "17"
  instance_class               = "db.t4g.micro"
  allocated_storage            = 20
  storage_type                 = "gp3"
  storage_encrypted            = true
  db_name                      = "showtime"
  username                     = "showtime"
  password                     = random_password.db[0].result
  db_subnet_group_name         = module.vpc.database_subnet_group_name
  vpc_security_group_ids       = [aws_security_group.data[0].id]
  multi_az                     = var.environment == "prod"
  backup_retention_period      = 7
  deletion_protection          = var.environment == "prod"
  skip_final_snapshot          = var.environment != "prod"
  final_snapshot_identifier    = "${var.cluster_name}-final"
  performance_insights_enabled = true
}

resource "aws_elasticache_subnet_group" "redis" {
  count      = var.enable_managed_data ? 1 : 0
  name       = "${var.cluster_name}-redis"
  subnet_ids = module.vpc.database_subnets
}

resource "aws_elasticache_cluster" "redis" {
  count              = var.enable_managed_data ? 1 : 0
  cluster_id         = "${var.cluster_name}-redis"
  engine             = "redis"
  node_type          = "cache.t4g.micro"
  num_cache_nodes    = 1
  port               = 6379
  subnet_group_name  = aws_elasticache_subnet_group.redis[0].name
  security_group_ids = [aws_security_group.data[0].id]
}
