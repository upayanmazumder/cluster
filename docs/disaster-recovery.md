# Disaster recovery

You can recover from three sources: the **automated restic backup on the node** (S4, live since
2026-09-28), the **one-off S0 bundle**, an independent point-in-time record, and the optional
**workstation mirror**. The node-local
repository is copied every hour to **Cloudflare R2** (`vps-backups`, DR-001), so the offsite copy
is in place.

For full background, see §6 (the assessment at that time) and §12 (the target scenario table) of
the architecture review. The review is private and not published. [`backups.md`](backups.md)
describes the backup system itself, including what has been verified.

## What to reach for, in order

**1. The automated restic repository, `/var/backups/restic` on the node.**

- Class A every 30 min: raw `/srv/data/vcap-staging` and a logical `gitorgasm` Postgres dump plus
  globals. Class C daily: every other target in
  [`../ansible/files/backup-targets.yaml`](../ansible/files/backup-targets.yaml). Class C holds
  the raw trees of the retired workloads, including the `vcap-v1` final dump directory
  `/srv/data/vcap-v1-final-dump`. It also holds logical dumps of the live class C Postgres
  databases, raw SeaweedFS trees, Adhigrahan Radar data plus a consistent `vivaad.db` copy, and
  Grafana plus a consistent `grafana.db` copy.
- Every 12 h an etcd snapshot **plus** the k3s server token, TLS material, and
  `/etc/rancher/k3s` configuration. Exported image tarballs are stored with this tag.
- Password: `restic_password` in `ansible/group_vars/vps/secrets.sops.yaml`. On the node, the
  password is already in `/etc/vps-backup/env` (mode 0600). The systemd units read that file.
- The repository itself is on the node's root disk. The **hourly `vps-backup-offsite.timer` copies
  every tag** (class A, class C, `etcd`, image tarballs) into the independent **Cloudflare R2**
  repository `vps-backups` with `restic copy`. So R2 holds the copy that survives the loss of the
  VM. `runbooks/recover-vm.md` and `runbooks/recover-k3s.md` restore from that copy. The R2
  coordinates and keys are in `/etc/vps-backup/r2.env`. That file is local to the host and is never
  committed. The backup bucket's own S3 token can reach only `vps-backups`.

**2. The one-off S0 bundle**: `/root/pre-migration-2026-09/` on the node, plus a checksum-verified
copy on Upayan's workstation (`SHA256SUMS.txt`). It holds Postgres dumps, an etcd snapshot, the
k3s server secrets, per-volume tarballs, Grafana's data and the MinIO image. It does not depend on
anything else, and it only gets more out of date.

**3. The optional workstation mirror**: `scripts/pull-backups.sh` copies every snapshot tag
(class A, class C, `etcd`, image tarballs) to Upayan's machine. Then it verifies the mirror
(`restic check`). This is the only copy that survives the loss of *both* Hetzner and Cloudflare.

## Measured RPO and RTO

| | Value | Basis |
|---|---|---|
| RPO, class A | **≤ 30 min** | the class-A timer runs `OnUnitActiveSec=30min`. Was 15 min until 2026-09-28, when it was lengthened to halve R2 Class A operation counts (the free tier is 1M/month and restic lists the repository on every run); whether it returns to 15 min depends on the measured counts — see `changelog/2026-09.md` |
| RPO, class C | ≤ 24 h | daily timer |
| RTO, class-A restore drill | **61 s**, data-level only | measured 2026-10-23 on snapshot `bc2ea61d`, before the vcap v1 retirement. The drill restored 1796 files and dirs. It imported the `vcap-v1` dump: 416 TOC entries, 58 tables, and 104 live rows matched 104 restored rows. It does not cut over a service. The class-A composition changed on 2026-10-27. Run a new drill for a current value. The old sub-5-minute measurement covered the now-retired v2 import and is historical |
| RTO, VM loss | ~2 h target | Terraform → Ansible → etcd restore. **Never exercised end-to-end**; that is what the S12 drill on a temporary VM is for |
| Class C restore | **17 s**, data-level only | measured 2026-10-23 on snapshot `a88c92f5`, before the vcap v1 retirement. The drill restored 7086 files and dirs. It validated the Postgres 16 trees and the rankstack WiredTiger tree. Every one of the 9 class-C targets then matched its live object list. The class C targets changed later, so run a new drill for a current value. That run did not start a database server |

