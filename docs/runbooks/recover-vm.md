# Runbook: full VM loss recovery

Use this runbook when the Hetzner server itself is gone or cannot be recovered (for example, after
a hardware failure or an accidental deletion). The `vps-data` volume is separate and normally
survives. Recovery is possible because of that volume.

> **What you lose:** `/var/backups/restic` is on the **root disk**. The node-local repository is
> lost with the server. You restore everything it held from **Cloudflare R2** (`vps-backups`).
> The hourly `vps-backup-offsite.timer` copies the repository to R2. See
> [`../disaster-recovery.md`](../disaster-recovery.md) for the matrix.

## Procedure

```
Terraform (terraform/, via scripts/tf.sh): provision a replacement server — same firewall,
   same SSH keys; TF_SECRETS restored from the password manager first
   → re-attach the surviving vps-data volume and MOVE the two primary IPs onto the new server
     (edit assignee_id / server_id; do NOT let Terraform create a new volume or new IPs)
Ansible (ansible/): ansible-playbook site.yml -e k3s_install_missing=true
   → base, tailscale, k3s (pinned version + config.yaml flags), data_volume (mounts /srv/data), backup
k3s: restore etcd from the latest R2 snapshot + matching server token/tls — see recover-k3s.md
   → this brings back node identity, RBAC, live-only Secrets, and ArgoCD's own state
   ...OR, if there is no snapshot to restore, bootstrap ArgoCD from git with k8s/bootstrap/bootstrap.sh
ArgoCD: selfHeal reconciles every git-tracked object back onto the new node
restic: restore what the volume does not hold (class-C local-path datasets, Grafana) from R2
images: the image tarballs come back with the restic `etcd` snapshot (step 6)
```

## Data that survives, and data that does not

| Data | Location | Survives server loss? | Recovery source |
|---|---|---|---|
| `vcap-v1` Postgres (retired 2026-10-27) | `vps-data` volume, `/srv/data/vcap-v1-postgres` and `/srv/data/vcap-v1-final-dump` | Yes, if the volume is re-attached | Volume. R2 class-C raw copy and final dump are the fallback. |
| `vcap-staging` raw trees | `vps-data`, `/srv/data/vcap-staging` | Yes | Volume. R2 class-A raw copy is the fallback. |
| `vcap-dev` raw trees | `vps-data`, `/srv/data/vcap-dev` | Yes | Volume. R2 class-C raw copy is the fallback. |
| `meghmitra-postgres` | `vps-data`, `/srv/data/meghmitra-postgres` | Yes | Volume. R2 class-C raw copy is the fallback. |
| Adhigrahan Radar data | `vps-data`, `/srv/data/adhigrahan-radar-data` | Yes | Volume. R2 class-C copy is the fallback. |
| `vcap-v1` application data (retired 2026-10-27) | root disk, local-path PVC (reclaim policy Retain) | No | R2 class-C raw copy. |
| bitvault Postgres and MinIO | root disk, local-path PVs | No | R2 class-C raw copy. |
| rankstack Mongo | root disk, local-path PV | No | R2 class-C raw copy. |
| `kirro` mock data and voice logs | root disk, local-path PVs | No | R2 class-C raw copy. |
| Grafana database | root disk, `/var/lib/k8s-monitoring/grafana` | No | R2 class-C copy. |
| Prometheus, Loki | root disk, local-path | No | No restore. Metrics and logs are historical. |
| Live-only Secrets | etcd | No | R2 `etcd` snapshot. Rebuild from git otherwise. |

RPO for class A is 30 minutes plus the offsite lag, at most about one hour. RPO for class C is 24
hours plus the offsite lag. The data-level restore drills measured 61 s for class A and 17 s for
class C on 2026-10-23. RTO for full VM loss has **not** been measured.

## Step by step, with the gotchas that bite

**1. Provision with Terraform, from this repository, through `scripts/tf.sh`.** The
`vps` repository no longer holds Terraform configuration. Only `terraform/` in this repository manages
`s3://vps-tfstate/vps/terraform.tfstate`. First, restore the provider credentials from the password
manager. Then point the wrapper at them:

```bash
# TF_SECRETS is the SOPS-encrypted provider env (Hetzner + Cloudflare + tfstate S3 keys).
# It lives OUTSIDE the repository. Restore it from the password manager to a path of your choosing.
export TF_SECRETS=<path to the restored provider-secrets file>
cd ~/dev/upayanmazumder/cluster
scripts/tf.sh plan -detailed-exitcode      # review: it must show only the server/IP/volume move
```

