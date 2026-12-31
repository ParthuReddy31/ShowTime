# Runtime settings for the backend. At every start the instance loads all of
# /showtime/<env>/backend/* as environment variables (DATABASE_URL from 40-rds, REDIS_URL from 45-elasticache).
resource "random_password" "jwt" {
  length  = 64
  special = false
}

resource "aws_ssm_parameter" "jwt_secret" {
  name  = "/${var.project_name}/${var.environment}/backend/JWT_SECRET"
  type  = "SecureString"
  value = random_password.jwt.result
}

resource "aws_ssm_parameter" "tmdb_api_key" {
  name  = "/${var.project_name}/${var.environment}/backend/TMDB_API_KEY"
  type  = "SecureString"
  value = var.tmdb_api_key
}

resource "aws_ssm_parameter" "cors_origins" {
  name  = "/${var.project_name}/${var.environment}/backend/CORS_ORIGINS"
  type  = "String"
  value = "https://${var.project_name}-${var.environment}.${var.domain_name},https://${var.project_name}-cdn.${var.domain_name}"
}

# web ALB -> nginx -> app ALB -> backend: nginx resets X-Forwarded-For to the client IP, the app ALB adds nginx's IP.
resource "aws_ssm_parameter" "trust_proxy" {
  name  = "/${var.project_name}/${var.environment}/backend/TRUST_PROXY"
  type  = "String"
  value = "2"
}
