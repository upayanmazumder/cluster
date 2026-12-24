# Storage

This page describes the live storage layout after the 2026-10-27 vcap v1 retirement. Verify live
state before you rely on any number here.

## Live data

| Dataset | Namespace | Backing | Size | Backup |
| --- | --- | --- | --- | --- |
| Postgres `gitorgasm` | `gitorgasm` | static PV on hostPath `/srv/data/gitorgasm-postgres`, `Retain` | not measured | class A logical dump |
| Postgres `vcap-v1` (retired, retained) | `vcap-v1` | static PV `vcap-v1-postgres-data-vps`, hostPath `/srv/data/vcap-v1-postgres`, `Retain` | 67 MB | class C raw |
| Final dump `vcap-v1` (retired, retained) | none | host directory `/srv/data/vcap-v1-final-dump`, file `vcap-v1-pg_dumpall-20261027.sql.gz` | not measured | class C raw |
| Application data `vcap-v1` (retired, retained) | `vcap-v1` | local-path PV `pvc-d4b91391-4691-43c4-9590-6bbe1ddf0ad9`, `Retain` since 2026-10-27 | 15 MB | class C raw |
| Postgres and MinIO `vcap-staging` | `vcap-staging` | static PV `vcap-backend-staging-data-vps`, hostPath `/srv/data/vcap-staging`, `Retain` | 75 MB | class A raw |
| Postgres and MinIO `vcap-dev` | `vcap-dev` | static PV `vcap-backend-dev-data-vps`, hostPath `/srv/data/vcap-dev`, `Retain` | 70 MB | class C raw |
| Postgres `meghmitra` | `meghmitra` | static PV `meghmitra-postgres-pvc-vps`, hostPath `/srv/data/meghmitra-postgres`, `Retain` | 206 MB | class C raw |
| Postgres and MinIO `bitvault` | `bitvault` | local-path PVs `pvc-4f59ae33…` and `pvc-acbed98f…`, `Retain` | 48 MB + 148 KB | class C raw |
| Mongo `rankstack` | `rankstack` | local-path PV `pvc-fb2fad5e…`, `Retain` | 509 MB | class C raw |
| Mock service data `kirro` | `kirro` | local-path PV `pvc-623ce531…`, `Delete` | 76 MB | class C raw |
| Voice logs `kirro` | `kirro` | local-path PV `pvc-905a8d2c…`, `Delete` | 456 KB | class C raw |
| SQLite and model data | `adhigrahan-radar` | static PV `adhigrahan-radar-data-pvc-vps`, hostPath `/srv/data/adhigrahan-radar-data`, `Retain` | 23 MB | class C raw plus consistent `vivaad.db` copy |
| Corpus | `meghmitra` | local-path PV `pvc-a5b3a672…`, `Retain` | 4 KB | none |
| Grafana | `monitoring` | PV `pv-grafana`, hostPath `/var/lib/k8s-monitoring/grafana`, `Retain` | 52 MB | class C raw plus consistent `grafana.db` copy |
| Postgres `memory-book-backend` | `memory-book-backend` | static PV `memory-book-postgres-vps`, hostPath `/srv/data/memory-book-postgres`, `Retain` | not measured | class C logical dump |
| SeaweedFS `memory-book-backend` | `memory-book-backend` | static PV `memory-book-seaweedfs-vps`, hostPath `/srv/data/memory-book-seaweedfs`, `Retain` | not measured | class C raw |
| Postgres `recruitment-2026-dev` | `recruitment-2026-dev` | static PV `recruitment-2026-dev-postgres-vps`, hostPath `/srv/data/recruitment-2026-dev-postgres`, `Retain` | not measured | class C logical dump |
| SeaweedFS `recruitment-2026-dev` | `recruitment-2026-dev` | static PV `recruitment-2026-dev-seaweedfs-vps`, hostPath `/srv/data/recruitment-2026-dev-seaweedfs`, `Retain` | not measured | class C raw |
| Postgres `mirro` | `mirro` | static PV `mirro-postgres-vps`, hostPath `/srv/data/mirro-postgres`, `Retain` | not measured | class C logical dump |
| Postgres `krikbuzz` | `krikbuzz` | static PV `krikbuzz-postgres-vps`, hostPath `/srv/data/krikbuzz-postgres`, `Retain` | not measured | class C logical dump |
| Postgres `batch-autopsy` | `batch-autopsy` | static PV `batch-autopsy-postgres-vps`, hostPath `/srv/data/batch-autopsy-postgres`, `Retain` | not measured | none |

