# ShowTime dev environment on AWS (EC2 + ALB + RDS)

Layered Terraform in the same style as `expense-infra-dev`: one folder per layer, each with its own
remote state (`parthu-tf-remote-state`, key `showtime-dev-<layer>`), sharing IDs through SSM Parameter Store
(`/showtime/dev/...`). Backend and frontend run from golden AMIs baked with `ansible-pull`, in Auto Scaling Groups.

This is the EC2 path. `../terraform/` is the separate EKS path used by the Jenkins + Helm + ArgoCD pipeline.

## Architecture

```
                      showtime-cdn.<domain>               showtime-dev.<domain>
 user ──HTTPS──► CloudFront (100-cdn) ──HTTPS──► web ALB (80-web-alb, public, ACM cert from 70-acm)
                                                        │ :80
                                                        ▼
                                  frontend ASG (90-frontend, private) nginx: React app, /api proxy
                                                        │ http://backend.app-dev.<domain>
                                                        ▼
                                  app ALB (50-app-alb, internal)
                                                        │ :4000
                                                        ▼
                                  backend ASG (60-backend, private) Node API
                                         │ 5432 (TLS)                │ 6379
                                         ▼                           ▼
                                  RDS PostgreSQL 17 (40-rds)   ElastiCache Redis 7 (45-elasticache)

 admin: VPN (30-vpn, OpenVPN AS) and bastion (20-bastion) in the public subnets; security groups in 10-sg
```

| Layer | Creates |
|---|---|
| `00-vpc` | VPC 10.1.0.0/16, 2 public + 2 private + 2 database subnets, 2 NAT gateways, peering with the default VPC, DB and cache subnet groups |
| `10-sg` | Security groups for every tier, and only the rules each hop needs |
| `20-bastion` | Bastion host (RHEL 9 DevOps image) |
| `30-vpn` | OpenVPN Access Server; admin password generated and stored in SSM |
| `40-rds` | PostgreSQL 17 (`db.t4g.micro`, encrypted, TLS forced); writes `DATABASE_URL` to SSM |
| `45-elasticache` | Redis 7 (`cache.t4g.micro`); writes `REDIS_URL` to SSM |
| `50-app-alb` | Internal ALB + `*.app-dev.<domain>` DNS |
| `60-backend` | Golden AMI → launch template → ASG (CPU scaling) → app ALB rule `backend.app-dev.<domain>`; IAM role to read its settings; `JWT_SECRET` (generated) and `TMDB_API_KEY` in SSM |
| `70-acm` | Wildcard certificate `*.<domain>`, DNS-validated |
| `80-web-alb` | Public ALB, HTTPS (HTTP redirects to HTTPS) + `showtime-dev.<domain>` DNS |
| `90-frontend` | Golden AMI → launch template → ASG → web ALB rule `showtime-dev.<domain>` |
| `100-cdn` | CloudFront `showtime-cdn.<domain>`: caches `/assets/*`, passes everything else (including `/api`) through |

### How the backend gets its settings

