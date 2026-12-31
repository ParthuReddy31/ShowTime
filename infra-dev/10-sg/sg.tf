module "postgres_sg" {
  source         = "git::https://github.com/ParthuReddy31/terraform-aws-security-group.git?ref=18435362d0d52c46eff11fb9199f2b309efc3e14" # main as of 2026-12-31
  project_name   = var.project_name
  environment    = var.environment
  sg_name        = "postgres"
  sg_description = "ShowTime ${var.environment}: PostgreSQL (RDS)"
  vpc_id         = data.aws_ssm_parameter.vpc_id.value
  common_tags    = var.common_tags
}

module "redis_sg" {
  source         = "git::https://github.com/ParthuReddy31/terraform-aws-security-group.git?ref=18435362d0d52c46eff11fb9199f2b309efc3e14" # main as of 2026-12-31
  project_name   = var.project_name
  environment    = var.environment
  sg_name        = "redis"
  sg_description = "ShowTime ${var.environment}: Redis (ElastiCache)"
  vpc_id         = data.aws_ssm_parameter.vpc_id.value
  common_tags    = var.common_tags
}

module "backend_sg" {
  source         = "git::https://github.com/ParthuReddy31/terraform-aws-security-group.git?ref=18435362d0d52c46eff11fb9199f2b309efc3e14" # main as of 2026-12-31
  project_name   = var.project_name
  environment    = var.environment
  sg_name        = "backend"
  sg_description = "ShowTime ${var.environment}: backend API instances"
  vpc_id         = data.aws_ssm_parameter.vpc_id.value
  common_tags    = var.common_tags
}

module "frontend_sg" {
  source         = "git::https://github.com/ParthuReddy31/terraform-aws-security-group.git?ref=18435362d0d52c46eff11fb9199f2b309efc3e14" # main as of 2026-12-31
  project_name   = var.project_name
  environment    = var.environment
  sg_name        = "frontend"
  sg_description = "ShowTime ${var.environment}: frontend nginx instances"
  vpc_id         = data.aws_ssm_parameter.vpc_id.value
  common_tags    = var.common_tags
}

module "bastion_sg" {
  source         = "git::https://github.com/ParthuReddy31/terraform-aws-security-group.git?ref=18435362d0d52c46eff11fb9199f2b309efc3e14" # main as of 2026-12-31
  project_name   = var.project_name
  environment    = var.environment
  sg_name        = "bastion"
  sg_description = "ShowTime ${var.environment}: bastion host"
  vpc_id         = data.aws_ssm_parameter.vpc_id.value
  common_tags    = var.common_tags
}

module "vpn_sg" {
  source         = "git::https://github.com/ParthuReddy31/terraform-aws-security-group.git?ref=18435362d0d52c46eff11fb9199f2b309efc3e14" # main as of 2026-12-31
  project_name   = var.project_name
  environment    = var.environment
  sg_name        = "vpn"
  sg_description = "ShowTime ${var.environment}: OpenVPN Access Server"
  vpc_id         = data.aws_ssm_parameter.vpc_id.value
  common_tags    = var.common_tags
}

module "app_alb_sg" {
  source         = "git::https://github.com/ParthuReddy31/terraform-aws-security-group.git?ref=18435362d0d52c46eff11fb9199f2b309efc3e14" # main as of 2026-12-31
  project_name   = var.project_name
  environment    = var.environment
  sg_name        = "app-alb"
  sg_description = "ShowTime ${var.environment}: internal app ALB (in front of the backend)"
  vpc_id         = data.aws_ssm_parameter.vpc_id.value
  common_tags    = var.common_tags
}

module "web_alb_sg" {
  source         = "git::https://github.com/ParthuReddy31/terraform-aws-security-group.git?ref=18435362d0d52c46eff11fb9199f2b309efc3e14" # main as of 2026-12-31
  project_name   = var.project_name
  environment    = var.environment
  sg_name        = "web-alb"
  sg_description = "ShowTime ${var.environment}: public web ALB (in front of the frontend)"
  vpc_id         = data.aws_ssm_parameter.vpc_id.value
  common_tags    = var.common_tags
}

# --- Internet / admin entry points ---

