---
name: app-onboarding
description: Step-by-step guide for adding a new application to the cluster, with all required files and copy-paste templates
---

# Adding a new application

This skill covers owner apps in this repo. Tenant apps follow [`docs/onboarding/README.md`](../../../docs/onboarding/README.md) and [`docs/runbooks/onboard-tenant.md`](../../../docs/runbooks/onboard-tenant.md). Every app needs an `applicationRefs` entry in `k8s/platform/argocd-image-updater/image-updater.yaml`. Noodle never updates an app that is not listed there.

Apps are **not** auto-discovered. A new folder does nothing until you add an Application for it (step 6) and its namespace to the
`apps` AppProject (step 7).

## 1. Create folder

Folder: `k8s/apps/<app-name>/` (flat — there are no region subfolders).

ArgoCD app name will be `<app-name>` , namespace = `<app-name>`.

## 2. Required files

```
k8s/apps/<app>/
  deployments.yaml
  services.yaml
  ingress.yaml
  kustomization.yaml
  secret-generator.yaml      ← only if the app needs secrets
  secrets.sops.yaml          ← encrypted secret values
  persistentvolumeclaim.yaml ← only if the app needs storage
```

## 3. File templates

### `namespace.yaml`
```yaml
apiVersion: v1
kind: Namespace
metadata:
  name: <app-name>
```

### `deployments.yaml`
```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: <app-name>
  namespace: <app-name>
spec:
  replicas: 1
  selector:
    matchLabels:
      app: <app-name>
  template:
    metadata:
      labels:
        app: <app-name>
    spec:
      affinity:
        nodeAffinity:
          requiredDuringSchedulingIgnoredDuringExecution:
            nodeSelectorTerms:
              - matchExpressions:
                  - key: kubernetes.io/hostname
                    operator: In
                    values:
                      - vps
      containers:
        - name: <app-name>
          image: ghcr.io/<owner>/<image>:latest
          ports:
            - containerPort: 3000
          resources:
            requests:
              memory: "128Mi"
              cpu: "100m"
            limits:
              memory: "256Mi"
              cpu: "200m"
```

### `services.yaml`
```yaml
apiVersion: v1
kind: Service
metadata:
  name: <app-name>
  namespace: <app-name>
spec:
  selector:
    app: <app-name>
  ports:
    - port: 3000
      targetPort: 3000
```

### `ingress.yaml`
```yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: <app-name>
  namespace: <app-name>
  annotations:
    traefik.ingress.kubernetes.io/router.entrypoints: websecure
spec:
  rules:
    - host: <hostname>.upayan.dev
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: <app-name>
                port:
                  number: 3000
  # No tls: block — Traefik serves *.upayan.dev as the default cert automatically
```

### `kustomization.yaml`
```yaml
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization
namespace: <app-name>
resources:
  - namespace.yaml
  - deployments.yaml
  - services.yaml
  - ingress.yaml
  # - secret.yaml
images:
  - name: ghcr.io/<owner>/<image>
    newTag: latest
```

## 4. Reference templates (copy from these)

- Single-service without an Ingress: `k8s/apps/mochi/`
- With KEDA scale-to-zero: the KEDA HTTP add-on is not installed now, so ask Upayan first. No app in this repo has this shape now. Use the retired app `learning-react` at commit `28fccb3`: [`k8s/apps/learning-react/`](https://github.com/upayanmazumder/cluster/tree/28fccb3/k8s/apps/learning-react). The shared KEDA route Ingress is at the same commit: [`keda-add-ons-http-routes/`](https://github.com/upayanmazumder/cluster/tree/28fccb3/k8s/platform/keda-add-ons-http-routes)
- Multi-service (fe+be): no app in this repo has this shape now. Use the retired app `batch-autopsy` at commit `fb868cc`: [`k8s/apps/batch-autopsy/`](https://github.com/upayanmazumder/cluster/tree/fb868cc/k8s/apps/batch-autopsy)
- With PVC: `k8s/apps/memory-book-backend/`

## 5. DNS

Add in Cloudflare:
```
Type: A  Name: <hostname>  Content: 138.201.157.147  Proxy: ON
```

TLS is automatic — Traefik presents the `*.upayan.dev` wildcard cert for all routes.

## 6. Add an Application

Copy `k8s/argocd/applications/apps/memory-book-backend.yaml` to
`k8s/argocd/applications/apps/<app-name>.yaml`. Then change these fields:

- `metadata.name`, `spec.source.path` and `spec.destination.namespace`: use `<app-name>`.
- `image-list`: `<alias>=ghcr.io/<owner>/<image>:latest`.
- `<alias>.update-strategy: digest` and `<alias>.kustomize.image-name`. The image name must equal
  `images[].name` in `kustomization.yaml`.
- With KEDA, add an `ignoreDifferences` entry on `/spec/replicas` for the Deployment.

For two or more images, copy `adhigrahan-radar.yaml` from the same directory.

Add the app to `spec.applicationRefs` in `k8s/platform/argocd-image-updater/image-updater.yaml`.

## 7. Add the namespace to the AppProject (required since S11)

The `apps` AppProject no longer allows `namespace: "*"`. It lists
its destinations explicitly. Add this app's namespace or the app will sync-fail with
`namespace <name> is not permitted in project apps`:

```
k8s/argocd/projects/apps.yaml
  destinations:
    - server: https://kubernetes.default.svc
      namespace: <app-name>
```

(`<app-name>` is the folder name, which is also the namespace the Application
targets.) This is deliberate: it is the review gate for where a workload may land.
No change is needed for `platform`/`default` unless you are adding platform
infrastructure.

## 8. Commit and push

```bash
git add k8s/apps/<app-name>/ k8s/argocd/applications/apps/<app-name>.yaml k8s/argocd/projects/apps.yaml k8s/platform/argocd-image-updater/image-updater.yaml
git commit -m "feat: add <app-name>"
git push origin main
```

Force immediate discovery (optional — ArgoCD also polls every ~3 min):
```bash
kubectl -n argocd annotate app root argocd.argoproj.io/refresh=hard --overwrite
```

## 9. Verify

```bash
argocd app get <app-name>              # Synced / Healthy
kubectl get pods -n <app-name>         # Running
curl https://<hostname>.upayan.dev
```

## Secrets (if needed)

Never commit plaintext Secret manifests. Encrypt secrets with SOPS and age.

### `secret-generator.yaml`
```yaml
apiVersion: viaduct.ai/v1
kind: ksops
metadata:
  name: <app-name>-secrets-generator
  annotations:
    config.kubernetes.io/function: |
      exec:
        path: ksops
files:
  - ./secrets.sops.yaml
```

Add `secret-generator.yaml` under `generators:` in `kustomization.yaml`.
Create and encrypt `secrets.sops.yaml` using `sops`:
```bash
sops k8s/apps/<app-name>/secrets.sops.yaml
```
