# tflint settings for every Terraform root (terraform/ and each infra-dev layer).
# CI runs: tflint --chdir=<dir> --config=$PWD/.tflint.hcl
config {
  call_module_type = "local"
}

plugin "terraform" {
  enabled = true
  preset  = "recommended"
}

plugin "aws" {
  enabled = true
  version = "0.50.0"
  source  = "github.com/terraform-linters/tflint-ruleset-aws"
}