[`../ansible/files/backup-targets.yaml`](../ansible/files/backup-targets.yaml) is the source for the
Backup column.

The `vcap-staging`, `vcap-dev`, `vcap-v1`, `bitvault`, `rankstack`, and `kirro` workloads are gone. Their
namespaces, PVCs, PVs, Secrets, and data remain. Their Postgres and Mongo trees are static. Do not
start a server on a retained tree. Copy it first. See the restore runbooks.

The `meghmitra` Postgres workload is also gone. The data remains. The `adhigrahan-radar` workload
replaced the old meghmitra application and is live.

Namespace `vcap-v1` also keeps these objects:

- Secrets `auth-env`, `backend-env`, `pull-secret`, and `vcap-v1-postgres-edge-tls`.
- ConfigMaps `vcap-backend-v1-auth-config`, `vcap-backend-v1-backend-config`, and
  `vcap-frontend-v1-web-config`.
- PVCs `vcap-backend-v1-data` and `vcap-backend-v1-postgres-data`.

The `vcap-v1` Postgres 16 data is in the `pgdata/` directory. Postgres stopped cleanly before the
retirement. No `postmaster.pid` file exists. The final dump has mode 600. It holds 58 tables and
104 live rows. Its gzip check passed. The local-path host directory for the application data is
`/var/lib/rancher/k3s/storage/pvc-d4b91391-4691-43c4-9590-6bbe1ddf0ad9_vcap-v1_vcap-backend-v1-data`.

The namespace is still declared in `k8s/platform/storage/namespaces-tenants.yaml`.

Shared API state `upayan-api`: Valkey `upayan-api-state` on local-path PVC `upayan-api-state-data`
(1 GiB, root disk, `Delete` reclaim, Argo CD `Prune=false`). AOF `always`, `maxmemory 96mb`,
`noeviction`. It holds caches, quotas, cooldowns, reports and the admission bucket. It is rebuildable,
has no backup target, and does not survive node loss.

## Disposable and infrastructure data

| Dataset | Backing | Size | Backup |
| --- | --- | --- | --- |
| Prometheus TSDB | PV `pv-prometheus`, `/var/lib/k8s-monitoring/prometheus`, `Retain` | 3.8 GB | none |
| Loki chunks | PV `pv-loki`, `/var/lib/k8s-monitoring/loki`, `Retain` | 3.4 GB | none |
| etcd | `/var/lib/rancher/k3s/server/db` | 546 MB | restic `--tag etcd`: the local repository keeps 14 recent and 12 monthly. The R2 copy is not pruned. Snapshot files in `/var/backups/etcd` are deleted after 7 days |
| k3s token and TLS | `/var/lib/rancher/k3s/server/{token,tls}` | 216 KB | same restic snapshot as etcd |

Prometheus and Loki are disposable. Their loss does not affect an application dataset.

## Space

Measured 2026-10-23:

- Root disk: 75 GB ext4, 46 GB used, 27 GB free, 64%.
- `/srv/data`: 20 GB ext4, 439 MB used, 19 GB free, 3%.
- Class A source data: `/srv/data/vcap-staging` (75 MB, measured 2026-10-23) and the `gitorgasm`
  Postgres. The class-A snapshot also contains the `gitorgasm` logical dump and globals.
- The retained `vcap-v1` trees are class C. Measured 2026-10-23, the Postgres tree was 67 MB and
  the application data was 15 MB.
- The largest single dataset is `rankstack` at 509 MB, followed by `meghmitra-postgres` at 206 MB.

## Storage configuration

- `local-path` is the default StorageClass. It provisions under
  `/var/lib/rancher/k3s/storage`. The StorageClass default reclaim policy is `Delete`. Individual
  PVs can differ: the bitvault, rankstack, and `vcap-v1` application-data PVs are `Retain`, while the kirro
  PVs are `Delete`.
- `hcloud-volumes` exists but has no PVs. No Hetzner CSI volume backs a PVC. The driver is not on a
  critical path.