`scripts/tf.sh` refuses to run from any checkout whose `origin` is not
`upayanmazumder/cluster`. It takes a snapshot of the state before any command that writes it, and it
injects the secrets with `sops exec-env`. You may need to lift the server's `prevent_destroy` guard.
Do that on purpose, not by reflex.

**2. Move the surviving assets onto the new server. Do not recreate them.**

- **Primary IPs.** Both are `auto_delete=false` and delete-protected. They survive the loss of the
  server. To point them at the replacement, edit their `assignee_id` or the server's `server_id` in
  the Terraform config. Then apply. **Do not** let Terraform allocate new IPs. Every DNS record and
  the Origin CA wildcard still point at the old address.
- **`vps_data`.** Re-attach the existing volume. The `data_volume` role refuses to run `mkfs`, by design. If
  the volume did not survive, class-A data comes from R2 instead. The role's safety check stops you
  from silently formatting an old volume.

**3. Ansible needs a route to the host, and the install flag.** `ansible/inventory.yaml` points at
the tailnet address. If Tailscale is not up on the control machine, override that address. The
inventory comment gives the exact command. A fresh server does not have the pinned k3s, and the k3s
role does not install it unless you ask. The `k3s_install_missing` flag exists for this case:

```bash
cd ~/dev/upayanmazumder/cluster/ansible
ansible-playbook site.yml -e k3s_install_missing=true \
  -e ansible_host=138.201.157.147 -e ansible_ssh_private_key_file=<path to your key for this node>
```

Run it from `ansible/`, so that Ansible loads `ansible.cfg` and the SOPS vars plugin. `data_volume`
mounts `/srv/data`. The `backup` role deploys the scripts and units. It does not start or enable any
timer. Enable the eight timers in step 9, after you confirm the host. The host values (`k3s_node_ip`,
`k3s_node_external_ip` and the volume device) are derived. Pass
`-e data_volume_vps_linux_device=<terraform output -raw vps_data_linux_device>` so the replacement
host mounts the right volume. The node **must** be named `vps` (step 4).

**4. Restore etcd, or bootstrap from git, and keep the node name.** Either path works. The choice
depends on whether a snapshot exists:

- **If a snapshot exists:** follow [`recover-k3s.md`](recover-k3s.md). Use the etcd snapshot **and**
  the k3s server token and TLS from the *same* restic `etcd` snapshot. They are stored together, so
  one restore gives a matched set. Pull it from R2, because the node-local repository was lost with
  the server.
- **If no snapshot exists:** bootstrap ArgoCD again from git. Accept the state that git describes as
  the starting point. Run `k8s/bootstrap/bootstrap.sh`. It creates the `argocd` namespace, installs
  `sops-age` from the offline age-cluster key, applies the SOPS-encrypted repo credentials,
  Helm-installs ArgoCD at the version that `argocd.yaml` pins, waits for the repo server, and applies the app-of-apps root.

In both cases, the node must be named **`vps`**. Every PV has `nodeAffinity: vps`. If the node has
any other name, every claim stays `Pending`.

**5. Bootstrap order matters.** ArgoCD needs the `sops-age` key and the repository credentials
before it can read the SOPS-encrypted tree.

```bash
export AGE_CLUSTER_KEYS_FILE=/dev/shm/age-cluster/keys.txt   # from the password manager
k8s/bootstrap/bootstrap.sh
```

`bootstrap.sh` applies the credentials from `k8s/platform/argocd/secret/secrets.sops.yaml`. ArgoCD
reads the private `upayanmazumder-DevLabs` repositories through `repo-creds-devlabs`, the
URL-prefix credential for that organization. Keep that Secret. The `repo-vcap-backend` and
`repo-vcap-frontend` entries target the retired `vitscopesoftwareteam/VCAP-STAGING-*` repositories.
They exist for historical recovery only. Keep `git-creds`, because the cluster repository itself
still uses it.

When this step fails, every Application shows `ComparisonError: failed to get git client for repo`.
That happened on 2026-09-28, when the Secrets moved to a new place (see
[`../../changelog/2026-09.md`](../../changelog/2026-09.md)). Every secret that the cluster needs is
committed in SOPS form. So a rebuild loses nothing, as long as one age private key survives. That is
the single most important fact on this page.

**6. Import image tarballs only if you need an image that no registry can serve.**
`vps-etcd-snapshot.sh` still exports tarballs into the restic `etcd` snapshot at
`/var/backups/images/*.tar`. These tarballs are left over from the retired MinIO and bitvault
workloads. No current workload depends on those images. Do not spend time on this step unless a
specific recovery needs an image.

