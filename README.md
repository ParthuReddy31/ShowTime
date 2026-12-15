# ShowTime: a DevSecOps OTT streaming platform

ShowTime is a streaming platform (browse, search, profiles, My List, continue watching, trailers) built as a full-stack app. It is shipped through a DevSecOps pipeline with security gates that actually block releases, and deployed to AWS EKS with GitOps.

It was inspired by the popular "Netflix clone DevSecOps" tutorial project but rebuilt from scratch. The app has its own design and adds a real backend, users, kids profiles, recommendations, infrastructure as code, supply-chain security and production-grade Kubernetes.

> Movie data comes from [TMDB](https://www.themoviedb.org/). This product uses the TMDB API but is not endorsed or certified by TMDB.

---

## 1. What's new compared with the reference project

| Area | Reference project | ShowTime |
|---|---|---|
| **Architecture** | Frontend only; the browser calls TMDB directly | React frontend + Node.js API + PostgreSQL + Redis |
| **API key safety** | TMDB key baked into the JS bundle (anyone can read it); a real key committed in `.env` | Key lives only on the server; the backend proxies TMDB through an allow-list of endpoints. No secrets in Git or images |
| **Users** | None | Sign up and sign in (bcrypt + JWT), up to 5 **profiles per account** |
| **Kids mode** | None | **Kids profiles** filter every row, search and recommendation to family-safe titles (enforced server-side) |
| **Personal features** | None | **My List**, **Continue watching** with resume position, **Like/Dislike**, **"Picked for you"** recommendations built from your likes and history |
| **Playback** | Hard-coded demo video for every title | Plays the title's real trailer, saves progress every 10 seconds, resumes where you left off |
| **UX extras** | – | Top 10 row, shareable title links (`?title=movie-123`), debounced shareable search, lazy-loaded rows, skeleton loaders, mobile menu |
| **Performance** | Every page load hits TMDB | Redis cache (15-minute TTL) with an in-memory fallback; cache hit ratio exported as a metric |
| **Runtime** | Node 16 (end of life) | Node 22 LTS, Express 5, React 18, Vite 6, MUI 6 |
| **Containers** | Runs as root, no healthcheck | Non-root, read-only filesystem, all capabilities dropped, `tini` for signals, healthchecks, graceful shutdown |
| **Web server** | Default nginx | Unprivileged nginx with a strict **Content-Security-Policy**, security headers and immutable asset caching |
| **Tests** | None | API tests (auth, ownership, kids filter, path-traversal and SSRF guards, cache, recommendations) + frontend unit tests, with coverage sent to Sonar |
| **Security gates** | Sonar `abortPipeline: false`; Trivy output only written to a text file; nothing fails the build | Quality gate **aborts**; Trivy, npm audit, Dependency-Check, Gitleaks and Hadolint all **fail the build** on HIGH/CRITICAL findings |
| **Secret scanning** | – | Gitleaks on every build |
| **IaC scanning** | – | Trivy `config` scans Terraform, Helm and Dockerfiles |
| **Supply chain** | `:latest` tag | Immutable `BUILD-SHA` tags, **CycloneDX SBOM** (Syft), **Cosign image signing** + SBOM attestation |
| **DAST** | – | **OWASP ZAP** baseline scan against the live deployment |
| **Deployment** | `docker run` on the Jenkins server + `kubectl apply` | **GitOps**: CI commits the new tag and **ArgoCD** syncs it (self-heal, prune, retries) |
| **Kubernetes manifests** | 2 plain YAML files, no probes or limits | **Helm chart**: startup/liveness/readiness probes, resources, HPA, PDB, zone spreading, zero-downtime rolling updates, NetworkPolicies (default deny), Ingress |
| **Policy enforcement** | – | **Kyverno**: blocks `:latest`, root or writable containers and **unsigned images** at admission |
| **Infrastructure** | EC2 and EKS created by clicking in the console | **Terraform**: VPC (3 AZs, flow logs), EKS 1.32 (KMS-encrypted secrets, audit logs, IMDSv2, Spot nodes), add-ons, optional RDS + ElastiCache |
| **Monitoring** | Node exporter + an imported dashboard | App-level Prometheus metrics (latency, error rate, cache hits, product events), a custom Grafana dashboard, **alert rules** (5xx rate, p95 latency, cache, credential stuffing), ServiceMonitor |
| **Notifications** | Email | Slack (success/unstable/failure) + email with scan reports attached |
| **Load testing** | – | **k6** script with SLO thresholds |
| **Developer experience** | Long manual README | `docker compose up` locally, a `Makefile`, and a GitHub Actions PR workflow |

---

## 2. Architecture

```mermaid
flowchart LR
  user((Viewer)) --> ing[Ingress NGINX<br/>NLB]
  ing -- "/" --> web[web<br/>nginx + React SPA]
  ing -- "/api" --> api[api<br/>Node.js / Express]
  web -. "/api (compose only)" .-> api
  api --> pg[(PostgreSQL<br/>accounts, profiles,<br/>list, progress, ratings)]
  api --> redis[(Redis<br/>TMDB cache)]
  api --> tmdb[[TMDB API]]
  prom[Prometheus] -- scrape /metrics --> api
  prom --> graf[Grafana]
```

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

---

## 3. What's in the repository

```
Netflix_OOT/
├── backend/                  Node.js 22 API
│   ├── src/
│   │   ├── server.js         boot: migrations, graceful shutdown
│   │   ├── app.js            Express app: helmet, CORS, rate limits, probes, /metrics
│   │   ├── config.js         env config (refuses to start in prod without secrets)
│   │   ├── db.js, repo.js    Postgres pool, advisory-locked migrations, all SQL
│   │   ├── cache.js          Redis cache with in-memory fallback
│   │   ├── metrics.js        Prometheus metrics
│   │   ├── services/tmdb.js  allow-listed TMDB client + kids filtering
│   │   ├── routes/           auth, catalog, profiles (list, progress, ratings, recs)
│   │   └── migrations/       SQL schema
│   ├── test/                 API tests (node:test + supertest, no DB needed)
│   └── Dockerfile            multi-stage, non-root, tini
├── frontend/                 React 18 + TypeScript + Vite + MUI + React Query
│   ├── src/pages/            Login, Profiles, Browse, MyList, Search, Watch
│   ├── src/components/       Hero, rows, title cards, detail dialog, header
│   ├── nginx/                nginx config with CSP and an /api proxy
│   └── Dockerfile            builds with Node, serves with unprivileged nginx
├── helm/showtime/         Helm chart (+ alert rules & Grafana dashboard in files/)
├── argocd/                   AppProject + Application (GitOps)
├── policies/kyverno/         admission policies
├── terraform/                VPC, EKS, add-ons, optional RDS/ElastiCache
├── monitoring/               Prometheus + Grafana provisioning for local runs
├── loadtest/k6-smoke.js      load test with SLO thresholds
├── Jenkinsfile               the full DevSecOps pipeline
├── .github/workflows/        PR checks on GitHub Actions
├── docker-compose.yml        the whole stack locally
├── sonar-project.properties, .gitleaks.toml, .trivyignore, .hadolint.yaml
└── Makefile                  shortcuts (make help)
```

---

## 4. Run it locally (5 minutes)

Prerequisites: Docker, plus a free TMDB API key (themoviedb.org → Settings → API → "API Key (v3)").

```bash
cp .env.example .env              # put your TMDB_API_KEY and a JWT_SECRET (openssl rand -hex 32) in it
make up                           # docker compose up -d --build
open http://localhost:8080        # sign up, create a Kids profile, browse
make monitoring                   # Prometheus :9090, Grafana :3000 (admin / GRAFANA_ADMIN_PASSWORD)
make loadtest                     # k6 against the local stack
make down                         # stop and wipe data
```

For live-reload development, run Postgres and Redis with compose, then `npm run dev` in `backend/` (port 4000) and `frontend/` (port 5173, which proxies `/api` to the backend).

### API overview

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/auth/register`, `/api/auth/login` | Account + JWT (rate-limited) |
| GET/POST/DELETE | `/api/profiles[/:id]` | Manage profiles (max 5, kids flag) |
| GET | `/api/catalog/:type/trending` · `/category/:c` · `/genre/:id` · `/:id` · `/:id/similar` · `/search?q=` | TMDB proxy; send `X-Profile-Id` for kids filtering |
| GET/POST/DELETE | `/api/profiles/:id/watchlist` | My List |
| GET/PUT/DELETE | `/api/profiles/:id/progress` | Continue watching |
| GET/PUT | `/api/profiles/:id/ratings` | Like (1), dislike (-1), clear (0) |
| GET | `/api/profiles/:id/recommendations` | "Picked for you" |
| GET | `/healthz`, `/readyz`, `/metrics` | Probes and Prometheus (not exposed through the ingress) |

---

### Run it on Kubernetes locally (minikube)

Tests the real Helm chart (probes, Ingress, NetworkPolicies enforced by Calico, non-root pods) before going to EKS.
Prerequisites: Docker Desktop running, `brew install minikube kubectl helm`, and a filled-in `.env`.

```bash
make mk-up                          # minikube (profile "showtime") + ingress + metrics-server, builds images, helm install
MONITORING=1 make mk-up             # same, plus kube-prometheus-stack with the ServiceMonitor, alerts and dashboard

# Access via the ingress:
echo "127.0.0.1 showtime.local" | sudo tee -a /etc/hosts   # once
minikube -p showtime tunnel                                # keep running in another terminal
open http://showtime.local
make mk-test                        # smoke test: web, register (Postgres), catalog (TMDB + Redis)

# Or without the ingress:
make mk-open                        # http://localhost:8082

make mk-deploy                      # after code changes: rebuild images + rolling restart
make mk-status | mk-down | mk-destroy
```

Local overrides live in `helm/showtime/values-minikube.yaml` (local images with `pullPolicy: Never`, 1 replica, no HPA/PDB, host `showtime.local`). Kyverno is not installed locally because it would reject the unsigned dev images.

---

## 5. Deploy to AWS

### 5.1 Infrastructure (Terraform)

```bash
cd terraform
cp terraform.tfvars.example terraform.tfvars    # set your IP in cluster_admin_cidrs
terraform init && terraform apply               # ~20 min: VPC, EKS, ingress-nginx, Prometheus/Grafana, ArgoCD, Kyverno
$(terraform output -raw configure_kubectl)      # point kubectl at the cluster
```

Set `enable_managed_data = true` to get RDS PostgreSQL + ElastiCache instead of in-cluster databases. Then set `postgresql.enabled=false` and `redis.enabled=false` in the Helm values, and use `terraform output database_url` and `redis_url` in the secret.

### 5.2 Secrets and policies

```bash
export TMDB_API_KEY=... JWT_SECRET=$(openssl rand -hex 32)
export DATABASE_URL=postgres://showtime:change-me@showtime-postgres:5432/showtime   # in-cluster DB
export REDIS_URL=redis://showtime-redis:6379
make k8s-secret
kubectl apply -f policies/kyverno/      # paste your cosign.pub into the signature policy first
```

> Change `postgresql.password` in `values.yaml` (and in `DATABASE_URL`) before any real use. For production, manage secrets with External Secrets + AWS Secrets Manager.

### 5.3 GitOps

Replace `YOUR_GITHUB_USER` / `YOUR_DOCKERHUB_USER` / the hostname in `argocd/*.yaml`, `helm/showtime/values.yaml`, `Jenkinsfile` and the Kyverno policy, then:

```bash
kubectl apply -f argocd/project.yaml -f argocd/application.yaml
kubectl -n argocd get secret argocd-initial-admin-secret -o jsonpath='{.data.password}' | base64 -d
```

From now on, every green Jenkins build on `main` commits the new image tag, and ArgoCD rolls it out with zero downtime.

### 5.4 Jenkins setup

Use a Jenkins agent with Docker and git. Install these plugins: **Pipeline, Git, NodeJS, SonarQube Scanner, OWASP Dependency-Check, Credentials Binding, Email Extension, Slack Notification, HTML Publisher, Workspace Cleanup, Timestamper**.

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

Generate the signing key once with `docker run --rm -it -v "$PWD":/k -w /k gcr.io/projectsigstore/cosign:v2.4.3 generate-key-pair`. Keep `cosign.key` in Jenkins only; `cosign.pub` goes into the Kyverno policy.

Create a **Multibranch Pipeline** pointing at your repo. Pull requests run tests and scans; `main` also pushes, signs, deploys and runs DAST.

---

## 6. The pipeline, stage by stage

| # | Stage | Tool | Fails the build when |
|---|---|---|---|
| 1 | Checkout | git | skips itself for CI's own `[skip ci]` commits (prevents loops) |
| 2 | Secret scan | Gitleaks | any credential is found in the repo history |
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

At admission, **Kyverno** re-checks that the image is signed, pinned and running hardened, so even a manual `kubectl apply` can't bypass the pipeline.

---

## 7. Security design notes

- **No client-side secrets.** The SPA bundle is identical for every environment, and the TMDB key never leaves the API pods.
- **Not an open proxy.** The catalog accepts only known media types, categories and numeric ids, and requires login (protecting your TMDB quota).
- **Authorisation.** Every profile route checks the profile belongs to the caller's account. A foreign `X-Profile-Id` returns 403.
- **Auth hardening.** bcrypt (cost 12), constant-time login for unknown emails, rate-limited auth routes, JWTs pinned to HS256, and production boot refuses without `JWT_SECRET`.
- **Input validation.** Every request body is validated with zod; image paths are regex-checked, which blocks path traversal.
- **Logs.** The `Authorization` header is redacted from logs.
- **Kubernetes.** Restricted Pod Security settings, no service-account tokens mounted, default-deny NetworkPolicies, and `/metrics` reachable only from the monitoring namespace.
- **AWS.** KMS envelope encryption for secrets, control-plane audit logs, IMDSv2 with hop limit 1, encrypted gp3 volumes, VPC flow logs, and private subnets for nodes and databases.

## 8. Verified

Everything below was checked while building this project:

- **API tests:** 13/13 pass (~85% line coverage). ESLint is clean.
- **Frontend:** the TypeScript typecheck and production build pass, and the Vitest unit tests (shared helpers only, no component tests) pass.
- **Docker:** docker-compose was smoke-tested end to end: registration, profiles, My List, progress, readiness, metrics, CSP headers, and non-root containers. The TMDB-backed screens weren't checked because no real API key was available.
- **Helm:** the chart lints, and all 22 rendered resources pass strict `kubeconform` validation against Kubernetes 1.32, including the CRDs.
- **Terraform:** `terraform validate` passes.

These were **not** run: the Jenkinsfile and GitHub Actions workflow, the k6 load test, the Kyverno policies, the ArgoCD manifests, and anything against a real AWS account or cluster.

## 9. Cost and clean-up

EKS costs about $0.10/h for the control plane, plus nodes (Spot t3.medium ×2) and a NAT gateway and NLB. That's roughly **$5–6/day**. Tear down when you're done:

```bash
kubectl delete -f argocd/application.yaml     # removes the app's load-balanced resources first
cd terraform && terraform destroy
```

## 10. Ideas for the next iteration

- Profile PIN lock (stops kids switching to an adult profile)
- Refresh tokens in httpOnly cookies
- External Secrets Operator for secrets
- Argo Rollouts canary releases gated on the Prometheus error rate
- OpenTelemetry tracing (Tempo) and Loki for logs
- Playwright end-to-end tests in CI
- Multi-environment overlays (dev/stage/prod)
- Velero backups
