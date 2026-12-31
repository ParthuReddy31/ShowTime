# ShowTime: a DevSecOps OTT streaming platform

## 1. What is this project?

**ShowTime is a movie and TV streaming website, plus everything needed to build, secure, ship and run it.** Think of a small Netflix:
you sign up, pick a profile, browse rows of movies and shows, search, add titles to My List, watch trailers, and continue
where you left off.

The app is only half of the project. The other half is the **DevOps and security work around it**:

| Part | What it gives you |
|---|---|
| **The app** | React website + Node.js API + PostgreSQL database + Redis cache |
| **Containers** | Hardened Docker images (non-root, read-only, health checks) |
| **CI/CD pipeline** | Jenkins runs tests and 8 security scanners, and **blocks the release** if anything serious is found |
| **Supply chain security** | Every image gets a software bill of materials (SBOM) and a Cosign signature; Kubernetes refuses unsigned images |
| **Infrastructure as code** | Terraform builds the whole AWS environment: either **EC2 + load balancers** or **EKS (Kubernetes)** |
| **Configuration management** | Ansible configures servers and builds the golden AMIs |
| **GitOps** | ArgoCD deploys whatever version is committed to Git |
| **Monitoring** | Prometheus metrics, a Grafana dashboard and alert rules |

> Movie data comes from [TMDB](https://www.themoviedb.org/). This product uses the TMDB API but is not endorsed or certified by TMDB.

### App features

- **Accounts and profiles:** sign up and sign in, with up to 5 profiles per account
- **Kids profiles:** every row, search and recommendation is filtered to family-safe titles. The filtering happens on the server, so the browser can't bypass it.
- **My List, Continue watching** (with resume position), **Like/Dislike**, and **"Picked for you"** recommendations
- **Real trailers:** the app saves your progress every 10 seconds and resumes where you stopped
- **Top 10 row**, shareable title and search links, lazy-loaded rows, mobile menu

---

## 2. How it works

### 2.1 The application

```mermaid
flowchart LR
  user((Viewer)) --> web[web<br/>nginx + React app]
  web -- "/api" --> api[api<br/>Node.js / Express]
  api --> pg[(PostgreSQL<br/>accounts, profiles,<br/>list, progress, ratings)]
  api --> redis[(Redis<br/>TMDB cache)]
  api --> tmdb[[TMDB API]]
  prom[Prometheus] -- scrape /metrics --> api
  prom --> graf[Grafana]
```

1. **The browser loads the React app** from nginx. That bundle contains no secrets and is identical for every environment.
2. **Every data request goes to `/api`.** The browser never calls TMDB directly, so the TMDB key stays on the server.
3. **The API** checks the login token (JWT), applies kids filtering, and fetches movie data from TMDB through an allow-list of endpoints.
   It caches TMDB answers in **Redis** for 15 minutes, and falls back to memory if Redis is down.
4. **PostgreSQL** stores accounts, profiles, My List, watch progress and ratings. The API creates the tables itself when it starts (migrations).
5. **`/healthz`, `/readyz` and `/metrics`** tell load balancers and Prometheus whether the API is alive, is ready, and how it is performing.

### 2.2 From `git push` to production

```mermaid
flowchart LR
  dev[git push] --> jenkins
  subgraph jenkins[Jenkins pipeline]
    direction LR
    a[Gitleaks] --> b[Lint + tests] --> c[SonarQube + gate] --> d[npm audit · Dependency-Check<br/>Trivy fs · Trivy IaC · Hadolint]
    d --> e[Build images] --> f[Trivy image + SBOM] --> g[Push + Cosign sign/attest] --> h[Bump tag in Git]
  end
  h --> argo[ArgoCD] --> kyv{Kyverno<br/>signed? pinned? non-root?} --> eks[EKS]
  eks --> zap[OWASP ZAP DAST]
```

Jenkins tests and scans every change. A main-branch build that passes is pushed, signed and recorded in Git, then ArgoCD deploys it.
Kyverno re-checks the image when Kubernetes admits it, and OWASP ZAP attacks the live site. The stages are listed one by one in [section 7](#7-the-cicd-pipeline-stage-by-stage).

### 2.3 Ways to run it

| # | Where | How | Use it for |
|---|---|---|---|
| 1 | Your laptop | `docker compose` (`make up`) | The quickest way to try the app |
| 2 | Your laptop | Bash script, one step at a time | Learning what each container does |
| 3 | Your laptop | Ansible playbook | The same steps as Ansible tasks |
| 4 | Your laptop | minikube + Helm | Testing the real Kubernetes setup before AWS |
| 5 | AWS | **EC2**: Terraform layers + golden AMIs + Auto Scaling | A classic VM deployment ([section 5](#5-deploy-to-aws-option-a-ec2-infra-dev)) |
| 6 | AWS | **EKS**: Terraform + Helm + ArgoCD + Jenkins | The full DevSecOps GitOps setup ([section 6](#6-deploy-to-aws-option-b-eks--gitops-terraform)) |

---

## 3. What's in the repository

```
ShowTime/
├── backend/                  Node.js 22 API
│   ├── src/
│   │   ├── server.js         start-up: migrations, graceful shutdown
│   │   ├── app.js            Express app: helmet, CORS, rate limits, probes, /metrics
│   │   ├── config.js         settings from environment variables (refuses to start in prod without secrets)
│   │   ├── db.js, repo.js    Postgres pool, locked migrations, all SQL
│   │   ├── cache.js          Redis cache with in-memory fallback
│   │   ├── metrics.js        Prometheus metrics
│   │   ├── services/tmdb.js  allow-listed TMDB client + kids filtering
│   │   ├── routes/           auth, catalog, profiles (list, progress, ratings, recommendations)
│   │   └── migrations/       SQL schema
│   ├── test/                 API tests (node:test + supertest, no database needed)
│   └── Dockerfile            multi-stage, non-root, tini
├── frontend/                 React 18 + TypeScript + Vite + MUI + React Query
│   ├── src/pages/            Login, Profiles, Browse, MyList, Search, Watch
│   ├── src/components/       Hero, rows, title cards, detail dialog, header
│   ├── nginx/                nginx config with CSP and an /api proxy
│   └── Dockerfile            builds with Node, serves with unprivileged nginx
├── docker-compose.yml        the whole stack locally (way 1)
├── scripts/
│   ├── manual-run.sh         the same stack with plain docker commands, step by step (way 2)
│   └── minikube.sh           local Kubernetes (way 4)
├── ansible/                  playbooks to run the stack locally with Ansible (way 3)
├── infra-dev/                AWS EC2 environment: 12 Terraform layers + AMI-baking Ansible (way 5)
├── terraform/                AWS EKS environment: VPC, EKS, add-ons, optional RDS/ElastiCache (way 6)
├── helm/showtime/            Helm chart (+ alert rules and Grafana dashboard in files/)
├── argocd/                   AppProject + Application (GitOps)
├── policies/kyverno/         admission policies
├── monitoring/               Prometheus + Grafana provisioning for local runs
├── loadtest/k6-smoke.js      load test with SLO thresholds
├── Jenkinsfile               the full DevSecOps pipeline
├── .github/workflows/        pull request checks on GitHub Actions
├── sonar-project.properties, .gitleaks.toml, .trivyignore, .hadolint.yaml
└── Makefile                  shortcuts (make help)
```

---

## 4. Run it on your laptop

### 4.0 One-time setup (all local options)

1. Install and start **Docker Desktop**.
2. Get a free **TMDB API key**: themoviedb.org → Settings → API → "API Key (v3)".
3. Create your settings file:

   ```bash
   cp .env.example .env
   # edit .env: set TMDB_API_KEY, and JWT_SECRET to the output of: openssl rand -hex 32
   ```

`.env` is ignored by Git. Never commit it.

### 4.1 Docker Compose (quickest)

```bash
make up                           # docker compose up -d --build
open http://localhost:8081        # sign up, create a Kids profile, browse
make logs                         # follow the API logs
make monitoring                   # adds Prometheus :9090 and Grafana :3000 (admin / GRAFANA_ADMIN_PASSWORD)
make loadtest                     # k6 load test against the local stack
make down                         # stop everything and delete the local data
```

### 4.2 Bash script, step by step

`scripts/manual-run.sh` does what Compose does, but with plain `docker` commands. Before each step it says what will
happen and waits for you to press Enter, then prints the exact command it runs (with secrets hidden).

```bash
./scripts/manual-run.sh up        # pauses before each step
./scripts/manual-run.sh up -y     # no pauses
./scripts/manual-run.sh status    # list the containers
./scripts/manual-run.sh logs      # follow the API logs
./scripts/manual-run.sh down      # remove the containers, keep the database
./scripts/manual-run.sh wipe      # also delete the database
```

The steps are:
1. Check Docker
2. Load and check `.env`
3. Check that ports 4000 and 8081 are free
4. Create a network
5. Create a database volume
6. Start PostgreSQL and wait until it's ready
7. Start Redis and wait until it's ready
8. Build the API image
9. Start the API and wait for `/readyz`
10. Build the web image
11. Start the web container
12. Smoke test

Then open **http://localhost:8081**.

### 4.3 Ansible

`ansible/run.yml` runs the same 12 steps with Ansible's Docker modules. It is safe to run again: a second run updates what's already there.

```bash
cd ansible
ansible-galaxy collection install -r requirements.yml   # once
ansible-playbook run.yml                                # run every step
ansible-playbook run.yml --step                         # ask before each step
ansible-playbook stop.yml                               # stop (keeps the database)
ansible-playbook stop.yml -e wipe=true                  # stop and delete the database
```

Options 4.2 and 4.3 use the same container names, so either one can stop what the other started.
Don't run them at the same time as `make up`, because they all use port 8081.

### 4.4 Kubernetes on your laptop (minikube)

This tests the real Helm chart before AWS: probes, Ingress, NetworkPolicies enforced by Calico, and non-root pods.
You also need `brew install minikube kubectl helm`.

```bash
make mk-up                          # minikube (profile "showtime") + ingress + metrics-server, builds images, helm install
MONITORING=1 make mk-up             # same, plus kube-prometheus-stack with the ServiceMonitor, alerts and dashboard

# Open it through the ingress:
echo "127.0.0.1 showtime.local" | sudo tee -a /etc/hosts   # once
minikube -p showtime tunnel                                # keep running in another terminal
open http://showtime.local
make mk-test                        # smoke test: web, register (Postgres), catalog (TMDB + Redis)

# Or without the ingress:
make mk-open                        # http://localhost:8082

make mk-deploy                      # after code changes: rebuild images + rolling restart
make mk-status | mk-down | mk-destroy
```

Local overrides live in `helm/showtime/values-minikube.yaml`: local images with `pullPolicy: Never`, 1 replica, no HPA/PDB, and the host `showtime.local`.
Kyverno isn't installed locally, because it would reject the unsigned dev images.

### 4.5 Live-reload development

Run only Postgres and Redis in Docker, then run `npm run dev` in `backend/` (port 4000) and in `frontend/` (port 5173, which forwards `/api` to the backend).

```bash
make test      # unit tests for API and web
make lint      # lint and typecheck
make scan      # the same Gitleaks + Trivy scans as CI
```

### API overview

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/auth/register`, `/api/auth/login` | Account + JWT (rate-limited) |
| GET/POST/DELETE | `/api/profiles[/:id]` | Manage profiles (max 5, kids flag) |
| GET | `/api/catalog/:type/trending` · `/category/:c` · `/genre/:id` · `/:id` · `/:id/similar` · `/search?q=` | TMDB proxy; send `X-Profile-Id` for kids filtering |
| GET | `/api/public/posters` | Posters for the login page wall (no login needed) |
| GET/POST/DELETE | `/api/profiles/:id/watchlist` | My List |
| GET/PUT/DELETE | `/api/profiles/:id/progress` | Continue watching |
| GET/PUT | `/api/profiles/:id/ratings` | Like (1), dislike (-1), clear (0) |
| GET | `/api/profiles/:id/recommendations` | "Picked for you" |
| GET | `/healthz`, `/readyz`, `/metrics` | Probes and Prometheus (not exposed through the ingress) |

---

## 5. Deploy to AWS, option A: EC2 (`infra-dev/`)

A classic three-tier VM setup, built in **12 Terraform layers** in the same style as `expense-infra-dev`.
Each layer has its own remote state, and layers pass IDs to each other through **SSM Parameter Store**.

```
 user ─HTTPS─► CloudFront ─► public web ALB ─► frontend ASG (nginx + React) ─► internal app ALB ─► backend ASG (Node API)
                                                                                                     │            │
                                                                                         RDS PostgreSQL 17   ElastiCache Redis
 admin access: OpenVPN + bastion
```

**How it's built:**
1. **Network first:** VPC, subnets, NAT gateways, security groups, bastion and VPN (layers `00`–`30`).
2. **Data stores:** RDS PostgreSQL and ElastiCache Redis (`40`, `45`). Their connection strings are saved in SSM.
3. **Golden AMIs:** for the backend and frontend, Terraform starts a temporary server and logs in to it with an SSH key (never a password). `ansible-pull` then installs the app on it from this repo (`infra-dev/ansible`) and turns off SSH password logins, and Terraform stops the server and turns it into an AMI (`60`, `90`).
4. **Auto Scaling Groups** run that AMI behind the load balancers. They scale on CPU, and a new AMI replaces the servers one by one.
5. **No secrets in AMIs:** each backend server reads its settings from SSM when it starts, using its IAM role. The settings are the database URL, the JWT secret and the TMDB key.
6. **HTTPS:** an ACM wildcard certificate covers the public ALB and CloudFront (`70`, `80`, `100`).

**How to run it:**

```bash
cd infra-dev
export TF_VAR_tmdb_api_key=<your TMDB key>
./infra.sh apply 00-vpc 10-sg 20-bastion 30-vpn     # then connect to the VPN
./infra.sh apply 40-rds 45-elasticache 50-app-alb 60-backend 70-acm 80-web-alb 90-frontend 100-cdn
# → https://showtime-dev.parthudevops.space   and   https://showtime-cdn.parthudevops.space
./infra.sh destroy                                   # remove everything (≈ $160/month while it runs)
```

Before you apply, check four things:
- this repo is pushed to GitHub (the bake servers pull from it)
- you are on the VPN for `60-backend` and `90-frontend`
- you have an SSH key with no passphrase for the bake login: `~/.ssh/id_ed25519` by default, or set `TF_VAR_bake_public_key_path` and `TF_VAR_bake_private_key_path`
- the state bucket and lock table exist

All the details are in [infra-dev/README.md](infra-dev/README.md).

---

## 6. Deploy to AWS, option B: EKS + GitOps (`terraform/`)

### 6.1 Infrastructure (Terraform)

```bash
cd terraform
cp terraform.tfvars.example terraform.tfvars    # set your IP in cluster_admin_cidrs
terraform init && terraform apply               # ~20 min: VPC, EKS, ingress-nginx, Prometheus/Grafana, ArgoCD, Kyverno
$(terraform output -raw configure_kubectl)      # point kubectl at the cluster
```

Set `enable_managed_data = true` to get RDS PostgreSQL and ElastiCache instead of databases inside the cluster.
If you do, also:
- set `postgresql.enabled=false` and `redis.enabled=false` in the Helm values
- use `terraform output database_url` and `terraform output redis_url` in the secret

### 6.2 Secrets and policies

```bash
export TMDB_API_KEY=... JWT_SECRET=$(openssl rand -hex 32)
export DATABASE_URL=postgres://showtime:change-me@showtime-postgres:5432/showtime   # in-cluster DB
export REDIS_URL=redis://showtime-redis:6379
make k8s-secret
kubectl apply -f policies/kyverno/      # paste your cosign.pub into the signature policy first
```

> Change `postgresql.password` in `values.yaml` (and in `DATABASE_URL`) before any real use. For production, manage secrets with External Secrets + AWS Secrets Manager.

### 6.3 GitOps

Replace `YOUR_GITHUB_USER`, `YOUR_DOCKERHUB_USER` and the hostname in:
- `argocd/*.yaml`
- `helm/showtime/values.yaml`
- `Jenkinsfile`
- the Kyverno policy

Then run:

```bash
kubectl apply -f argocd/project.yaml -f argocd/application.yaml
kubectl -n argocd get secret argocd-initial-admin-secret -o jsonpath='{.data.password}' | base64 -d
```

From now on, every green Jenkins build on `main` commits the new image tag, and ArgoCD rolls it out with zero downtime.

### 6.4 Jenkins setup

Use a Jenkins agent with Docker and git, and install these plugins:
- Pipeline, Git, NodeJS, SonarQube Scanner
- OWASP Dependency-Check, Credentials Binding
- Email Extension, Slack Notification, HTML Publisher
- Workspace Cleanup, Timestamper

| Configure | Name/ID |
|---|---|
| Tools → NodeJS installation (Node 22) | `node22` |
| Tools → SonarQube Scanner | `sonar-scanner` |
| Tools → Dependency-Check | `DP-Check` |
| System → SonarQube server (with token) | `sonar-server` |
| SonarQube → Webhook → `http://<jenkins>/sonarqube-webhook/` | needed for the quality gate |
| Credentials: Docker Hub user/password | `dockerhub` |
| Credentials: GitHub user/token (repo write) | `github-push` |
| Credentials: secret file `cosign.key` | `cosign-key` |
| Credentials: secret text cosign password | `cosign-password` |

Generate the signing key once:

```bash
docker run --rm -it -v "$PWD":/k -w /k gcr.io/projectsigstore/cosign:v2.4.3 generate-key-pair
```

Keep `cosign.key` in Jenkins only. `cosign.pub` goes into the Kyverno policy.

Create a **Multibranch Pipeline** that points at your repo:
- **Pull requests** run the tests and scans.
- **`main`** also pushes, signs, deploys and runs DAST.

---

## 7. The CI/CD pipeline, stage by stage

| # | Stage | Tool | Fails the build when |
|---|---|---|---|
| 1 | Checkout | git | skips itself for CI's own `[skip ci]` commits (prevents loops) |
| 2 | Secret scan | Gitleaks (default rules + a custom rule for passwords written into Terraform) | any credential is found in the repo history |
| 3 | Build & unit test (parallel) | npm, node:test, Vitest | lint, typecheck or a test fails |
| 4 | SAST | SonarQube | – |
| 5 | Quality gate | SonarQube | the gate fails (bugs, vulnerabilities, coverage, duplication) |
| 6 | SCA | npm audit + OWASP Dependency-Check | HIGH+ advisory / CVSS ≥ 9 |
| 6 | Filesystem scan | Trivy fs | fixable HIGH/CRITICAL CVE or a leaked secret |
| 6 | IaC scan | Trivy config | HIGH/CRITICAL misconfiguration in Terraform/Helm/Dockerfiles |
| 6 | Dockerfile lint | Hadolint | Dockerfile best-practice warnings |
| 7 | Build images | Docker | – |
| 8 | Image scan + SBOM | Trivy image, Syft | fixable HIGH/CRITICAL CVE in the image |
| 9 | Push & sign | Docker Hub, Cosign | – (the signature + SBOM attestation are pushed next to the image) |
| 10 | GitOps | yq + git | – (ArgoCD deploys the committed tag) |
| 11 | DAST | OWASP ZAP baseline | marks the build **unstable** (the release is already live) |
| post | Reports + notify | HTML Publisher, Slack, email | – |

When Kubernetes admits a pod, **Kyverno** re-checks that the image is signed, pinned and hardened. Even a manual `kubectl apply` can't bypass the pipeline.
GitHub Actions (`.github/workflows/pr-checks.yml`) runs the fast checks on every pull request: tests, Gitleaks, Trivy, Hadolint and image scans.

---

## 8. Security design notes

- **No client-side secrets.** The app bundle is identical for every environment, and the TMDB key never leaves the API.
- **Not an open proxy.** The catalog accepts only known media types, categories and numeric ids, and requires login. This protects your TMDB quota.
- **Authorisation.** Every profile route checks that the profile belongs to the caller's account. A foreign `X-Profile-Id` returns 403.
- **Login hardening:**
  - bcrypt (cost 12)
  - logins for unknown emails take the same time as for real ones, so attackers can't find out which emails have accounts
  - rate-limited login and signup routes
  - JWTs pinned to HS256
  - the API won't start in production without `JWT_SECRET`
- **Correct client IPs behind proxies.** `TRUST_PROXY` tells the API how many proxies sit in front of it (1 on Kubernetes, 2 on EC2), so rate limits apply per user and not per proxy.
- **Input validation.** Every request body is validated with zod. Image paths are regex-checked, which blocks path traversal.
- **Logs.** The `Authorization` header is removed from logs.
- **Kubernetes:**
  - restricted Pod Security settings
  - no service-account tokens mounted
  - default-deny NetworkPolicies
  - `/metrics` reachable only from the monitoring namespace
- **AWS (EKS):** KMS-encrypted secrets, control-plane audit logs, IMDSv2 with hop limit 1, encrypted volumes, VPC flow logs, and private subnets for nodes and databases.
- **AWS (EC2):**
  - app servers in private subnets
  - security groups that allow only the next hop
  - generated passwords stored in SSM
  - no SSH passwords: the AMI bake logs in with an SSH key, the baked AMIs reject password and root logins, and you reach servers with `aws ssm start-session`
  - TLS to RDS with certificate verification
  - IMDSv2
  - a hardened systemd service

## 9. Compared with the tutorial project it started from

ShowTime was inspired by the popular "Netflix clone DevSecOps" tutorial, but it was rebuilt from scratch with its own design.

| Area | Tutorial project | ShowTime |
|---|---|---|
| **Architecture** | Frontend only; the browser calls TMDB directly | React frontend + Node.js API + PostgreSQL + Redis |
| **API key safety** | TMDB key baked into the JS bundle; a real key committed in `.env` | Key lives only on the server, which calls TMDB through an allow-list. No secrets in Git or images |
| **Users** | None | Sign up and sign in (bcrypt + JWT), up to 5 **profiles per account** |
| **Kids mode** | None | **Kids profiles**, filtered on the server |
| **Personal features** | None | **My List**, **Continue watching**, **Like/Dislike**, **"Picked for you"** |
| **Playback** | Hard-coded demo video | The title's real trailer, with saved progress and resume |
| **Performance** | Every page load hits TMDB | Redis cache (15-minute TTL) with an in-memory fallback |
| **Runtime** | Node 16 (end of life) | Node 22 LTS, Express 5, React 18, Vite 6, MUI 6 |
| **Containers** | Runs as root, no healthcheck | Non-root, read-only, all capabilities dropped, healthchecks, graceful shutdown |
| **Web server** | Default nginx | Unprivileged nginx with a strict **Content-Security-Policy** |
| **Tests** | None | API and frontend tests, with coverage sent to Sonar |
| **Security gates** | Nothing fails the build | Sonar gate, Trivy, npm audit, Dependency-Check, Gitleaks and Hadolint all **fail the build** |
| **Supply chain** | `:latest` tag | Immutable tags, **CycloneDX SBOM**, **Cosign signing** + attestation |
| **DAST** | – | **OWASP ZAP** against the live deployment |
| **Deployment** | `docker run` + `kubectl apply` | **GitOps** with ArgoCD, or EC2 Auto Scaling with golden AMIs |
| **Kubernetes** | 2 plain YAML files | **Helm chart** with probes, HPA, PDB, NetworkPolicies, Ingress |
| **Policy enforcement** | – | **Kyverno** blocks `:latest`, root containers and **unsigned images** |
| **Infrastructure** | Created by clicking in the console | **Terraform** for both EKS and EC2 |
| **Monitoring** | Node exporter + an imported dashboard | App metrics, a custom Grafana dashboard, **alert rules** |
| **Notifications** | Email | Slack + email with scan reports attached |
| **Load testing** | – | **k6** with SLO thresholds |
| **Local running** | Long manual README | Compose, a step-by-step script, Ansible, minikube, `Makefile` |

## 10. What has been verified

**Checked while building this project:**
- **API tests:** 14/14 pass. ESLint is clean.
- **Frontend:** the TypeScript typecheck and production build pass, and the Vitest unit tests pass. These cover shared helpers only; there are no component tests.
- **Docker Compose:** smoke-tested end to end: registration, profiles, My List, progress, readiness, metrics, CSP headers, and non-root containers. The TMDB screens weren't checked, because no real API key was available.
- **Helm:** the chart lints, and all 22 rendered resources pass strict `kubeconform` validation against Kubernetes 1.32.
- **Terraform:** `terraform validate` passes for `terraform/` and for all 12 layers of `infra-dev/` (re-checked for `60-backend` and `90-frontend` after the switch to SSH-key bakes).
- **Gitleaks Terraform rule:** its pattern was tested against the old password file (caught) and the current tree (nothing found). Gitleaks itself hasn't been run with it yet.
- **Ansible:**
  - every playbook passes its syntax check
  - the AMI templates render correctly
  - the SSM settings loader was tested against a fake AWS CLI
  - `ansible/run.yml` stops cleanly when Docker isn't running

**Not run yet:**
- the Jenkinsfile and the GitHub Actions workflow
- the k6 load test, the Kyverno policies and the ArgoCD manifests
- `scripts/manual-run.sh` and `ansible/run.yml` end to end with Docker running
- anything against a real AWS account, including the SSH-key bake and the SSH lock-down in the baked AMIs

## 11. Cost and clean-up

| Environment | Rough cost | Tear down |
|---|---|---|
| EC2 (`infra-dev/`) | ≈ $160/month, mostly the 2 NAT gateways and 2 ALBs | `cd infra-dev && ./infra.sh destroy` |
| EKS (`terraform/`) | ≈ $5–6/day: control plane, 2 Spot t3.medium nodes, NAT gateway and NLB | `kubectl delete -f argocd/application.yaml && cd terraform && terraform destroy` |

On EKS, delete the ArgoCD application first. That removes the app's load balancers before Terraform deletes the network.

## 12. Ideas for the next iteration

- Profile PIN lock (stops kids switching to an adult profile)
- Refresh tokens in httpOnly cookies
- External Secrets Operator for secrets
- Argo Rollouts canary releases gated on the Prometheus error rate
- OpenTelemetry tracing (Tempo) and Loki for logs
- Playwright end-to-end tests in CI
- Multi-environment overlays (dev/stage/prod)
- Velero backups
