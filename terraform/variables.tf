variable "region" {
  type    = string
  default = "us-east-1"
}

variable "environment" {
  type    = string
  default = "dev"
}

variable "cluster_name" {
  type    = string
  default = "showtime"
}

variable "kubernetes_version" {
  type    = string
  default = "1.32"
}

variable "vpc_cidr" {
  type    = string
  default = "10.20.0.0/16"
}

variable "node_instance_types" {
  type    = list(string)
  default = ["t3.medium"]
}

variable "node_capacity_type" {
  description = "ON_DEMAND or SPOT (SPOT cuts cost ~60-70% for non-prod)"
  type        = string
  default     = "SPOT"
}

variable "node_min" {
  type    = number
  default = 2
}

variable "node_max" {
  type    = number
  default = 4
}

variable "cluster_admin_cidrs" {
  description = "CIDRs allowed to reach the public EKS API endpoint. Lock this to your IP."
  type        = list(string)
  default     = ["0.0.0.0/0"]
}

variable "enable_managed_data" {
  description = "Create RDS PostgreSQL + ElastiCache Redis instead of running them in-cluster"
  type        = bool
  default     = false
}

variable "grafana_admin_password" {
  type      = string
  sensitive = true
}

# GitHub repository (owner/name) allowed to push images from its main branch (terraform/ci.tf).
variable "github_repo" {
  type    = string
  default = "ParthuReddy31/ShowTime"
}

# Set to false if this AWS account already has the token.actions.githubusercontent.com OIDC provider.
variable "create_github_oidc_provider" {
  type    = bool
  default = true
}