Nothing secret is baked into an AMI. At every start, the `showtime-backend` systemd service runs
`/usr/local/bin/showtime-backend-env`, which reads all of `/showtime/dev/backend/*` from SSM (with the
instance's IAM role) into a root-only file in memory, `/run/showtime/backend.env`. The service then loads that file as environment variables:

| SSM parameter | Written by |
|---|---|
| `DATABASE_URL` (SecureString, `sslmode=verify-full`) | 40-rds |
| `REDIS_URL` | 45-elasticache |
| `JWT_SECRET` (SecureString, random) | 60-backend |
| `TMDB_API_KEY` (SecureString) | 60-backend, from `TF_VAR_tmdb_api_key` |
| `CORS_ORIGINS`, `TRUST_PROXY=2` | 60-backend |

To change a setting, update the parameter and roll the instances: `aws autoscaling start-instance-refresh --auto-scaling-group-name showtime-dev-backend`.

## Before you start

1. **Tools:** `terraform` (≥ 1.5) and `aws` CLI, configured for the account that owns `parthudevops.space` in Route 53.
2. **Remote state:** the S3 bucket `parthu-tf-remote-state` and the DynamoDB table `parthu-state-locking` (already used by expense).
3. **VPN key:** `~/Desktop/jdevops/openvpnas.pub` (or set `TF_VAR_vpn_public_key_path`).
4. **Push this repo first.** The bake instances run `ansible-pull` from `https://github.com/ParthuReddy31/ShowTime.git` (branch `main`),
   so `infra-dev/ansible`, `backend/` and `frontend/` must be on GitHub before `60-backend` and `90-frontend`.
5. **TMDB key:** `export TF_VAR_tmdb_api_key=<your v3 key>` (kept out of files).
6. **Admin networks:** the bastion and the VPN server accept connections only from `admin_cidrs`, which can't be `0.0.0.0/0`.
   `infra.sh` sets it to your current public IP when you don't: `export TF_VAR_admin_cidrs='["203.0.113.0/24"]'` to widen it.
   If your IP changes, run `./infra.sh apply 10-sg` again.
7. **Bake SSH key:** `60-backend` and `90-frontend` log in to the bake instance with an SSH key, not a password.
   They use `~/.ssh/id_ed25519` by default. To use a dedicated key instead (it must have no passphrase):
   `ssh-keygen -t ed25519 -N "" -f ~/.ssh/showtime-bake`, then
   `export TF_VAR_bake_public_key_path=~/.ssh/showtime-bake.pub TF_VAR_bake_private_key_path=~/.ssh/showtime-bake`.
   The baked AMIs turn off SSH password logins; use `aws ssm start-session` to reach app instances.

## Create it

```bash
cd infra-dev
export TF_VAR_tmdb_api_key=...

./infra.sh apply 00-vpc 10-sg 20-bastion 30-vpn          # network, security groups, bastion, VPN
terraform -chdir=30-vpn output vpn_admin_url              # set up OpenVPN, download the profile, CONNECT
./infra.sh apply 40-rds 45-elasticache 50-app-alb          # ~10 min (RDS)
./infra.sh apply 60-backend                                # needs the VPN: bakes the backend AMI (~10 min)
./infra.sh apply 70-acm 80-web-alb 90-frontend             # needs the VPN for 90-frontend
./infra.sh apply 100-cdn                                   # CloudFront takes ~5-10 min

terraform -chdir=80-web-alb output app_url                 # https://showtime-dev.parthudevops.space
terraform -chdir=100-cdn output cdn_url                    # https://showtime-cdn.parthudevops.space
```

`./infra.sh apply` with no layer runs all of them in order and asks before each one (`-y` to skip the questions).
You can also run plain Terraform in any folder: `cd 40-rds && terraform init && terraform apply`.

## Deploy a new version of the app

Push to `main`, then bake a new AMI for the part that changed. The ASG replaces its instances one by one:

```bash
terraform -chdir=60-backend apply -replace=aws_instance.backend     # on the VPN
terraform -chdir=90-frontend apply -replace=aws_instance.frontend
```

## Check and debug

```bash
curl https://showtime-dev.parthudevops.space/nginx-health            # frontend
curl http://backend.app-dev.parthudevops.space/readyz                # backend via app ALB (on the VPN)
aws ssm start-session --target <instance-id>                         # shell on any app instance, no SSH needed
sudo journalctl -u showtime-backend -f                               # backend logs (on the instance)
psql "postgres://showtime@postgres-dev.parthudevops.space/showtime?sslmode=require"   # on the VPN
```

## Destroy it

```bash
./infra.sh destroy        # all layers, in reverse order
```

The stopped bake instances and the AMIs are Terraform resources and are deleted with their layers.

## Cost (us-east-1, rough, while running)

| Item | ≈ $/month |
|---|---|
| 2 NAT gateways (from the shared VPC module) | 65 |
| 2 ALBs | 35 |
| RDS `db.t4g.micro` + ElastiCache `cache.t4g.micro` | 25 |
| 4 × `t3.micro` (bastion, VPN, backend, frontend) | 30 |
| CloudFront, Route 53, SSM, stopped bake disks | < 5 |
| **Total** | **≈ 160** |

Destroy it when you are not using it.