resource "aws_security_group_rule" "bastion_ssh" {
  description       = "SSH to the bastion from admin networks"
  type              = "ingress"
  from_port         = 22
  to_port           = 22
  protocol          = "tcp"
  cidr_blocks       = var.admin_cidrs
  security_group_id = module.bastion_sg.sg_id
}

resource "aws_security_group_rule" "vpn_ssh" {
  description       = "SSH to the VPN server from admin networks"
  type              = "ingress"
  from_port         = 22
  to_port           = 22
  protocol          = "tcp"
  cidr_blocks       = var.admin_cidrs
  security_group_id = module.vpn_sg.sg_id
}

resource "aws_security_group_rule" "vpn_https" {
  description       = "OpenVPN web client from admin networks"
  type              = "ingress"
  from_port         = 443
  to_port           = 443
  protocol          = "tcp"
  cidr_blocks       = var.admin_cidrs
  security_group_id = module.vpn_sg.sg_id
}

resource "aws_security_group_rule" "vpn_admin" {
  description       = "OpenVPN admin UI from admin networks"
  type              = "ingress"
  from_port         = 943
  to_port           = 943
  protocol          = "tcp"
  cidr_blocks       = var.admin_cidrs
  security_group_id = module.vpn_sg.sg_id
}

resource "aws_security_group_rule" "vpn_tcp" {
  description       = "OpenVPN tunnel (TCP) from admin networks"
  type              = "ingress"
  from_port         = 1194
  to_port           = 1194
  protocol          = "tcp"
  cidr_blocks       = var.admin_cidrs
  security_group_id = module.vpn_sg.sg_id
}

resource "aws_security_group_rule" "vpn_udp" {
  description       = "OpenVPN tunnel (UDP) from admin networks"
  type              = "ingress"
  from_port         = 1194
  to_port           = 1194
  protocol          = "udp"
  cidr_blocks       = var.admin_cidrs
  security_group_id = module.vpn_sg.sg_id
}

resource "aws_security_group_rule" "web_alb_http" {
  description       = "HTTP from the internet (redirected to HTTPS)"
  type              = "ingress"
  from_port         = 80
  to_port           = 80
  protocol          = "tcp"
  cidr_blocks       = ["0.0.0.0/0"]
  security_group_id = module.web_alb_sg.sg_id
}

resource "aws_security_group_rule" "web_alb_https" {
  description       = "HTTPS from the internet"
  type              = "ingress"
  from_port         = 443
  to_port           = 443
  protocol          = "tcp"
  cidr_blocks       = ["0.0.0.0/0"]
  security_group_id = module.web_alb_sg.sg_id
}

# --- Web ALB -> frontend -> app ALB -> backend ---

resource "aws_security_group_rule" "frontend_web_alb" {
  description              = "nginx from the public web ALB"
  type                     = "ingress"
  from_port                = 80
  to_port                  = 80
  protocol                 = "tcp"
  source_security_group_id = module.web_alb_sg.sg_id
  security_group_id        = module.frontend_sg.sg_id
}

resource "aws_security_group_rule" "app_alb_frontend" {
  description              = "API calls from the frontend to the app ALB"
  type                     = "ingress"
  from_port                = 80
  to_port                  = 80
  protocol                 = "tcp"
  source_security_group_id = module.frontend_sg.sg_id
  security_group_id        = module.app_alb_sg.sg_id
}

resource "aws_security_group_rule" "backend_app_alb" {
  description              = "API from the app ALB"
  type                     = "ingress"
  from_port                = 4000
  to_port                  = 4000
  protocol                 = "tcp"
  source_security_group_id = module.app_alb_sg.sg_id
  security_group_id        = module.backend_sg.sg_id
}

# --- Backend -> data stores ---

resource "aws_security_group_rule" "postgres_backend" {
  description              = "PostgreSQL from the backend"
  type                     = "ingress"
  from_port                = 5432
  to_port                  = 5432
  protocol                 = "tcp"
  source_security_group_id = module.backend_sg.sg_id
  security_group_id        = module.postgres_sg.sg_id
}

resource "aws_security_group_rule" "redis_backend" {
  description              = "Redis from the backend"
  type                     = "ingress"
  from_port                = 6379
  to_port                  = 6379
  protocol                 = "tcp"
  source_security_group_id = module.backend_sg.sg_id
  security_group_id        = module.redis_sg.sg_id
}

