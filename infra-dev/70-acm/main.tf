# Wildcard certificate for *.<domain>, validated through Route 53. In us-east-1 so CloudFront can use it too.
resource "aws_acm_certificate" "showtime" {
  domain_name       = "*.${var.domain_name}"
  validation_method = "DNS"

  tags = { Name = "${var.project_name}-${var.environment}" }

  lifecycle {
    create_before_destroy = true
  }
}

resource "aws_route53_record" "validation" {
  for_each = {
    for dvo in aws_acm_certificate.showtime.domain_validation_options : dvo.domain_name => {
      name   = dvo.resource_record_name
      record = dvo.resource_record_value
      type   = dvo.resource_record_type
    }
  }

  allow_overwrite = true # the same record may already exist for another project's wildcard cert
  name            = each.value.name
  records         = [each.value.record]
  ttl             = 60
  type            = each.value.type
  zone_id         = data.aws_route53_zone.main.zone_id
}

resource "aws_acm_certificate_validation" "showtime" {
  certificate_arn         = aws_acm_certificate.showtime.arn
  validation_record_fqdns = [for record in aws_route53_record.validation : record.fqdn]
}

resource "aws_ssm_parameter" "certificate_arn" {
  name  = "/${var.project_name}/${var.environment}/certificate_arn"
  type  = "String"
  value = aws_acm_certificate_validation.showtime.certificate_arn
}
