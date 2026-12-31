# Internal ALB in the private subnets: only the frontend (and VPN/bastion) can reach the backend.
module "alb" {
  source  = "terraform-aws-modules/alb/aws"
  version = "~> 9.13"

  name                       = "${var.project_name}-${var.environment}-app-alb"
  internal                   = true
  vpc_id                     = data.aws_ssm_parameter.vpc_id.value
  subnets                    = split(",", data.aws_ssm_parameter.private_subnet_ids.value)
  create_security_group      = false
  security_groups            = [data.aws_ssm_parameter.app_alb_sg_id.value]
  enable_deletion_protection = false

  tags = { Name = "${var.project_name}-${var.environment}-app-alb" }
}

resource "aws_lb_listener" "http" {
  load_balancer_arn = module.alb.arn
  port              = 80
  protocol          = "HTTP"

  default_action {
    type = "fixed-response"
    fixed_response {
      content_type = "text/html"
      message_body = "<h1>ShowTime app ALB: no backend rule matched</h1>"
      status_code  = "404"
    }
  }
}

# backend.app-dev.<domain> etc. resolve to the internal ALB (private IPs).
resource "aws_route53_record" "app_alb" {
  zone_id = data.aws_route53_zone.main.zone_id
  name    = "*.app-${var.environment}.${var.domain_name}"
  type    = "A"

  alias {
    name                   = module.alb.dns_name
    zone_id                = module.alb.zone_id
    evaluate_target_health = false
  }
}

resource "aws_ssm_parameter" "app_alb_listener_arn" {
  name  = "/${var.project_name}/${var.environment}/app_alb_listener_arn"
  type  = "String"
  value = aws_lb_listener.http.arn
}
