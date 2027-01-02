# Monitoring

All monitoring manifests are in `k8s/monitoring/`. The `monitoring` Application reconciles
them. The sizes in the table below were measured on 2026-10-23.

## Stack

| Component | Kind | Data | Notes |
|---|---|---|---|
| Prometheus | Deployment, 1 replica | `prometheus-pvc`, 3.8 GB live | 7-day time retention, 4 GB size cap |
| Grafana | Deployment, 1 replica | `grafana-pvc`, sqlite | `strategy: Recreate`, admin password reset from SOPS on every start |
| Loki | Deployment, 1 replica | `loki-pvc`, 3.4 GB live | 168-hour retention through the compactor |
| Promtail | DaemonSet | none | Ships pod logs to Loki |
| kube-state-metrics | Deployment | none | Cluster object metrics |
| node-exporter | DaemonSet | host textfile collector | No `hostNetwork`, not public. Prometheus scrapes each pod and labels it with `node` |

The Grafana admin init container `reset-admin-password` runs
`grafana cli ... admin reset-admin-password --password-from-stdin` on every start.
So the SOPS Secret is the source of truth. A password change in the UI diverges from git.
It reverts on the next Grafana restart. Change the password in
`k8s/monitoring/secrets.sops.yaml`, never in the UI.

`grafana-create-dev-user` is an ArgoCD **PostSync hook**, not a plain Job.
It has `backoffLimit: 2` and `activeDeadlineSeconds: 600`.
The hook creates or updates three Viewer accounts:

- `vcap-dev@upayan.dev`
- `vcap-staging@upayan.dev`
- the KIRRO address from `grafana-kirro-credentials`

The hook deletes stale accounts with the same address. It runs on every sync of the
`monitoring` Application. The credentials remain in `k8s/monitoring/secrets.sops.yaml` because
the owners of the retained vcap and kirro data have no other way to read it.

## Dashboards

`grafana-dashboards` is a generated ConfigMap. The `grafana-dashboards` entry in
`k8s/monitoring/kustomization.yaml` lists its files:

- `vcap-logs`
- `dashboard-node`
- `dashboard-kubernetes`
- `dashboard-loki`
- `dashboard-argocd`
- `dashboard-kirro-lookup`
- `dashboard-kirro-health`
- `dashboard-kirro-infra`
- `dashboard-vcap-dev`
- `dashboard-vcap-staging`
- `dashboard-vcap-metrics`
- `dashboard-mirro`

The vcap and kirro dashboards remain to support the retained data. Their workloads were removed
on 2026-10-23. So most panels are empty or static. Do not delete the dashboards. They become useful again if someone restores a retained dataset to inspect it.

The provider polls `/etc/grafana/dashboards`, not ConfigMaps with a `grafana_dashboard=1` label.
A label query returns no dashboards. To inspect the provisioned set, read the generated
ConfigMap:

```bash
kubectl -n monitoring get cm grafana-dashboards-<hash> -o json \
  | jq -r '.data | keys[]'
```

Public dashboards are disabled (`GF_PUBLIC_DASHBOARDS_ENABLED=false`).
Anonymous access is disabled. Basic authentication is enabled. Sign-up is disabled.
The old public dashboard URLs no longer resolve.

## Alerting

Grafana provisions the alert rules in `k8s/monitoring/grafana-alerting-rules.yaml`. That file is
the full list. The table groups them by area.
Grafana routes alert state to the Discord contact point `discord-webhook`.
The webhook URL is in `k8s/monitoring/secrets.sops.yaml`.

| Area | Rules |
|---|---|
| Node | memory above 85%, CPU above 85%, root filesystem above 80%, inodes above 80%, NotReady. Each alert names its node |
| Pods | CrashLoopBackOff, OOMKilled, image pull failure |
| Storage | PVC above 85% full |
| TLS | certificate expiring within 60 days |
| ArgoCD | application Degraded, application OutOfSync, login failures |
| Prometheus | scrape target down |
| Loki | no log data for 30 minutes, metrics absent |
| Backups | class A stale after 45 minutes, class C stale after 26 hours, etcd snapshot stale after 36 hours, offsite copy stale after 4 hours, restic check stale after 10 days, restore drill stale after 40 days |
| Backup metrics | absent-metric rules for class A, class C, restic check, restore drill, etcd snapshot, and offsite copy |
| Mirro | API 5xx ratio above 2%, sync broadcast p95 above 250 ms, outbox backlog above 100 rows |
| Gitorgasm | API Service has no ready endpoints, ingestion checkpoints stopped advancing, a changed object waits over 6 hours, objects in quarantine, job metrics not updated for 5 minutes, a job used all its attempts, an idle collection run |

The `tls-cert-expiring` rule uses Traefik's loaded-certificate metric:

```promql
(min by (sans) (traefik_tls_certs_not_after) - time()) / 86400 < 60
```

It covers the wildcard certificate. See [`certificates.md`](certificates.md).

The backup rules read metrics from
`/var/lib/node_exporter/textfile_collector` on the host. No rule depends on healthchecks.io.
In-VM alerting cannot report a powered-off node. That gap remains by design.

## Logs

Loki keeps 168 hours. Promtail ships every pod log. Loki and Promtail are not part of the
backup set. After the retention window, old logs cannot be recovered.

## Related

- [`backups.md`](backups.md): backup timers and thresholds
- [`certificates.md`](certificates.md): certificate inventory
- [`networking.md`](networking.md): public exposure
