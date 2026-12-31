# 1. Temporary instance that we configure with Ansible and turn into a golden AMI.
#    Terraform connects to its private IP: connect to the VPN first (or run from the peered default VPC).
resource "aws_key_pair" "bake" {
  key_name   = "${local.resource_name}-bake"
  public_key = file(pathexpand(var.bake_public_key_path))
}

resource "aws_instance" "backend" {
  ami                    = data.aws_ami.joindevops.id
  key_name               = aws_key_pair.bake.key_name
  instance_type          = var.instance_type
  subnet_id              = local.private_subnet_ids[0]
  vpc_security_group_ids = [local.backend_sg_id]

  root_block_device {
    encrypted = true
  }

  metadata_options {
    http_tokens = "required"
  }

  tags = { Name = "${local.resource_name}-bake" }
}

# 2. Configure it: copy bake.sh and run ansible-pull (infra-dev/ansible, COMPONENT=backend).
resource "null_resource" "backend" {
  triggers = {
    instance_id = aws_instance.backend.id
  }

  connection {
    host        = aws_instance.backend.private_ip
    type        = "ssh"
    user        = var.ssh_user
    private_key = file(pathexpand(var.bake_private_key_path))
  }

  provisioner "file" {
    source      = "${path.module}/bake.sh"
    destination = "/tmp/bake.sh"
  }

  provisioner "remote-exec" {
    inline = [
      "chmod +x /tmp/bake.sh",
      "sudo /tmp/bake.sh backend ${var.environment} ${var.domain_name} ${var.app_repo} ${var.app_branch} ${data.aws_ssm_parameter.vpc_cidr.value}",
    ]
  }
}

# 3. Stop it and capture the AMI. The stopped instance only costs its disk; delete it when you like.
resource "aws_ec2_instance_state" "backend" {
  instance_id = aws_instance.backend.id
  state       = "stopped"
  depends_on  = [null_resource.backend]
}

resource "aws_ami_from_instance" "backend" {
  name               = "${local.resource_name}-${aws_instance.backend.id}"
  source_instance_id = aws_instance.backend.id
  depends_on         = [aws_ec2_instance_state.backend]

  tags = { Name = local.resource_name }
}

# 4. Target group, launch template, auto scaling group and ALB rule.
resource "aws_lb_target_group" "backend" {
  name                 = local.resource_name
  port                 = 4000
  protocol             = "HTTP"
  vpc_id               = local.vpc_id
  deregistration_delay = 60

  health_check {
    healthy_threshold   = 2
    unhealthy_threshold = 2
    timeout             = 5
    protocol            = "HTTP"
    port                = 4000
    path                = "/healthz"
    matcher             = "200-299"
    interval            = 10
  }
}

resource "aws_launch_template" "backend" {
  name                                 = local.resource_name
  image_id                             = aws_ami_from_instance.backend.id
  instance_type                        = var.instance_type
  instance_initiated_shutdown_behavior = "terminate"
  update_default_version               = true
  vpc_security_group_ids               = [local.backend_sg_id]

  iam_instance_profile {
    name = aws_iam_instance_profile.backend.name
  }

  metadata_options {
    http_tokens = "required"
  }

  tag_specifications {
    resource_type = "instance"
    tags          = merge(var.common_tags, { Name = local.resource_name })
  }
}

resource "aws_autoscaling_group" "backend" {
  name                      = local.resource_name
  min_size                  = 1
  max_size                  = 4
  desired_capacity          = 1
  health_check_type         = "ELB"
  health_check_grace_period = 180 # time for the instance to boot and start the service
  vpc_zone_identifier       = local.private_subnet_ids
  target_group_arns         = [aws_lb_target_group.backend.arn]

  launch_template {
    id      = aws_launch_template.backend.id
    version = "$Latest"
  }

  # A new AMI changes the launch template, which rolls the instances.
  instance_refresh {
    strategy = "Rolling"
    preferences {
      min_healthy_percentage = 50
    }
  }

  dynamic "tag" {
    for_each = merge(var.common_tags, { Name = local.resource_name })
    content {
      key                 = tag.key
      value               = tag.value
      propagate_at_launch = false
    }
  }

  timeouts {
    delete = "10m"
  }

  # Instances load their settings at boot, so the settings and permissions must exist first.
  depends_on = [
    aws_ssm_parameter.jwt_secret,
    aws_ssm_parameter.tmdb_api_key,
    aws_ssm_parameter.cors_origins,
    aws_ssm_parameter.trust_proxy,
    aws_iam_role_policy.read_settings,
  ]
}

resource "aws_autoscaling_policy" "backend" {
  name                   = "${local.resource_name}-cpu"
  policy_type            = "TargetTrackingScaling"
  autoscaling_group_name = aws_autoscaling_group.backend.name

  target_tracking_configuration {
    predefined_metric_specification {
      predefined_metric_type = "ASGAverageCPUUtilization"
    }
    target_value = 70.0
  }
}

resource "aws_lb_listener_rule" "backend" {
  listener_arn = data.aws_ssm_parameter.app_alb_listener_arn.value
  priority     = 10

  action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.backend.arn
  }

  condition {
    host_header {
      values = ["backend.app-${var.environment}.${var.domain_name}"]
    }
  }
}
