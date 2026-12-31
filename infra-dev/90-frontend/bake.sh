#!/bin/bash
# Runs on the temporary bake instance: install Ansible, then configure this machine from the ShowTime repo.
# Usage: bake.sh <component> <environment> <domain> <repo> <branch> <vpc_cidr>
set -euo pipefail
COMPONENT=$1 ENVIRONMENT=$2 DOMAIN=$3 REPO=$4 BRANCH=$5 VPC_CIDR=$6

dnf install -y ansible-core git

# pull mechanism: clone the repo and run the playbook against this machine
ansible-pull -i localhost, -U "$REPO" -C "$BRANCH" infra-dev/ansible/main.yml \
  -e COMPONENT="$COMPONENT" -e ENVIRONMENT="$ENVIRONMENT" -e DOMAIN_NAME="$DOMAIN" -e VPC_CIDR="$VPC_CIDR"
