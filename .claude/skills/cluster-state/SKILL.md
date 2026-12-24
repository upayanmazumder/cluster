---
name: cluster-state
description: Live cluster topology, full application inventory, ArgoCD project map, and known broken items
---

# Cluster state

## Infrastructure

| Item | Value |
|---|---|
| Cluster | k3s, one server and one agent |
| Node | `vps` (server, all workloads), `serenade` (agent laptop, taint `upayan.dev/node-class=laptop:NoSchedule`, node-exporter only) |
| Provider | Hetzner DE |
| External IP | `138.201.157.147` |
| Ingress | k3s built-in Traefik HelmChart (`kube-system/traefik`) — this repo does NOT deploy a separate Traefik; `traefik-config` app only patches it (postgres passthrough ports) via `HelmChartConfig` |
| Storage | `local-path` (default) + Hetzner CSI (`hcloud-volumes`) |
| GitOps | ArgoCD app-of-apps, source: `main` branch of `upayanmazumder/cluster` |

## ArgoCD bootstrap

```bash
kubectl apply -f k8s/bootstrap/root-app.yaml
# root app watches k8s/argocd/ recursively from main
# everything else self-manages from there
```

## Projects

| Project | Manages |
|---|---|
| `platform` | argocd, argocd-image-updater, hetzner-csi, keda, keda-add-ons-http, monitoring, priority-classes, storage, traefik-config |
| `apps` | `memory-book-backend` and `mochi`. Each app has an Application in `k8s/argocd/applications/apps/` |

Since S11 (2026-09-28) every project above lists its **destination namespaces** and its
**cluster-scoped kinds** explicitly instead of `*` — adding an app therefore means adding its
namespace to `k8s/argocd/projects/apps.yaml` (see `.claude/skills/app-onboarding/SKILL.md` §7).
A mismatch fails loudly (`namespace <x> is not permitted in project <y>`), it does not mis-sync.

The `root` app has its own project, `bootstrap` (`k8s/argocd/projects/bootstrap.yaml`): this
repository, the `argocd` namespace, `Namespace` at cluster scope, and the three `argoproj.io` kinds
that live under `k8s/argocd/`. It replaces `default`, which permits `'*'` everywhere and is shared —
so any Application placed in it could target any repository and any cluster-scoped kind, which made
the enumerated whitelists above bypassable.

**Still open, and it is a two-step for a reason:** `k8s/bootstrap/root-app.yaml` is the one manifest
ArgoCD does not reconcile, so the live `root` stays in `default` until it is re-applied by hand.
Check which project it is actually in before assuming:

```bash
kubectl -n argocd get app root -o jsonpath='{.spec.project}'
```

Once that reads `bootstrap`, declaring `AppProject/default` with empty allowlists is the change that
closes the gap. Doing it earlier freezes root.

## Application inventory

### Workloads (`k8s/apps/`, project `apps`)

Apps are not auto-discovered. Each row has an Application in `k8s/argocd/applications/apps/<app>.yaml`.

| ArgoCD app | Defined by | Namespace | Host(s) | Image |
|---|---|---|---|---|
| `meghmitra` | Explicit | `meghmitra` | `meghmitra.upayan.dev`, `api-meghmitra.upayan.dev` | `ghcr.io/xarhaanshx/meghmitra/{api,web}:edge` |
| `mochi` | Explicit | `mochi` | *(none)* | `…/mochi:latest` |

### Platform

| ArgoCD app | Namespace | Notes |
|---|---|---|
| `argocd` | `argocd` | self-managed |
| `argocd-image-updater` | `argocd` | auto-updates image tags via git write-back |
| `hetzner-csi` | `kube-system` | ⚠️ OutOfSync/Healthy (known) |
| `keda` | `keda` | No ScaledObjects remain for vcap |
| `monitoring` | `monitoring` | Prometheus + Grafana + Loki + Promtail |
| `traefik-config` | `traefik` | patches k3s's built-in `kube-system/traefik` via `HelmChartConfig`. No Postgres TCP entrypoint exists. The v2 entrypoints were removed on 2026-10-23. The `vcap-pg-v1` entrypoint (TCP 15434) was removed on 2026-10-27. |
| `policy-controller` / `policy-controller-policies` | `policy-controller` / cluster-scoped policy | Chart 0.10.8, controller v0.15.1 digest pin; gitorgasm publication attestation enforce/Fail verified live (attested admitted, unsigned denied). Experimental discovery disabled. Tenant PR #76 canonical Postgres pin resolved mutation drift; gitorgasm and both controller apps Synced/Healthy. Default namespace remains outside scope. See `docs/adr/0010-gitorgasm-image-signatures.md`. |

### VCAP (retired)

vcap v1 was retired on 2026-10-27. No ArgoCD application or AppProject exists for it. The namespace `vcap-v1` is still declared in `k8s/platform/storage/namespaces-tenants.yaml`. It holds retained data only:

- Secrets `auth-env`, `backend-env`, `pull-secret`, and `vcap-v1-postgres-edge-tls`.
- Three ConfigMaps for the backend, auth, and web configuration.
- PVC `vcap-backend-v1-data` (local-path PV, reclaim policy Retain).
- PVC `vcap-backend-v1-postgres-data` (static PV `vcap-v1-postgres-data-vps`, host path `/srv/data/vcap-v1-postgres`).
- A final logical dump in `/srv/data/vcap-v1-final-dump/` on the host.

Recovery rule: never start Postgres on a retained data directory. Start a temporary Postgres 16 pod on a copy of the data. Alternatively, restore the dump with `zcat <dump>.sql.gz | psql`. These data are class C backup targets.

## Known broken items (pre-existing, documented)

| App | Symptom | Root cause |
|---|---|---|
| ~~unmanaged `default`-namespace apps~~ | **resolved 2026-09-28** | `mochi` onboarded to GitOps (`mochi`, `k8s/apps/mochi/`); `scamzap-web`, `gdsc-25-tasks`, and `keel` itself (no remaining consumers) retired; `default/kodesphere` cutover complete — the `kodesphere` Application is now the canonical, always-on instance (Service+Ingress added, KEDA cron scaler removed, secrets verified byte-identical before cutover), `default/kodesphere` retired — see `changelog/2026-09.md`. |

## Monitoring endpoints

| Service | Access |
|---|---|
| Grafana | `https://grafana.upayan.dev` — credentials in `k8s/monitoring/grafana-secret.yaml` |
| ArgoCD UI | `https://argocd.upayan.dev` — admin password in `argocd-initial-admin-secret` |
| Prometheus | `kubectl -n monitoring port-forward svc/prometheus 9090` |