- Static PVs use `hostPath`, not `.spec.local`. The path is in `.spec.hostPath.path`. All static
  PVs use `Retain` and pin to node `vps`.
- The monitoring PVs use the `hostpath-retain` class and point under `/var/lib/k8s-monitoring`.

### Batch Autopsy dataset

`k8s/apps/batch-autopsy/postgres.yaml` declares a dedicated static `Retain` PV
`batch-autopsy-postgres-vps` and PVC `batch-autopsy/postgres-data`, explicitly bound with
`storageClassName: ""` and `volumeName`. It uses `/srv/data/batch-autopsy-postgres` on `vps-data`.
It does not allocate a new cloud volume or reuse any retained dataset. The 2 Gi capacity is binding
metadata, **not** a hostPath filesystem quota or an additional reservation on the shared 20 GB disk.
PV and PVC both carry `Delete=false,Prune=false`.

The scoped Ansible role provisioned the directory with owner/group `70:70` and mode `0700`.
A check during the live rollout confirmed that the 2 Gi claim bound to the declared retained volume.
`hostPath.type: Directory` intentionally refuses to create an unprovisioned path on the root disk.
PostgreSQL 18 stores its data in the mounted tree's `18/docker/` subdirectory. It runs as UID 70,
with no root init container. `fsGroup` does not fix hostPath ownership.

This new application has no backup target. Persistent storage is not a backup.
Do not store irreplaceable investigation data until a separately reviewed logical-backup target and
restore check exist. Never use a raw-file backup of a running PostgreSQL database as a consistent dump.

### Memory Book Backend datasets

`k8s/apps/memory-book-backend/postgres.yaml` declares a dedicated static `Retain` PV
`memory-book-postgres-vps` and PVC `memory-book-backend/postgres-data`, explicitly bound with
`storageClassName: ""` and `volumeName`. It uses `/srv/data/memory-book-postgres` on `vps-data`.
The 2 Gi capacity is binding metadata, **not** a hostPath filesystem quota.

`k8s/apps/memory-book-backend/seaweedfs.yaml` declares `memory-book-seaweedfs-vps` and PVC
`memory-book-backend/seaweedfs-data` the same way, on `/srv/data/memory-book-seaweedfs`, 5 Gi.
That tree holds the media objects and the bucket metadata.

Ansible provisioned the Postgres directory with owner/group `999:999` and mode `0700`, and the
SeaweedFS directory with `1000:1000` and `0750`. UID 999 is the `postgres` user of the
Debian-based `postgis/postgis` image, not the Alpine image's UID 70. `hostPath.type: Directory`
intentionally refuses to create an unprovisioned path on the root disk. `fsGroup` does not fix
hostPath ownership.

Redis keeps a 1 Gi claim on the shared `local-path` class, named explicitly. If the claim is lost,
the pending media jobs are lost and the throttler counters reset. It holds no irreplaceable state.

The registry has two class C targets for these datasets: a logical dump for Postgres and a raw-file
snapshot for SeaweedFS. See `ansible/files/backup-targets.yaml`.


### recruitment-2026-dev datasets

The cluster storage Application declares `recruitment-2026-dev-postgres-vps` (2Gi, `/srv/data/recruitment-2026-dev-postgres`) and `recruitment-2026-dev-seaweedfs-vps` (5Gi, `/srv/data/recruitment-2026-dev-seaweedfs`). Both use `Retain`, `storageClassName: ""`, `hostPath.type: Directory`, node affinity `vps`, and `Delete=false,Prune=false`. No claimRef is preassigned.

The external Helm chart binds PVCs `recruitment-2026-dev/recruitment-postgres-data` and `recruitment-2026-dev/recruitment-seaweedfs-data` explicitly through `volumeName`. The PVCs also carry ArgoCD deletion/prune protection and Helm's keep policy. Capacity is binding metadata, not a filesystem quota.

Before first sync, run only `ansible-playbook site.yml --tags data_volume` from `ansible/`. The Postgres 15 Alpine dataset requires owner/group `70:70`, mode `0700`. SeaweedFS requires `1000:1000`, mode `0750`. `fsGroup` does not repair hostPath ownership. If the directory is absent, startup fails. Data is not silently created on the root disk instead.

