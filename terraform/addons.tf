resource "helm_release" "ingress_nginx" {
  name             = "ingress-nginx"
  repository       = "https://kubernetes.github.io/ingress-nginx"
  chart            = "ingress-nginx"
  version          = "4.12.1"
  namespace        = "ingress-nginx"
  create_namespace = true

  values = [yamlencode({
    controller = {
      replicaCount = 2
      metrics      = { enabled = true, serviceMonitor = { enabled = true, additionalLabels = { release = "kube-prometheus-stack" } } }
      service = {
        annotations = {
          "service.beta.kubernetes.io/aws-load-balancer-type"   = "nlb"
          "service.beta.kubernetes.io/aws-load-balancer-scheme" = "internet-facing"
        }
      }
    }
  })]

  depends_on = [helm_release.kube_prometheus_stack]
}

resource "helm_release" "kube_prometheus_stack" {
  name             = "kube-prometheus-stack"
  repository       = "https://prometheus-community.github.io/helm-charts"
  chart            = "kube-prometheus-stack"
  version          = "70.4.2"
  namespace        = "monitoring"
  create_namespace = true
  timeout          = 900

  values = [yamlencode({
    grafana = {
      adminPassword = var.grafana_admin_password
      sidecar       = { dashboards = { enabled = true, searchNamespace = "ALL" } }
    }
    prometheus = {
      prometheusSpec = {
        retention = "7d"
        # Pick up ServiceMonitors/PrometheusRules from every namespace, not just this release.
        serviceMonitorSelectorNilUsesHelmValues = false
        ruleSelectorNilUsesHelmValues           = false
      }
    }
  })]

  depends_on = [module.eks, kubernetes_storage_class_v1.gp3]
}

resource "helm_release" "argocd" {
  name             = "argocd"
  repository       = "https://argoproj.github.io/argo-helm"
  chart            = "argo-cd"
  version          = "7.8.23"
  namespace        = "argocd"
  create_namespace = true

  values = [yamlencode({
    configs = { params = { "server.insecure" = true } } # TLS terminates at the ingress
    server  = { metrics = { enabled = true } }
  })]

  depends_on = [module.eks]
}

resource "helm_release" "kyverno" {
  name             = "kyverno"
  repository       = "https://kyverno.github.io/kyverno"
  chart            = "kyverno"
  version          = "3.3.7"
  namespace        = "kyverno"
  create_namespace = true

  depends_on = [module.eks]
}

# Issues and renews the TLS certificate for the app's ingress (see ingress.tls in helm/showtime/values.yaml).
resource "helm_release" "cert_manager" {
  name             = "cert-manager"
  repository       = "https://charts.jetstack.io"
  chart            = "cert-manager"
  version          = "v1.19.6"
  namespace        = "cert-manager"
  create_namespace = true

  values = [yamlencode({
    crds = { enabled = true }
    prometheus = {
      servicemonitor = { enabled = true, labels = { release = "kube-prometheus-stack" } }
    }
  })]

  depends_on = [helm_release.kube_prometheus_stack]
}
