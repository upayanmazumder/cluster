# Cluster docs

Operational documentation for the k3s cluster on Hetzner DE.
The repository defines the cluster. Where a page gives a live measurement, it also gives the date.
The architecture programme that created the cluster is closed.
Its plan is not in this repository.

Current state:

- ArgoCD applies the GitOps tree in `k8s/`.
- The `apps` ApplicationSet in `k8s/argocd/applicationsets/apps.yaml` generates the list apps. The explicit app Applications are in `k8s/argocd/applications/apps/`. Platform Applications are separate.
- The retired workloads `vcap-dev`, `vcap-staging`, and `vcap-v1` have no Deployments, Services, or routes.
- Retained PVCs and PVs hold data from retired workloads. This includes the two `vcap-v1` PVCs.
- Eight backup timers run on the host.
- [`../ansible/files/backup-targets.yaml`](../ansible/files/backup-targets.yaml) lists the backup targets and the class of each one.
- An hourly offsite copy goes to Cloudflare R2 bucket `vps-backups`.
- vcap v1 was retired on 2026-10-27. `vcap.upayan.dev` and `api-vcap.upayan.dev` return `404`.
- No database port is open. TCP `15434` was closed on 2026-10-27.

## Never delete casually

This cluster holds real data. Automated backups exist. Read [`backups.md`](backups.md) before
any deletion. The node-local restic repository is on the root disk. If the server is lost, that
copy is lost too. The R2 offsite copy is the durable copy. Treat these actions as irreversible:

- **PVC or PV deletion.** Deleting a dynamic PV with `reclaimPolicy: Delete` destroys the volume at once.
  The retained dataset PVs use `Retain`. This includes the `vcap-v1` PVs since 2026-10-27.
  The `kirro` PVs use `Delete`. Check the reclaim policy first:
  `kubectl get pv -o custom-columns=N:.metadata.name,R:.spec.persistentVolumeReclaimPolicy`.
- **Hetzner volume deletion.** Hetzner deletes a volume at once. No per-volume snapshot exists.
- **Hetzner server or primary IP deletion.** Terraform sets delete protection, rebuild
  protection, `auto_delete=false`, and `prevent_destroy`. Do not remove these guards.
  If you delete an IP, you must change every DNS record.
- **Restic or etcd snapshot pruning.** The scripts set the retention schedule. A manual
  `restic forget --prune` removes recovery points. The R2 copy and the workstation mirror are
  independent copies. They do not replace the repository.
- **Secret deletion.** Confirm a tested recovery path first. Before a rotation, find everything
  that uses the Secret.
- **Git history rewrite.** No rewrite is planned. Never force-push without written approval
  from Upayan.
- **Blind ArgoCD prune.** Enable `prune: true` only after you check who owns every object.
- **Formatting a disk, reinstalling k3s over data, or destroying Terraform infrastructure.**
  Confirm with Upayan first.

If you are not sure, stop. Read [`disaster-recovery.md`](disaster-recovery.md) and the matching runbook
under [`runbooks/`](runbooks/). Confirm with Upayan before a destructive action.

## Index

| Doc | Covers |
|---|---|
| [`architecture.md`](architecture.md) | Current architecture, ownership model, and remaining target work |
| [`adr/`](adr/README.md) | Architecture Decision Records: status, context, rejected alternatives, and consequences (eleven records) |
| [`inventory.md`](inventory.md) | Machine sheet: server, IP, volume IDs, k3s version, contacts |
| [`storage.md`](storage.md) | Live dataset inventory, paths, sizes, reclaim policies, backup coverage |
| [`backups.md`](backups.md) | Backup timers, targets, restic repository, offsite copy, drill |
| [`disaster-recovery.md`](disaster-recovery.md) | Failure scenarios, RPO, current recovery paths |
| [`ports.md`](ports.md) | Port registry (source: [`../inventory/ports.yaml`](../inventory/ports.yaml)) |
| [`networking.md`](networking.md) | Firewall, Tailscale, Cloudflare, and public exposure |
| [`secrets.md`](secrets.md) | SOPS scope, Secret inventory, and remaining live-only Secrets |
| [`certificates.md`](certificates.md) | Two live TLS Secrets and certificate rotation |
| [`monitoring.md`](monitoring.md) | Prometheus, Grafana, Loki, dashboards, and alert rules |
| [`maintenance.md`](maintenance.md) | Routine tasks, disk hygiene, ownership rules |
| [`upgrade-policy.md`](upgrade-policy.md) | Upgrade cadence for OS, k3s, ArgoCD, and charts |
| [`runbooks/restore-postgres.md`](runbooks/restore-postgres.md) | Recover `vcap-v1` data, retained raw trees, or a live database from its logical dump |
| [`runbooks/restore-mongo.md`](runbooks/restore-mongo.md) | Recover retained rankstack Mongo data |
| [`runbooks/restore-minio.md`](runbooks/restore-minio.md) | Recover retained MinIO trees from `vcap-dev`, `vcap-staging`, or bitvault |
| [`runbooks/recover-k3s.md`](runbooks/recover-k3s.md) | Restore k3s and etcd from a snapshot |
| [`runbooks/recover-vm.md`](runbooks/recover-vm.md) | Full VM loss recovery |
| [`runbooks/rotate-secrets.md`](runbooks/rotate-secrets.md) | Current secret rotation procedures |
| [`runbooks/rotate-postgres-passwords.md`](runbooks/rotate-postgres-passwords.md) | Change the password of a live Postgres database |
| [`runbooks/rotate-certificates.md`](runbooks/rotate-certificates.md) | Wildcard certificate rotation |
| [`runbooks/vcap-postgres-access.md`](runbooks/vcap-postgres-access.md) | Retired v2 access notice |
| [`runbooks/vcap-v1-postgres-access.md`](runbooks/vcap-v1-postgres-access.md) | Retired v1 access notice |
| [`runbooks/add-port.md`](runbooks/add-port.md) | Add an externally reachable port |
| [`runbooks/ingest-corpus.md`](runbooks/ingest-corpus.md) | Ingest a corpus into the retained corpus store |
| [`runbooks/onboard-tenant.md`](runbooks/onboard-tenant.md) | Upayan's steps for a tenant onboarding PR |
| [`onboarding/README.md`](onboarding/README.md) | Tenant onboarding guide and options |
| [`onboarding/agent-prompt.md`](onboarding/agent-prompt.md) | Agent prompt with the intake block |
| [`onboarding/builder.html`](https://cluster.upayan.dev/onboarding/builder.html) | Prompt builder |

## Related

- [`../changelog/`](../changelog/): dated record of every cluster change
- [`../AGENTS.md`](../AGENTS.md): repository conventions
- [`../.claude/CLAUDE.md`](../.claude/CLAUDE.md): hard rules for cluster changes
