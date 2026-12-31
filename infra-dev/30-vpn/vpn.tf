resource "aws_key_pair" "openvpn" {
  key_name   = "${var.project_name}-${var.environment}-openvpn"
  public_key = file(var.vpn_public_key_path)
}

# Random admin password, kept in SSM instead of in the code.
resource "random_password" "vpn_admin" {
  length  = 20
  special = false
}

resource "aws_ssm_parameter" "vpn_admin_password" {
  name  = "/${var.project_name}/${var.environment}/vpn_admin_password"
  type  = "SecureString"
  value = random_password.vpn_admin.result
}

resource "aws_instance" "openvpn" {
  ami                    = data.aws_ami.openvpn.id
  key_name               = aws_key_pair.openvpn.key_name
  instance_type          = "t3.micro"
  subnet_id              = local.public_subnet_id
  vpc_security_group_ids = [data.aws_ssm_parameter.vpn_sg_id.value]
  user_data              = templatefile("${path.module}/user-data.sh.tpl", { admin_password = random_password.vpn_admin.result })

  root_block_device {
    encrypted = true
  }

  tags = { Name = local.instance_name }
}

output "vpn_ip" {
  value = aws_instance.openvpn.public_ip
}

output "vpn_admin_url" {
  value = "https://${aws_instance.openvpn.public_ip}:943/admin (user: openvpn, password: aws ssm get-parameter --with-decryption --name ${aws_ssm_parameter.vpn_admin_password.name})"
}
