<div align="center">

# 🎬 ShowTime

### A small Netflix, built and shipped the DevSecOps way

**Movie & TV streaming app** · **8 security scanners in CI** · **signed images** · **GitOps** · **Terraform on AWS**

[![PR checks](https://github.com/ParthuReddy31/ShowTime/actions/workflows/pr-checks.yml/badge.svg)](https://github.com/ParthuReddy31/ShowTime/actions/workflows/pr-checks.yml)
![Node 22](https://img.shields.io/badge/Node-22_LTS-339933?logo=nodedotjs&logoColor=white)
![React 18](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![PostgreSQL 17](https://img.shields.io/badge/PostgreSQL-17-4169E1?logo=postgresql&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-cache-DC382D?logo=redis&logoColor=white)
<br/>
![Docker](https://img.shields.io/badge/Docker-hardened-2496ED?logo=docker&logoColor=white)
![Kubernetes](https://img.shields.io/badge/Kubernetes-Helm-326CE5?logo=kubernetes&logoColor=white)
![Terraform](https://img.shields.io/badge/Terraform-AWS-7B42BC?logo=terraform&logoColor=white)
![Ansible](https://img.shields.io/badge/Ansible-AMIs-EE0000?logo=ansible&logoColor=white)
![Jenkins](https://img.shields.io/badge/Jenkins-pipeline-D24939?logo=jenkins&logoColor=white)
![ArgoCD](https://img.shields.io/badge/ArgoCD-GitOps-EF7B4D?logo=argo&logoColor=white)

[⚡ Quick start](#quick-start) ·
[🧭 Pick your path](#paths) ·
[🏗️ How it works](#how) ·
[🛡️ Security](#security) ·
[☁️ AWS](#aws) ·
[✅ Status](#verified)

</div>

---

## 🎯 In one breath

> You sign up, pick a profile, browse rows of movies and shows, search, add to **My List**, watch the **real trailer**,
> and pick up **where you left off**. Behind it: a pipeline that **refuses to ship** anything with a leaked secret,
> a serious CVE or an unsigned image.

<table>
<tr>
<td width="50%" valign="top">

### 🍿 The app

- 👤 Accounts with up to **5 profiles**
- 🧒 **Kids profiles**, filtered **on the server**
- ⭐ My List · Continue watching · Like/Dislike
- 🎯 **"Picked for you"** recommendations
- ▶️ Real trailers, progress saved every 10 s
- 🔟 Top 10 row, shareable links, mobile menu

</td>
<td width="50%" valign="top">

### ⚙️ The platform around it

- 🐳 Hardened containers (non-root, read-only)
- 🔍 Jenkins: tests + **8 scanners**, blocks bad releases
- 🤖 PR checks lint the IaC too: **tflint · checkov · ansible-lint · actionlint**
- 🔐 Optional **GitHub Actions → ECR** release with **AWS OIDC** (no stored keys)
- ✍️ **SBOM + Cosign** signature on every image
- 🚦 **Kyverno** rejects unsigned images in Kubernetes
- 🏗️ **Terraform**: EC2 *or* EKS on AWS
- 🔄 **ArgoCD** GitOps · 📈 Prometheus + Grafana

</td>
</tr>
</table>

> [!NOTE]
> Movie data comes from [TMDB](https://www.themoviedb.org/). This product uses the TMDB API but is not endorsed or certified by TMDB.

---

## 🆕 What's new

<table>
<tr>
<td width="50%" valign="top">

### 🔑 No more SSH passwords
- 🗝️ Image bakes log in with an **SSH key**
- 🚫 Baked AMIs **reject password and root logins**
- 🔎 New **Gitleaks rule** catches passwords in `.tf` files
- 🧱 Bastion & VPN **only reachable from your IP**, never `0.0.0.0/0`

</td>
<td width="50%" valign="top">

### 🤖 Stronger CI/CD
- 🏗️ **tflint + checkov** on all 13 Terraform roots
- 🅰️ **ansible-lint** (production profile), 🧪 **actionlint**
- 📌 Every action **pinned to a commit hash** + **Dependabot**
- ☁️ Opt-in **release to ECR** via OIDC ([how](#gha-release))

</td>
</tr>
</table>

<a id="sessions"></a>

### 🍪 Sessions that scripts can't steal

```mermaid
sequenceDiagram
  participant B as Browser (React)
  participant A as API
  B->>A: POST /api/auth/login
  A-->>B: access token (15 min, kept in memory) + httpOnly refresh cookie
  B->>A: GET /api/profiles · Authorization: Bearer …
  A-->>B: 401 (access token expired)
  B->>A: POST /api/auth/refresh (cookie sent automatically)
  A-->>B: new access token + new cookie (old one is now used)
  B->>A: retry GET /api/profiles ✅
```

- 🧠 The **access token lives only in memory** (never `localStorage`) and expires in **15 minutes**
- 🍪 The **refresh token is an httpOnly, SameSite=Strict cookie**, sent only to `/api/auth`; `Secure` is on whenever the site is HTTPS
- 🔄 **Rotated on every use**; replaying an old one **revokes the whole login** (theft detection), with a 30 s grace for two tabs refreshing at once
- 🗄️ Only a **SHA-256 hash** is stored in Postgres; **sign-out revokes** the session server-side; tokens are **redacted from logs**

<sub>Along the way the new linters caught a real bug (`ansible/run.yml` used an invalid `capabilities_drop` option, now `cap_drop`) and pushed some cheap hardening: encrypted root volumes, IMDSv2 on bake servers, descriptions on every security-group rule.</sub>

---

<a id="quick-start"></a>

## ⚡ Quick start (60 seconds)

```bash
cp .env.example .env          # set TMDB_API_KEY, and JWT_SECRET=$(openssl rand -hex 32)
make up                       # build + start the whole stack with Docker Compose
open http://localhost:8081    # sign up → create a Kids profile → browse
```

> [!TIP]
> You need **Docker Desktop** running and a free **TMDB v3 API key** (themoviedb.org → Settings → API).
> `.env` is ignored by Git. Never commit it.

---

<a id="paths"></a>

## 🧭 Pick your path

| | Where | How | Best for | Go |
|:-:|---|---|---|:-:|
| 1️⃣ | 💻 Laptop | `docker compose` | Trying the app fast | [▶](#p1) |
| 2️⃣ | 💻 Laptop | Bash script, step by step | Learning what each container does | [▶](#p2) |
| 3️⃣ | 💻 Laptop | Ansible playbook | The same steps as Ansible tasks | [▶](#p3) |
| 4️⃣ | 💻 Laptop | minikube + Helm | Testing the real Kubernetes setup | [▶](#p4) |
| 5️⃣ | ☁️ AWS | **EC2**: Terraform layers + golden AMIs | A classic VM deployment | [▶](#p5) |
| 6️⃣ | ☁️ AWS | **EKS**: Terraform + Helm + ArgoCD + Jenkins | The full GitOps setup | [▶](#p6) |

---

<a id="how"></a>

## 🏗️ How it works

### The app

```mermaid
flowchart LR
  user((👤 Viewer)) --> web[🌐 web<br/>nginx + React]
  web -- "/api" --> api[⚙️ api<br/>Node.js / Express]
  api --> pg[(🐘 PostgreSQL<br/>accounts · profiles<br/>list · progress · ratings)]
  api --> redis[(⚡ Redis<br/>TMDB cache)]
  api --> tmdb[[🎞️ TMDB API]]
  prom[📈 Prometheus] -- scrape /metrics --> api
  prom --> graf[📊 Grafana]
```

| Step | What happens | Why it matters |
|:-:|---|---|
| 1 | Browser loads the React app from nginx | The bundle has **no secrets** and is the same in every environment |
| 2 | Every data call goes to `/api` | The browser never talks to TMDB, so **the key stays on the server** |
| 3 | API checks the JWT, applies kids filtering, calls TMDB via an **allow-list** | Not an open proxy; kids can't bypass filtering |
| 4 | TMDB answers cached in **Redis for 15 min** | Falls back to memory if Redis is down |
| 5 | **PostgreSQL** stores accounts, profiles, lists, progress, ratings | Tables created by migrations at start-up |
| 6 | `/healthz` · `/readyz` · `/metrics` | Load balancers and Prometheus know if it's alive, ready and fast |

### From `git push` to production

```mermaid
flowchart LR
  dev([git push]) --> jenkins
  subgraph jenkins[🔧 Jenkins pipeline]
    direction LR
    a[🔑 Gitleaks] --> b[🧪 Lint + tests] --> c[📏 SonarQube + gate] --> d[🔍 npm audit · Dependency-Check<br/>Trivy fs · Trivy IaC · Hadolint]
    d --> e[🐳 Build images] --> f[🔬 Trivy image + SBOM] --> g[✍️ Push + Cosign] --> h[📝 Bump tag in Git]
  end
  h --> argo[🔄 ArgoCD] --> kyv{🚦 Kyverno<br/>signed? pinned? non-root?} --> eks[☸️ EKS]
  eks --> zap[🕷️ OWASP ZAP DAST]
  dev -. "or: release.yml (OIDC → ECR)" .-> gha[🤖 GitHub Actions] -.-> h
```

<sub>Solid line: the Jenkins release. Dotted line: the optional GitHub Actions release. Turn on one, not both.</sub>

<details>
<summary><b>📋 Every pipeline stage and what fails it</b></summary>

<br/>

| # | Stage | Tool | ❌ Fails the build when |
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
| 9 | Push & sign | Docker Hub, Cosign | – (signature + SBOM attestation pushed next to the image) |
| 10 | GitOps | yq + git | – (ArgoCD deploys the committed tag) |
| 11 | DAST | OWASP ZAP baseline | marks the build **unstable** (the release is already live) |
| post | Reports + notify | HTML Publisher, Slack, email | – |

When Kubernetes admits a pod, **Kyverno** re-checks that the image is signed, pinned and hardened, so even a manual `kubectl apply` can't bypass the pipeline.
**GitHub Actions** (`.github/workflows/pr-checks.yml`) runs the fast checks on every pull request:

| Job | Checks |
|---|---|
| `test` | lint, unit tests and `npm audit` for the API and the web app |
| `security` | Gitleaks (full history), Trivy (deps, secrets, IaC), Hadolint |
| `terraform` | `fmt -check`, `validate` and **tflint** (AWS ruleset) for `terraform/` and all 12 `infra-dev/` layers |
| `checkov` | Terraform, workflows and Dockerfiles; accepted findings are listed with reasons in `.checkov.yaml` |
| `ansible` | **ansible-lint** with the `production` profile on both Ansible folders (`.ansible-lint`) |
| `workflows` | **actionlint** + shellcheck on the workflow files |
| `images` | builds both images and fails on CRITICAL CVEs |

Every action is pinned to a **commit hash**, not a movable tag, and **Dependabot** (`.github/dependabot.yml`) opens weekly PRs for npm, Docker base images, actions and Terraform providers/modules.

</details>

---

## 🗂️ What's in the repo

<details>
<summary><b>Open the folder map</b></summary>

<br/>

```
ShowTime/
├── 🟢 backend/                 Node.js 22 API
│   ├── src/
│   │   ├── server.js           start-up: migrations, graceful shutdown
│   │   ├── app.js              Express app: helmet, CORS, rate limits, probes, /metrics
│   │   ├── config.js           settings from env vars (refuses to start in prod without secrets)
│   │   ├── db.js, repo.js      Postgres pool, locked migrations, all SQL
│   │   ├── cache.js            Redis cache with in-memory fallback
│   │   ├── metrics.js          Prometheus metrics
│   │   ├── services/tmdb.js    allow-listed TMDB client + kids filtering
│   │   ├── routes/             auth, catalog, profiles (list, progress, ratings, recommendations)
│   │   └── migrations/         SQL schema
│   ├── test/                   API tests (node:test + supertest, no database needed)
│   └── Dockerfile              multi-stage, non-root, tini
├── 🔵 frontend/                React 18 + TypeScript + Vite + MUI + React Query
│   ├── src/pages/              Login, Profiles, Browse, MyList, Search, Watch
│   ├── src/components/         Hero, rows, title cards, detail dialog, header
│   ├── nginx/                  nginx config with CSP and an /api proxy
│   └── Dockerfile              builds with Node, serves with unprivileged nginx
├── 🐳 docker-compose.yml       whole stack locally (path 1)
├── 📜 scripts/
│   ├── manual-run.sh           same stack, plain docker, step by step (path 2)
│   └── minikube.sh             local Kubernetes (path 4)
├── 🅰️ ansible/                 run the stack locally with Ansible (path 3)
├── ☁️ infra-dev/               AWS EC2: 12 Terraform layers + AMI-baking Ansible (path 5)
├── ☸️ terraform/               AWS EKS: VPC, EKS, add-ons, optional RDS/ElastiCache (path 6)
│   └── ci.tf                   ECR repos + GitHub OIDC release role + Kyverno ECR read access
├── ⛵ helm/showtime/           Helm chart (+ alert rules and Grafana dashboard in files/)
├── 🔄 argocd/                  AppProject + Application (GitOps)
├── 🚦 policies/kyverno/        admission policies
├── 📈 monitoring/              Prometheus + Grafana for local runs
├── 🏋️ loadtest/k6-smoke.js     load test with SLO thresholds
├── 🔧 Jenkinsfile              the full DevSecOps pipeline
├── 🤖 .github/
│   ├── workflows/pr-checks.yml  PR checks: tests, scanners, Terraform/Ansible/workflow linters
│   ├── workflows/release.yml    optional release to ECR with AWS OIDC
│   └── dependabot.yml           weekly update PRs (npm, Docker, actions, Terraform)
├── 🧹 .tflint.hcl, .checkov.yaml, .ansible-lint   linter settings (checkov skips carry reasons)
├── sonar-project.properties, .gitleaks.toml, .trivyignore, .hadolint.yaml
└── Makefile                    shortcuts (make help)
```

</details>

---

## 💻 Run it on your laptop

> [!IMPORTANT]
> **Once for every local path:** start Docker Desktop, then `cp .env.example .env` and set `TMDB_API_KEY` and `JWT_SECRET` (`openssl rand -hex 32`).

<a id="p1"></a>

### 1️⃣ Docker Compose

```bash
make up             # docker compose up -d --build   →  http://localhost:8081
make logs           # follow the API logs
make monitoring     # + Prometheus :9090 and Grafana :3000 (admin / GRAFANA_ADMIN_PASSWORD)
make loadtest       # k6 load test against the local stack
make down           # stop everything and delete local data
```

<a id="p2"></a>

### 2️⃣ Bash script, step by step

`scripts/manual-run.sh` does what Compose does with plain `docker` commands. Before each step it explains what's next, waits for **Enter**, and prints the exact command (secrets hidden).

```bash
./scripts/manual-run.sh up        # pauses before each step   (up -y: no pauses)
./scripts/manual-run.sh status    # list the containers
./scripts/manual-run.sh logs      # follow the API logs
./scripts/manual-run.sh down      # remove containers, keep the database
./scripts/manual-run.sh wipe      # also delete the database
```

<details>
<summary>The 12 steps it walks through</summary>

<br/>

`Check Docker` → `Load .env` → `Ports 4000 & 8081 free?` → `Network` → `DB volume` → `PostgreSQL (wait ready)` → `Redis (wait ready)` → `Build API` → `Start API (wait /readyz)` → `Build web` → `Start web` → `Smoke test`

</details>

<a id="p3"></a>

### 3️⃣ Ansible

`ansible/run.yml` runs the same 12 steps with Ansible's Docker modules. It's safe to run again: a second run updates what's already there.

```bash
cd ansible
ansible-galaxy collection install -r requirements.yml   # once
ansible-playbook run.yml                                # every step   (--step: ask before each)
ansible-playbook stop.yml                               # stop, keep the database
ansible-playbook stop.yml -e wipe=true                  # stop and delete the database
```

> [!WARNING]
> Paths 2 and 3 share container names, so either can stop what the other started. Don't run them alongside `make up`: all three use port **8081**.

<a id="p4"></a>

### 4️⃣ minikube + Helm

Tests the real Helm chart before AWS: probes, Ingress, NetworkPolicies enforced by Calico, non-root pods. Needs `brew install minikube kubectl helm`.

```bash
make mk-up                     # minikube (profile "showtime") + ingress + metrics-server, build, helm install
MONITORING=1 make mk-up        # + kube-prometheus-stack with ServiceMonitor, alerts and dashboard

echo "127.0.0.1 showtime.local" | sudo tee -a /etc/hosts   # once
minikube -p showtime tunnel                                # keep running in another terminal
open http://showtime.local
make mk-test                   # smoke test: web, register (Postgres), catalog (TMDB + Redis)

make mk-open                   # no ingress: http://localhost:8082
make mk-deploy                 # after code changes: rebuild + rolling restart
make mk-status | mk-down | mk-destroy
```

<sub>Overrides live in `helm/showtime/values-minikube.yaml` (local images with `pullPolicy: Never`, 1 replica, no HPA/PDB, host `showtime.local`). Kyverno isn't installed locally because it would reject unsigned dev images.</sub>

### 🔁 Live-reload development

Run only Postgres and Redis in Docker, then `npm run dev` in `backend/` (port 4000) and `frontend/` (port 5173, forwards `/api` to the backend).

```bash
make test      # unit tests for API and web
make lint      # lint and typecheck
make scan      # same Gitleaks + Trivy scans as CI
```

<details>
<summary><b>🔌 API overview</b></summary>

<br/>

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/auth/register`, `/api/auth/login` | Account + 15-min access token in the body + httpOnly refresh cookie (rate-limited) |
| POST | `/api/auth/refresh` | New access token from the refresh cookie; rotates the cookie |
| POST | `/api/auth/logout` | Revokes the refresh token and clears the cookie |
| GET/POST/DELETE | `/api/profiles[/:id]` | Manage profiles (max 5, kids flag) |
| GET | `/api/catalog/:type/trending` · `/category/:c` · `/genre/:id` · `/:id` · `/:id/similar` · `/search?q=` | TMDB proxy; send `X-Profile-Id` for kids filtering |
| GET | `/api/public/posters` | Posters for the login page wall (no login needed) |
| GET/POST/DELETE | `/api/profiles/:id/watchlist` | My List |
| GET/PUT/DELETE | `/api/profiles/:id/progress` | Continue watching |
| GET/PUT | `/api/profiles/:id/ratings` | Like (1), dislike (-1), clear (0) |
| GET | `/api/profiles/:id/recommendations` | "Picked for you" |
| GET | `/healthz`, `/readyz`, `/metrics` | Probes and Prometheus (not exposed through the ingress) |

</details>

---

<a id="aws"></a>

## ☁️ Deploy to AWS

|  | 5️⃣ EC2 (`infra-dev/`) | 6️⃣ EKS (`terraform/`) |
|---|---|---|
| **Style** | Classic three-tier VMs | Kubernetes + GitOps |
| **Compute** | Golden AMIs in Auto Scaling Groups | EKS with 2 Spot t3.medium nodes |
| **Deploys by** | Baking a new AMI → rolling refresh | Jenkins *or* GitHub Actions bumps a tag → ArgoCD syncs |
| **Registry** | – (app is baked into the AMI) | Docker Hub (Jenkins) or ECR (GitHub Actions) |
| **Admin access** | OpenVPN + bastion from `admin_cidrs` only, SSM Session Manager | `kubectl` from allowed CIDRs |
| **Rough cost** | ≈ $160 / month | ≈ $5–6 / day |
| **Tear down** | `cd infra-dev && ./infra.sh destroy` | delete the ArgoCD app, then `terraform destroy` |

<a id="p5"></a>

### 5️⃣ EC2 (`infra-dev/`)

**12 Terraform layers**, each with its own remote state, passing IDs to each other through **SSM Parameter Store**.

```mermaid
flowchart LR
  u((👤 user)) -- HTTPS --> cf[☁️ CloudFront] --> walb[⚖️ public web ALB] --> fe[🌐 frontend ASG<br/>nginx + React]
  fe --> aalb[⚖️ internal app ALB] --> be[⚙️ backend ASG<br/>Node API]
  be --> rds[(🐘 RDS PostgreSQL 17)]
  be --> ec[(⚡ ElastiCache Redis)]
  admin((🧑‍💻 admin)) -. OpenVPN + bastion .-> be
```

| Layers | What they build |
|---|---|
| `00`–`30` | 🌐 VPC, subnets, NAT gateways, security groups, bastion, OpenVPN |
| `40`, `45` | 🗄️ RDS PostgreSQL and ElastiCache Redis; connection strings saved in SSM |
| `50` | ⚖️ Internal app load balancer |
| `60`, `90` | 🔥 **Golden AMIs**: a temporary server, reached by **SSH key** (never a password), is configured by `ansible-pull`, has SSH password logins turned off, then is stopped and captured as an AMI. Auto Scaling Groups run it and scale on CPU |
| `70`, `80`, `100` | 🔒 ACM wildcard certificate, public HTTPS load balancer, CloudFront |

```bash
cd infra-dev
export TF_VAR_tmdb_api_key=<your TMDB key>
./infra.sh apply 00-vpc 10-sg 20-bastion 30-vpn     # then connect to the VPN
./infra.sh apply 40-rds 45-elasticache 50-app-alb 60-backend 70-acm 80-web-alb 90-frontend 100-cdn
# → https://showtime-dev.parthudevops.space   and   https://showtime-cdn.parthudevops.space
./infra.sh destroy                                   # remove everything
```

**Pre-flight checklist**

- [ ] This repo is pushed to GitHub (the bake servers pull from it)
- [ ] You're on the VPN for `60-backend` and `90-frontend`
- [ ] You have an SSH key **without a passphrase** for the bake login: `~/.ssh/id_ed25519` by default, or set `TF_VAR_bake_public_key_path` and `TF_VAR_bake_private_key_path`
- [ ] The state bucket and lock table exist
- [ ] Only your network can reach the bastion and VPN: `infra.sh` sets `TF_VAR_admin_cidrs` to your current public IP (`/32`). Set it yourself for a wider range, and re-apply `10-sg` if your IP changes

📖 Full runbook: [infra-dev/README.md](infra-dev/README.md)

<a id="p6"></a>

### 6️⃣ EKS + GitOps (`terraform/`)

```mermaid
flowchart LR
  t[🏗️ terraform apply<br/>VPC · EKS · add-ons] --> s[🔑 secrets + Kyverno policies] --> g[🔄 ArgoCD app] --> j[🔧 Jenkins on main] --> live([🚀 zero-downtime rollouts])
```

**Step 1 · Infrastructure** (~20 min: VPC, EKS, ingress-nginx, cert-manager, Prometheus/Grafana, ArgoCD, Kyverno)

```bash
cd terraform
cp terraform.tfvars.example terraform.tfvars    # set your IP in cluster_admin_cidrs
terraform init && terraform apply
$(terraform output -raw configure_kubectl)      # point kubectl at the cluster
```

> [!TIP]
> Set `enable_managed_data = true` for RDS + ElastiCache instead of in-cluster databases. Then set `postgresql.enabled=false` and `redis.enabled=false` in the Helm values, and use `terraform output database_url` / `redis_url` in the secret.

**Step 2 · Secrets and policies**

```bash
export TMDB_API_KEY=... JWT_SECRET=$(openssl rand -hex 32)
export DATABASE_URL=postgres://showtime:change-me@showtime-postgres:5432/showtime   # in-cluster DB
export REDIS_URL=redis://showtime-redis:6379
make k8s-secret
kubectl apply -f policies/kyverno/      # paste your cosign.pub into the signature policy first
```

> [!CAUTION]
> Change `postgresql.password` in `values.yaml` (and in `DATABASE_URL`) before any real use. For production, manage secrets with External Secrets + AWS Secrets Manager.

**Step 3 · GitOps.** Replace `YOUR_GITHUB_USER` and `YOUR_DOCKERHUB_USER` in `argocd/*.yaml`, `helm/showtime/values.yaml`, `Jenkinsfile` and the Kyverno policy, then:

```bash
kubectl apply -f argocd/project.yaml -f argocd/application.yaml
kubectl -n argocd get secret argocd-initial-admin-secret -o jsonpath='{.data.password}' | base64 -d
```

From then on, every green Jenkins build on `main` commits the new image tag and ArgoCD rolls it out with zero downtime.

<a id="https"></a>
**Step 3½ · 🔒 Open it over HTTPS.** HTTPS is on by default. cert-manager issues the certificate, and ingress-nginx redirects HTTP to HTTPS. The hostname is the placeholder `showtime.tv` until you own a domain, so point it at the load balancer on your own machine:

```bash
LB=$(kubectl -n ingress-nginx get svc ingress-nginx-controller -o jsonpath='{.status.loadBalancer.ingress[0].hostname}')
echo "$(dig +short "$LB" | head -1) showtime.tv" | sudo tee -a /etc/hosts   # remove this line when you're done
kubectl -n showtime get certificate                                         # READY=True in a few seconds
open https://showtime.tv                                                    # self-signed: click through the warning once
```

| `ingress.tls.issuer` | Certificate | Needs |
|---|---|---|
| `selfsigned` *(default)* | Works now; the browser warns | Nothing |
| `letsencrypt-staging` | Real ACME run against Let's Encrypt's test CA; the browser still warns | A domain you own whose DNS points at the load balancer, plus `ingress.tls.acmeEmail` |
| `letsencrypt` | Trusted, renewed automatically | Same as staging. Try staging first, because production has strict rate limits |
| `""` | Your own certificate in the `showtime-tls` Secret | Nothing from cert-manager |

> [!NOTE]
> **When you buy a domain:** set `ingress.host` in `argocd/application.yaml`, add a DNS record (a CNAME to `$LB`), set `ingress.tls.issuer: letsencrypt-staging` and `ingress.tls.acmeEmail`, then switch to `letsencrypt` once the staging certificate is READY. The Let's Encrypt check pod already passes the namespace's Kyverno policies and NetworkPolicies, so no other change is needed. Both CORS and the session cookie's `Secure` flag follow `ingress.tls.enabled` automatically.

<details>
<summary><b>Step 4 · 🔧 Jenkins setup</b></summary>

<br/>

Use an agent with Docker and git. Plugins: Pipeline, Git, NodeJS, SonarQube Scanner, OWASP Dependency-Check, Credentials Binding, Email Extension, Slack Notification, HTML Publisher, Workspace Cleanup, Timestamper.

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

Generate the signing key once, keep `cosign.key` in Jenkins only, and put `cosign.pub` in the Kyverno policy:

```bash
docker run --rm -it -v "$PWD":/k -w /k gcr.io/projectsigstore/cosign:v2.4.3 generate-key-pair
```

Create a **Multibranch Pipeline** on your repo: **pull requests** run tests and scans; **`main`** also pushes, signs, deploys and runs DAST.

</details>

<a id="gha-release"></a>

<details>
<summary><b>Step 4 (alternative) · 🤖 Release from GitHub Actions to ECR, no stored AWS keys</b></summary>

<br/>

`.github/workflows/release.yml` does Jenkins' `main` stages (build → Trivy → SBOM → push → cosign sign + attest → tag bump) on GitHub.
It logs in to AWS with **OIDC**: GitHub's token is swapped for a short-lived role that can only push to the two ECR repos, and only from `main`.
`terraform apply` in `terraform/` creates the ECR repos (immutable tags, scan on push), that role, and read access for Kyverno to check signatures in ECR.

```mermaid
flowchart LR
  gh[GitHub Actions on main] -- OIDC token --> sts[AWS STS] -- 1-hour role --> ecr[(ECR)]
  gh -- cosign sign + SBOM --> ecr
  gh -- "[skip ci] tag bump" --> git[helm/showtime/values.yaml] --> argo[ArgoCD]
  kyv[Kyverno<br/>Pod Identity] -- verify signature --> ecr
```

It stays **off** until you set the variable below. **Use it or Jenkins, not both:** both bump the same Helm values.

| GitHub → Settings → Secrets and variables → Actions | Value |
|---|---|
| Variable `AWS_RELEASE_ROLE_ARN` | `terraform output -raw github_release_role_arn` |
| Variable `AWS_REGION` (optional) | defaults to `us-east-1` |
| Secret `COSIGN_PRIVATE_KEY` | contents of `cosign.key` |
| Secret `COSIGN_PASSWORD` | its password |

> [!NOTE]
> Already have the GitHub OIDC provider in this AWS account? Set `create_github_oidc_provider = false`. If `main` is branch-protected, allow `github-actions[bot]` to push, or the tag bump step fails.

</details>

> [!NOTE]
> On EKS, delete the ArgoCD application **before** `terraform destroy`. That removes the app's load balancers before Terraform deletes the network.

---

<a id="security"></a>

## 🛡️ Security at a glance

| Layer | 🔒 What protects it |
|---|---|
| 🌐 **Browser** | No client-side secrets; same bundle everywhere; strict **Content-Security-Policy** |
| 🎞️ **TMDB proxy** | Only known media types, categories and numeric ids, login required, so it's **not an open proxy** and your quota is safe |
| 👤 **Authorisation** | Every profile route checks ownership; a foreign `X-Profile-Id` gets **403** |
| 🔑 **Login** | bcrypt (cost 12) · constant-time response for unknown emails · rate-limited login/signup · JWT pinned to HS256 · API won't start in prod without `JWT_SECRET` |
| 🍪 **Sessions** | 15-min access token in memory only · refresh token in an **httpOnly, SameSite=Strict** cookie scoped to `/api/auth` (`Secure` on HTTPS) · rotated on every use with **reuse detection** · stored as a SHA-256 hash · revoked on sign-out · redacted from logs |
| 🧭 **Client IPs** | `TRUST_PROXY` sets proxy hops (1 on Kubernetes, 2 on EC2), so rate limits apply per user, not per proxy |
| 🧾 **Input** | Every body validated with **zod**; image paths regex-checked (blocks path traversal) |
| 📜 **Logs** | `Authorization` header stripped |
| ☸️ **Kubernetes** | **HTTPS by default** (cert-manager, [switch to Let's Encrypt](#https) when you own a domain) · Restricted Pod Security · no service-account tokens · default-deny NetworkPolicies · `/metrics` only from monitoring · **Kyverno** blocks `:latest`, root and unsigned images |
| ☁️ **AWS EKS** | KMS-encrypted secrets · control-plane audit logs · IMDSv2 hop limit 1 · encrypted volumes · VPC flow logs · private subnets |
| 🖥️ **AWS EC2** | Private subnets · next-hop-only security groups · generated passwords in SSM · **no SSH passwords** (key-based bake, AMIs reject password and root logins, access via `aws ssm start-session`) · bastion and VPN reachable only from `admin_cidrs` (never `0.0.0.0/0`) · encrypted root volumes · verified TLS to RDS · IMDSv2 · hardened systemd unit |
| 🔁 **Repo & CI** | Gitleaks over full history (plus a custom rule for passwords in Terraform) · tflint · checkov · ansible-lint · actionlint · actions pinned to commit hashes · Dependabot · releases use AWS OIDC, no stored keys |

---

## 🔄 Before → after

ShowTime was inspired by the popular "Netflix clone DevSecOps" tutorial, then **rebuilt from scratch** with its own design.

<details>
<summary><b>See the full comparison (25 areas)</b></summary>

<br/>

| Area | 😐 Tutorial project | 🚀 ShowTime |
|---|---|---|
| **Architecture** | Frontend only; browser calls TMDB directly | React + Node.js API + PostgreSQL + Redis |
| **API key safety** | Key baked into the JS bundle; real key committed in `.env` | Key only on the server, behind an allow-list. No secrets in Git or images |
| **Users** | None | Sign up/in (bcrypt + short-lived JWT + rotating **httpOnly refresh cookie**), up to 5 **profiles** |
| **Kids mode** | None | **Kids profiles**, filtered on the server |
| **Personal features** | None | **My List**, **Continue watching**, **Like/Dislike**, **"Picked for you"** |
| **Playback** | Hard-coded demo video | Real trailer with saved progress and resume |
| **Performance** | Every page load hits TMDB | Redis cache (15-min TTL) + in-memory fallback |
| **Runtime** | Node 16 (end of life) | Node 22 LTS, Express 5, React 18, Vite 6, MUI 6 |
| **Containers** | Root, no healthcheck | Non-root, read-only, all capabilities dropped, healthchecks, graceful shutdown |
| **Web server** | Default nginx | Unprivileged nginx with strict **CSP** |
| **Tests** | None | API + frontend tests, coverage to Sonar |
| **Security gates** | Nothing fails the build | Sonar, Trivy, npm audit, Dependency-Check, Gitleaks, Hadolint **fail the build** |
| **Supply chain** | `:latest` | Immutable tags, **CycloneDX SBOM**, **Cosign** signing + attestation |
| **DAST** | – | **OWASP ZAP** against the live deployment |
| **Deployment** | `docker run` + `kubectl apply` | **GitOps** with ArgoCD, or EC2 Auto Scaling with golden AMIs |
| **Kubernetes** | 2 plain YAML files | **Helm chart** with probes, HPA, PDB, NetworkPolicies, Ingress |
| **Policy** | – | **Kyverno** blocks `:latest`, root and **unsigned images** |
| **Infrastructure** | Clicked in the console | **Terraform** for EKS and EC2 |
| **Monitoring** | Node exporter + imported dashboard | App metrics, custom Grafana dashboard, **alert rules** |
| **Notifications** | Email | Slack + email with scan reports |
| **Load testing** | – | **k6** with SLO thresholds |
| **Local running** | Long manual README | Compose, step-by-step script, Ansible, minikube, `Makefile` |
| **IaC quality** | – | **tflint**, **checkov**, **ansible-lint** and **actionlint** on every PR |
| **CI supply chain** | Actions on movable tags | Actions **pinned to commit hashes**, **Dependabot**, AWS access by **OIDC** |
| **Admin access** | SSH open to the world | SSH keys only, bastion/VPN limited to your IP, SSM Session Manager |

</details>

---

<a id="verified"></a>

## ✅ What has been verified

| Area | Status | Details |
|---|:-:|---|
| API tests | ✅ | 23/23 pass (incl. cookie flags, rotation, replay detection, two-tab race, logout, log redaction), ESLint clean |
| Refresh-token SQL | ✅ | Both migrations and every new query run against a real Postgres engine (PGlite): atomic rotation, family revoke, cascade delete |
| Frontend | ✅ | Typecheck, production build and 10 Vitest tests pass (helpers + session client: single refresh, retry, sign-out). No component tests |
| Docker Compose | ✅ | End-to-end smoke test: registration, profiles, My List, progress, readiness, metrics, CSP, non-root. TMDB screens not checked (no real key) |
| Helm | ✅ | Lints; all 22 rendered resources (incl. the cert-manager Issuer) pass strict `kubeconform` against Kubernetes 1.32; every `ingress.tls.issuer` mode renders, and a bad value or a missing ACME email fails with a clear message |
| HTTPS on EKS | 🟡 | cert-manager's Let's Encrypt check pod was read in its source (v1.19.6): it meets the Kyverno hardening rules and falls outside the default-deny policy. No certificate issued on a real cluster yet |
| Terraform | ✅ | `fmt`, `validate` and tflint pass for `terraform/` and all 12 `infra-dev/` layers; checkov passes with the skips in `.checkov.yaml` |
| Ansible | ✅ | ansible-lint `production` profile passes on both folders; AMI templates render; SSM settings loader tested with a fake AWS CLI; `ansible/run.yml` stops cleanly without Docker |
| Workflow files | ✅ | actionlint + shellcheck pass on `pr-checks.yml` and `release.yml` |
| Gitleaks Terraform rule | 🟡 | Pattern tested: catches the old password file, finds nothing in the current tree. Not yet run inside Gitleaks |
| Jenkinsfile, GitHub Actions workflows | ⏳ | Not run on a real runner yet (linted only) |
| k6 load test, Kyverno policies, ArgoCD manifests | ⏳ | Not run yet |
| `manual-run.sh`, `ansible/run.yml` end to end | ⏳ | Not run with Docker up yet |
| Real AWS account | ⏳ | Nothing applied yet, including the SSH-key bake and the SSH lock-down in baked AMIs |

<sub>✅ verified · 🟡 partly verified · ⏳ not run yet</sub>

---

## 💸 Cost & clean-up

| Environment | Rough cost | 🧹 Tear down |
|---|---|---|
| EC2 (`infra-dev/`) | ≈ $160/month, mostly 2 NAT gateways + 2 ALBs | `cd infra-dev && ./infra.sh destroy` |
| EKS (`terraform/`) | ≈ $5–6/day: control plane, 2 Spot t3.medium, NAT, NLB | `kubectl delete -f argocd/application.yaml && cd terraform && terraform destroy` |

---

## 🗺️ Next ideas

- [ ] 🔢 Profile PIN lock (stops kids switching to an adult profile)
- [x] 🍪 Refresh tokens in httpOnly cookies ([how it works](#sessions))
- [x] 🔒 HTTPS on EKS with cert-manager ([how to open it](#https))
- [ ] 🔐 External Secrets Operator
- [ ] 🐤 Argo Rollouts canaries gated on Prometheus error rate
- [ ] 🔭 OpenTelemetry tracing (Tempo) + Loki logs
- [ ] 🎭 Playwright end-to-end tests in CI
- [ ] 🌍 Multi-environment overlays (dev / stage / prod)
- [ ] 💾 Velero backups

<div align="center">

<br/>

**Built with ☕ and a lot of failing security gates.**

</div>
