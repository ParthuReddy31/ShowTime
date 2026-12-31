# Public ALB: the entry point for users, HTTPS only.
module "alb" {
  source  = "terraform-aws-modules/alb/aws"
  version = "~> 10.5"

  name                       = "${var.project_name}-${var.environment}-web-alb"
  internal                   = false
  vpc_id                     = data.aws_ssm_parameter.vpc_id.value
  subnets                    = split(",", data.aws_ssm_parameter.public_subnet_ids.value)
  create_security_group      = false
  security_groups            = [data.aws_ssm_parameter.web_alb_sg_id.value]
  enable_deletion_protection = false
  drop_invalid_header_fields = true

  tags = { Name = "${var.project_name}-${var.environment}-web-alb" }
}

resource "aws_lb_listener" "https" {
  load_balancer_arn = module.alb.arn
  port              = 443
  protocol          = "HTTPS"
  ssl_policy        = "ELBSecurityPolicy-TLS13-1-2-2021-06"
  certificate_arn   = data.aws_ssm_parameter.certificate_arn.value

  default_action {
    type = "fixed-response"
    fixed_response {
      content_type = "text/html"
      message_body = "<h1>ShowTime web ALB: no frontend rule matched</h1>"
      status_code  = "404"
    }
  }
}

resource "aws_lb_listener" "http_redirect" {
  load_balancer_arn = module.alb.arn
  port              = 80
  protocol          = "HTTP"

  default_action {
    type = "redirect"
    redirect {
      port        = "443"
      protocol    = "HTTPS"
      status_code = "HTTP_301"
    }
  }
}

resource "aws_route53_record" "web_alb" {
  zone_id = data.aws_route53_zone.main.zone_id
  name    = "${var.project_name}-${var.environment}.${var.domain_name}"
  type    = "A"

  alias {
    name                   = module.alb.dns_name
    zone_id                = module.alb.zone_id
    evaluate_target_health = false
  }
}

resource "aws_ssm_parameter" "web_alb_listener_arn" {
  name  = "/${var.project_name}/${var.environment}/web_alb_listener_arn"
  type  = "String"
  value = aws_lb_listener.https.arn
}

output "app_url" {
  value = "https://${aws_route53_record.web_alb.name}"
}
