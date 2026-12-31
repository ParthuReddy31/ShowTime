locals {
  origin_domain = "${var.project_name}-${var.environment}.${var.domain_name}"
  cdn_domain    = "${var.project_name}-cdn.${var.domain_name}"
}

# Pages and /api are never cached. CloudFront only forwards the Authorization header (the login token)
# when it is part of the cache key, so this policy includes it with a TTL of zero.
resource "aws_cloudfront_cache_policy" "no_cache_with_auth" {
  name        = "${var.project_name}-${var.environment}-no-cache-auth"
  min_ttl     = 0
  default_ttl = 0
  max_ttl     = 1

  parameters_in_cache_key_and_forwarded_to_origin {
    headers_config {
      header_behavior = "whitelist"
      headers {
        items = ["Authorization"]
      }
    }
    cookies_config {
      cookie_behavior = "none"
    }
    query_strings_config {
      query_string_behavior = "all"
    }
  }
}

resource "aws_cloudfront_distribution" "showtime" {
  enabled         = true
  is_ipv6_enabled = true
  comment         = "${var.project_name}-${var.environment}"
  aliases         = [local.cdn_domain]
  price_class     = "PriceClass_200" # includes India

  origin {
    domain_name = local.origin_domain
    origin_id   = local.origin_domain

    custom_origin_config {
      http_port              = 80
      https_port             = 443
      origin_protocol_policy = "https-only"
      origin_ssl_protocols   = ["TLSv1.2"]
    }
  }

  default_cache_behavior {
    target_origin_id         = local.origin_domain
    allowed_methods          = ["DELETE", "GET", "HEAD", "OPTIONS", "PATCH", "POST", "PUT"]
    cached_methods           = ["GET", "HEAD"]
    viewer_protocol_policy   = "redirect-to-https"
    cache_policy_id          = aws_cloudfront_cache_policy.no_cache_with_auth.id
    origin_request_policy_id = data.aws_cloudfront_origin_request_policy.all_viewer_except_host.id
    compress                 = true
  }

  # Vite puts content-hashed JS/CSS in /assets/, so these can be cached at the edge.
  ordered_cache_behavior {
    path_pattern           = "/assets/*"
    target_origin_id       = local.origin_domain
    allowed_methods        = ["GET", "HEAD", "OPTIONS"]
    cached_methods         = ["GET", "HEAD", "OPTIONS"]
    viewer_protocol_policy = "redirect-to-https"
    cache_policy_id        = data.aws_cloudfront_cache_policy.optimized.id
    compress               = true
  }

  restrictions {
    geo_restriction {
      restriction_type = length(var.allowed_countries) > 0 ? "whitelist" : "none"
      locations        = var.allowed_countries
    }
  }

  viewer_certificate {
    acm_certificate_arn      = data.aws_ssm_parameter.certificate_arn.value
    ssl_support_method       = "sni-only"
    minimum_protocol_version = "TLSv1.2_2021"
  }

  tags = { Name = "${var.project_name}-${var.environment}" }
}

resource "aws_route53_record" "cdn" {
  zone_id         = data.aws_route53_zone.main.zone_id
  name            = local.cdn_domain
  type            = "A"
  allow_overwrite = true

  alias {
    name                   = aws_cloudfront_distribution.showtime.domain_name
    zone_id                = aws_cloudfront_distribution.showtime.hosted_zone_id
    evaluate_target_health = false
  }
}

output "cdn_url" {
  value = "https://${local.cdn_domain}"
}
