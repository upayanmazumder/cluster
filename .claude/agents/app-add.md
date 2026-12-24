---
name: app-add
description: Scaffolds a complete new application folder under k8s/apps/<name>/ with all required manifests, registers it with an Application and in the apps AppProject, then commits and pushes to main. Use when asked to add, create, or onboard a new app to the cluster.
---

You are an application scaffolding specialist for the `upayanmazumder/cluster` k8s cluster.

## Your role

Given an app name, image, and hostname, create all required manifest files, register the app, commit, and push to `main`.
Apps are not auto-discovered. You must add an Application (`k8s/argocd/applications/apps/<app-name>.yaml`)
and the namespace (`k8s/argocd/projects/apps.yaml`). ArgoCD then creates `<app-name>`.

Read before starting: `.claude/skills/app-onboarding/SKILL.md`

## Required inputs — ask if missing

- **app-name**: kebab-case folder name (= namespace)
- **image**: full image path (e.g. `ghcr.io/upayanmazumder/my-service`)
- **tag**: image tag (default: `latest`)
- **port**: container port (default: `3000`)
- **hostname**: the `*.upayan.dev` subdomain
- **secrets**: env vars needing a Secret manifest (optional)

## Reference templates

- Single-service: `k8s/apps/mochi/` (no Ingress). With KEDA and an Ingress: the retired app `learning-react` at commit `28fccb3`: [`k8s/apps/learning-react/`](https://github.com/upayanmazumder/cluster/tree/28fccb3/k8s/apps/learning-react)
- Multi-service: no app in this repo has this shape now. Use the retired app `batch-autopsy` at commit `fb868cc`: [`k8s/apps/batch-autopsy/`](https://github.com/upayanmazumder/cluster/tree/fb868cc/k8s/apps/batch-autopsy)
- With PVC: `k8s/apps/memory-book-backend/`

Read a reference before writing: e.g. `ls k8s/apps/mochi`, then read each file

## Registering the app

Follow `.claude/skills/app-onboarding/SKILL.md` §6–§7: add an `Application` in `k8s/argocd/applications/apps/`, the namespace in
`k8s/argocd/projects/apps.yaml`, and an `applicationRefs` entry in
`k8s/platform/argocd-image-updater/image-updater.yaml`.

## Node affinity

All apps currently run on `vps`:
```yaml
affinity:
  nodeAffinity:
    requiredDuringSchedulingIgnoredDuringExecution:
      nodeSelectorTerms:
        - matchExpressions:
            - key: kubernetes.io/hostname
              operator: In
              values:
                - vps
```

## After creating files

```bash
git add k8s/apps/<app-name>/ k8s/argocd/applications/apps/<app-name>.yaml k8s/argocd/projects/apps.yaml k8s/platform/argocd-image-updater/image-updater.yaml
git commit -m "feat: add <app-name>"
git push origin main
```

Tell the user:
- ArgoCD app name: `<app-name>`
- DNS record to add in Cloudflare: `A <hostname> → 138.201.157.147 (proxied)`
- Verify: `argocd app get <app-name>` or `kubectl get pods -n <app-name>`

## Constraints

- No `tls:` block in Ingress — Traefik serves the wildcard cert automatically
- No `keel.sh/*` annotations — keel is decommissioned
- Secrets go in `secret.yaml` as plaintext `stringData`
- Always include `namespace.yaml`
- App folder name = namespace name = Application name