The old claim that `quay.io/minio/minio` returns 401, and that Upayan's mirror was the only copy,
is historical. The mirror `ghcr.io/upayanmazumder/mirror/minio` exists, and no current workload uses
it.

**7. Restore what the volume does not hold from R2.** Class C holds every class C target in
[`../../ansible/files/backup-targets.yaml`](../../ansible/files/backup-targets.yaml). That includes
the raw trees of the retired workloads (with the `vcap-v1` final dump), the logical dumps of the live
class C Postgres databases, the SeaweedFS trees, Adhigrahan Radar, and Grafana. Use the newest
matching snapshot:

```bash
ssh vps 'set -a; . /etc/vps-backup/env; . /etc/vps-backup/r2.env; set +a; \
  restic snapshots --tag class-C --latest 1'
# Then restore the chosen snapshot into a scratch path and move the files into place.
```

The class-A snapshot holds the `gitorgasm` Postgres dump and the raw `vcap-staging` tree. The
`vcap-v1` data is in class C. See Variant A in [`restore-postgres.md`](restore-postgres.md).

If the R2 copy is unavailable, the S0 bundle and the workstation mirror remain. Without either,
anything written after the S0 snapshot is lost.

**8. Re-apply workloads with the data in place.** For retained raw Postgres trees, use the
retired-data runbook: [`restore-postgres.md`](restore-postgres.md). For rankstack Mongo, use
[`restore-mongo.md`](restore-mongo.md). For retired MinIO trees, use
[`restore-minio.md`](restore-minio.md). These runbooks start a temporary pod on a **copy**. Do not
start Postgres or Mongo on the retained tree.

**9. Enable backups and confirm they work.** The `backup` role does not enable timers. On the new
host, enable all eight. This is the command in the
[backup role README](../../ansible/roles/backup/README.md#enable-the-timers):

```bash
ssh vps 'systemctl enable --now \
  vps-backup-classA.timer vps-backup-classC.timer \
  vps-etcd-snapshot.timer vps-backup-offsite.timer \
  vps-backup-prune.timer vps-restic-check.timer \
  vps-restore-test.timer vps-restore-test-c.timer'
```

Do not omit `vps-backup-prune.timer`. Without it the local repository grows without bound. Then
check the timers and run a first backup:

```bash
ssh vps 'systemctl list-timers "vps-*" --no-pager'
ssh vps 'systemctl start vps-backup-classA.service vps-backup-classC.service'
ssh vps 'journalctl -u vps-backup-classA -n 50 --no-pager'
```

All eight timers must be present: `vps-backup-classA`, `vps-backup-classC`,
`vps-etcd-snapshot`, `vps-backup-offsite`, `vps-backup-prune`, `vps-restic-check`,
`vps-restore-test`, and `vps-restore-test-c`.

**10. DNS.** In the common case, you do not need to do anything. Both primary IPs have `auto_delete=false` and
delete protection, and step 2 moves them onto the replacement. DNS keeps pointing at the same
addresses. You must change DNS records only if an IP was deleted. The Origin CA wildcard in
`k8s/platform/traefik/` still matches because the hostname did not change.

**11. Validate.** Run these checks:

```bash
kubectl get nodes                                  # must be `vps`, Ready
kubectl get applications -n argocd -o wide
curl -s -o /dev/null -w '%{http_code}\n' https://argocd.upayan.dev        # 302
curl -s -o /dev/null -w '%{http_code}\n' https://api.upayan.dev/ready     # 200
```

Then confirm that the backup metric files update:

```bash
ssh vps 'cat /var/lib/node_exporter/textfile_collector/vps_backup_classA.prom'
ssh vps 'cat /var/lib/node_exporter/textfile_collector/vps_backup_offsite.prom'
```

## Status

**Not exercised end-to-end for full VM loss.** The Terraform and Ansible path exists. Each step
has been run by hand against the live cluster, but the full sequence has not run on a throwaway VM.
Treat every RTO figure as a target.

The monthly drills do run. The class-A drill restores the class-A snapshot and imports the logical
dumps. It compares row counts. It also validates every registered raw `file` tree. The
class-C drill restores the class-C snapshot, imports each class C Postgres dump, validates every
raw tree, and checks the Mongo tree.
Both drills fail when a registered path is missing. On 2026-10-23, class A passed in 60.68 s and
class C passed in 17.05 s. These times cover data restore and validation only. They do not cover
VM provisioning, Ansible, etcd restore, or service cutover.