# --- Admin access from the VPN and the bastion (SSH, debugging, image baking) ---

resource "aws_security_group_rule" "frontend_ssh_vpn" {
  description              = "SSH to the frontend from the VPN (image baking)"
  type                     = "ingress"
  from_port                = 22
  to_port                  = 22
  protocol                 = "tcp"
  source_security_group_id = module.vpn_sg.sg_id
  security_group_id        = module.frontend_sg.sg_id
}

resource "aws_security_group_rule" "backend_ssh_vpn" {
  description              = "SSH to the backend from the VPN (image baking)"
  type                     = "ingress"
  from_port                = 22
  to_port                  = 22
  protocol                 = "tcp"
  source_security_group_id = module.vpn_sg.sg_id
  security_group_id        = module.backend_sg.sg_id
}

resource "aws_security_group_rule" "backend_api_vpn" {
  description              = "API from the VPN (debugging)"
  type                     = "ingress"
  from_port                = 4000
  to_port                  = 4000
  protocol                 = "tcp"
  source_security_group_id = module.vpn_sg.sg_id
  security_group_id        = module.backend_sg.sg_id
}

resource "aws_security_group_rule" "app_alb_vpn" {
  description              = "App ALB from the VPN (debugging)"
  type                     = "ingress"
  from_port                = 80
  to_port                  = 80
  protocol                 = "tcp"
  source_security_group_id = module.vpn_sg.sg_id
  security_group_id        = module.app_alb_sg.sg_id
}

resource "aws_security_group_rule" "postgres_vpn" {
  description              = "PostgreSQL from the VPN (debugging)"
  type                     = "ingress"
  from_port                = 5432
  to_port                  = 5432
  protocol                 = "tcp"
  source_security_group_id = module.vpn_sg.sg_id
  security_group_id        = module.postgres_sg.sg_id
}

resource "aws_security_group_rule" "redis_vpn" {
  description              = "Redis from the VPN (debugging)"
  type                     = "ingress"
  from_port                = 6379
  to_port                  = 6379
  protocol                 = "tcp"
  source_security_group_id = module.vpn_sg.sg_id
  security_group_id        = module.redis_sg.sg_id
}

resource "aws_security_group_rule" "frontend_ssh_bastion" {
  description              = "SSH to the frontend from the bastion"
  type                     = "ingress"
  from_port                = 22
  to_port                  = 22
  protocol                 = "tcp"
  source_security_group_id = module.bastion_sg.sg_id
  security_group_id        = module.frontend_sg.sg_id
}

resource "aws_security_group_rule" "backend_ssh_bastion" {
  description              = "SSH to the backend from the bastion"
  type                     = "ingress"
  from_port                = 22
  to_port                  = 22
  protocol                 = "tcp"
  source_security_group_id = module.bastion_sg.sg_id
  security_group_id        = module.backend_sg.sg_id
}

resource "aws_security_group_rule" "backend_api_bastion" {
  description              = "API from the bastion (debugging)"
  type                     = "ingress"
  from_port                = 4000
  to_port                  = 4000
  protocol                 = "tcp"
  source_security_group_id = module.bastion_sg.sg_id
  security_group_id        = module.backend_sg.sg_id
}

resource "aws_security_group_rule" "app_alb_bastion" {
  description              = "App ALB from the bastion (debugging)"
  type                     = "ingress"
  from_port                = 80
  to_port                  = 80
  protocol                 = "tcp"
  source_security_group_id = module.bastion_sg.sg_id
  security_group_id        = module.app_alb_sg.sg_id
}

resource "aws_security_group_rule" "postgres_bastion" {
  description              = "PostgreSQL from the bastion (debugging)"
  type                     = "ingress"
  from_port                = 5432
  to_port                  = 5432
  protocol                 = "tcp"
  source_security_group_id = module.bastion_sg.sg_id
  security_group_id        = module.postgres_sg.sg_id
}

resource "aws_security_group_rule" "redis_bastion" {
  description              = "Redis from the bastion (debugging)"
  type                     = "ingress"
  from_port                = 6379
  to_port                  = 6379
  protocol                 = "tcp"
  source_security_group_id = module.bastion_sg.sg_id
  security_group_id        = module.redis_sg.sg_id
}
