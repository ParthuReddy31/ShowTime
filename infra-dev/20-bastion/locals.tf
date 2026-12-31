locals {
  public_subnet_id = split(",", data.aws_ssm_parameter.public_subnet_ids.value)[0]
  instance_name    = "${var.project_name}-${var.environment}-bastion"
}
