output "cluster_name" {
  value = module.eks.cluster_name
}

output "configure_kubectl" {
  value = "aws eks update-kubeconfig --region ${var.region} --name ${module.eks.cluster_name}"
}

output "database_url" {
  value     = var.enable_managed_data ? "postgres://showtime:${random_password.db[0].result}@${aws_db_instance.postgres[0].endpoint}/showtime?sslmode=require" : null
  sensitive = true
}

output "redis_url" {
  value = var.enable_managed_data ? "redis://${aws_elasticache_cluster.redis[0].cache_nodes[0].address}:6379" : null
}