Run `ansible-playbook site.yml --tags backup` only after ArgoCD has synced and `recruitment-postgres` is Running and healthy. Before the role writes `/etc/vps-backup/backup-targets.yaml`, it probes each target that the change adds. For `recruitment-postgres` it runs a real `pg_dump -Fc` and `pg_dumpall --globals-only` inside the pod and discards the output. For SeaweedFS it checks that the path exists. If a probe fails, the role stops, names the target, and does not change the active registry. The existing class C targets continue to back up. The recruitment targets are not covered until a later run succeeds. `--check` runs the same read-only probes and reports the same result.

Do not run the `backup` tag or a full `site.yml` before that point. The backup role runs before `data_volume`, so its refusal also stops `data_volume`. After the role succeeds, run `systemctl start vps-backup-classC.service` and confirm that the new `class-C` snapshot contains `pg/recruitment-2026-dev-recruitment-postgres.dump` and `/srv/data/recruitment-2026-dev-seaweedfs`.

Class C takes a daily best-effort logical dump of workload `recruitment-postgres` using its `POSTGRES_USER` and `POSTGRES_DB`, and snapshots the SeaweedFS tree containing objects and bucket metadata. Valkey holds only shared throttle counters in an emptyDir, so it has no PVC or backup. No new server or volume is required.

## Backup coverage

Class A runs every 30 minutes. Class C runs daily. See [`backups.md`](backups.md) for the exact
targets and retention.

- `gitorgasm` Postgres is a logical target. It runs `pg_dump -Fc` and `pg_dumpall --globals-only`
  inside the live pod. A raw copy of a running Postgres tree can be inconsistent.
- `vcap-staging` is a class-A raw target. Its Postgres and MinIO data are static.
- Class C covers `vcap-dev`, `adhigrahan-radar`, `meghmitra-postgres`, the `vcap-v1` Postgres tree,
  the `vcap-v1` application data, the `vcap-v1` final dump directory, both bitvault PVCs,
  `rankstack`, both kirro PVCs, and Grafana.
- Class C is best effort. Upayan accepts loss of class-C data.

Not backed up:

- `meghmitra-corpus-pvc`: 4 KB and effectively empty. The corpus is re-downloadable.
- `meghmitra-data-pvc`: it is empty and has no backup target. See below.
- Prometheus and Loki: disposable monitoring data.

## Known gaps

### `meghmitra-data-pvc` is empty

PV `meghmitra-data-pvc-vps` is `Bound` and claims hostPath `/srv/data/meghmitra-data`. The directory
exists. The Ansible `data_volume` role created it on 2026-10-23. It is empty. The PVC has no
recoverable content. Do not delete the PVC or the PV. The binding records the configured intent,
and a future restoration may write data to the path. No backup target exists for it because there
is no data to read.

### `smart-home-system-api` is out of this inventory

KEDA scales the deployment to zero. It has a PVC in both its own namespace and `default`.
This predates the retirement. Leave it alone unless a separate task takes it.

## Historical notes

- On 2026-09-28, `vcap-staging`, `vcap-dev`, and `meghmitra` Postgres moved to static PVs on
  `vps-data`. The old Hetzner CSI volumes `106574315` and `106574316` are gone. The 14-day rollback
  window closed on 2026-10-12. Do not plan around those volumes.
- The old rankstack measurement of 369 MB allocated with 0 documents and 5 collections described
  the running database on 2026-09-28. It is historical. The current tree is 509 MB of static
  WiredTiger files.
- The old `meghmitra` database size of 215 MB described the running database. The current raw tree
  is 206 MB.
- The class-A composition changed on 2026-10-23: `vcap-staging` and `meghmitra` logical dumps were
  replaced by raw file targets. `vcap-v1` remained the only logical Postgres target until 2026-10-27.
- On 2026-10-27 vcap v1 was retired. The `vcap-v1` Postgres tree, application data, and final dump
  moved from class A to class C as raw file targets. The application-data PV changed from `Delete` to
  `Retain`. `gitorgasm` Postgres is the only logical Postgres target.

## Related

- [`backups.md`](backups.md): backup targets, retention, and restore drills
- [`runbooks/restore-postgres.md`](runbooks/restore-postgres.md)
- [`runbooks/restore-mongo.md`](runbooks/restore-mongo.md)
- [`runbooks/restore-minio.md`](runbooks/restore-minio.md)
- [`disaster-recovery.md`](disaster-recovery.md)