## What survives what

| Scenario | What survives | Mechanism |
|---|---|---|
| Accidental PVC delete / ArgoCD prune | data on a `Retain` PV. Bitvault, rankstack, the `vcap-v1` PVs, and all static PVs survive. Kirro PVs are `Delete` | rebind or recreate the PVC against the retained PV. Restore the `Delete` sets from restic — [`storage.md`](storage.md) |
| Bad migration, dropped table/row | ≤ 30 min of `gitorgasm` data. `vcap-v1` data is static and ends at the 2026-10-27 final dump | `pg_restore` from restic for `gitorgasm`. For `vcap-v1`, restore the final dump — [`runbooks/restore-postgres.md`](runbooks/restore-postgres.md) |
| k3s / etcd corruption | ≤ 12 h of cluster state (git holds desired state) | etcd snapshot + matching token/tls from the same restic snapshot — [`runbooks/recover-k3s.md`](runbooks/recover-k3s.md) |
| Root filesystem corruption | `/srv/data` (a separate volume), and the restic repository only if the disk survived | rebuild via Terraform + Ansible. **No Hetzner server backup** — disabled, over budget |
| **VM loss** | `/srv/data` (separate Hetzner volume), **the two primary IPs** (both `auto_delete=false` and delete-protected, so DNS survives) — but **not** the node-local restic repository, which lives on the root disk | Terraform new VM (via `cluster`'s `scripts/tf.sh`) → move the IPs + `vps-data` → Ansible → **etcd restore from R2** or `bootstrap.sh`. The hourly offsite copy in R2 holds the class-A/C, etcd and image sets; the S0 bundle and workstation mirror are further fallbacks — [`runbooks/recover-vm.md`](runbooks/recover-vm.md) |
| `vps-data` volume loss | raw class-A/C trees, the `gitorgasm` logical dump, and the `vcap-v1` final dump from restic. The S0 bundle and workstation mirror are further fallbacks | [`runbooks/restore-*.md`](runbooks/) |
| Hetzner account / token compromise | data on the volume; **not** the node-local restic repository | rotate the token, rebuild the node, restore the volume |
| Cloudflare account compromise | everything on Hetzner; the R2 backup copy is exposed to the account holder | DNS is the exposure, not backups. R2 holds the offsite restic copy, so a Cloudflare compromise reaches the offsite set too — the bucket-lock rule is the mitigation |
| Both Hetzner and Cloudflare compromised | whatever the workstation mirror holds, as of its last run | `scripts/pull-backups.sh` |

## The honest summary

Class-A data is protected against the common losses: accidental deletion, a bad migration and logical
corruption. The monthly drill imports the `gitorgasm` dump and validates the raw class-A trees. The
2026-10-23 data-level drill completed in 61 s. It ran before the vcap v1 retirement and did not
cut over a service. The retired v2 row-count result is historical.

This hardening is already in place:

- The server has `delete_protection` and `rebuild_protection`.
- Both primary IPs are `auto_delete=false` and delete-protected.
- The `vps-data` volume is delete-protected.

All three were verified live on 2026-09-28 (`terraform plan` reports no differences).

The **hourly offsite copy into Cloudflare R2** (DR-001, live since 2026-09-29) covers the loss of the
machine itself. The node-local repository is lost with the server, but R2 holds the same snapshots.
The workstation mirror (`scripts/pull-backups.sh`) is still the only copy that survives a
simultaneous Hetzner *and* Cloudflare loss. A daily systemd user timer on Upayan's laptop runs it.

## Related

- [`backups.md`](backups.md): the backup system, its timers, its metrics, its alerts, and its
  verified tests
- [`storage.md`](storage.md): how critical each dataset is. This page is based on that list
- Runbooks: [`restore-postgres.md`](runbooks/restore-postgres.md),
  [`restore-mongo.md`](runbooks/restore-mongo.md), [`restore-minio.md`](runbooks/restore-minio.md),
  [`recover-k3s.md`](runbooks/recover-k3s.md), [`recover-vm.md`](runbooks/recover-vm.md),
  [`rotate-secrets.md`](runbooks/rotate-secrets.md)
