.PHONY: help up down logs monitoring test lint scan helm-lint k8s-secret loadtest tf-plan mk-up mk-deploy mk-status mk-open mk-test mk-down mk-destroy

help: ## List targets
	@grep -E '^[a-z-]+:.*##' $(MAKEFILE_LIST) | awk -F':.*## ' '{printf "  %-12s %s\n", $$1, $$2}'

up: ## Run the full stack locally on http://localhost:8080
	docker compose up -d --build

monitoring: ## Also start Prometheus (:9090) and Grafana (:3000)
	docker compose --profile monitoring up -d --build

down: ## Stop everything and delete local data
	docker compose --profile monitoring down -v

logs: ## Follow API logs
	docker compose logs -f backend

test: ## Unit tests for API and web
	cd backend && npm ci && npm test
	cd frontend && npm ci && npm test

lint: ## Lint and typecheck
	cd backend && npm run lint
	cd frontend && npm run lint

scan: ## Run the same security scanners as CI, locally
	docker run --rm -v "$$PWD":/repo zricethezav/gitleaks:v8.24.2 detect --source /repo --config /repo/.gitleaks.toml --redact
	docker run --rm -v "$$PWD":/src aquasec/trivy:0.61.0 fs --scanners vuln,secret,misconfig --severity CRITICAL,HIGH --ignore-unfixed /src

helm-lint: ## Lint and render the Helm chart
	docker run --rm -v "$$PWD/helm/showtime":/chart alpine/helm:3.17.2 lint /chart --set secrets.create=true

k8s-secret: ## Create the app secret in the cluster (reads TMDB_API_KEY, JWT_SECRET, DATABASE_URL from env)
	kubectl create namespace showtime --dry-run=client -o yaml | kubectl apply -f -
	kubectl -n showtime create secret generic showtime-secrets \
	  --from-literal=TMDB_API_KEY="$$TMDB_API_KEY" \
	  --from-literal=JWT_SECRET="$$JWT_SECRET" \
	  --from-literal=DATABASE_URL="$$DATABASE_URL" \
	  --from-literal=REDIS_URL="$$REDIS_URL" \
	  --dry-run=client -o yaml | kubectl apply -f -

loadtest: ## k6 load test against the local stack
	docker run --rm -i --network host -e BASE_URL=http://localhost:8080 grafana/k6:0.57.0 run - < loadtest/k6-smoke.js

mk-up: ## Start minikube, build images and deploy the Helm chart (MONITORING=1 adds Prometheus/Grafana)
	./scripts/minikube.sh up

mk-deploy: ## Rebuild images and redeploy to the running minikube cluster
	./scripts/minikube.sh deploy

mk-status: ## Show ShowTime pods, services, ingress and network policies on minikube
	./scripts/minikube.sh status

mk-open: ## Port-forward the web UI to http://localhost:8082
	./scripts/minikube.sh open

mk-test: ## Smoke-test the minikube deployment through the ingress
	./scripts/minikube.sh test

mk-down: ## Uninstall ShowTime from minikube (cluster keeps running)
	./scripts/minikube.sh down

mk-destroy: ## Delete the minikube cluster
	./scripts/minikube.sh destroy

tf-plan: ## Terraform plan for the AWS infrastructure
	cd terraform && terraform init && terraform plan
