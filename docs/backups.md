# Backups

For full detail, see §12 of the architecture review (private, not published).

## Offsite target: Cloudflare R2 (live since 2026-09-29)

Bucket `vps-backups` is in the same Cloudflare account as the DNS zone. Its region is **WEUR**, its
storage class is Standard, and it was created on 2026-09-27. The bucket is **in use**. The hourly
`vps-backup-offsite.timer` runs `restic copy` of every tag from the node-local repository into it.
The bucket holds the full offsite set (class A, class C, `etcd`, image tarballs). Verified
2026-09-29: `restic snapshots` against the R2 repository listed the latest snapshots, including a
class-A copy from the same afternoon.

`vps-tfstate` also exists. It is owned by `terraform/` in this repository and now backs the Terraform
**`s3` backend** (`backend = "s3"`, bucket `vps-tfstate`, key `vps/terraform.tfstate`,
`use_lockfile = true`). The switch happened on 2026-09-29 (TF-001). The `vps` repository no longer
holds Terraform configuration (P3-04/P3-06). The state is no longer a gitignored local file.

Before the keys existed, a test from the node proved that R2 is reachable: `curl` against
`https://<account-id>.r2.cloudflarestorage.com/vps-backups` gets a TLS-valid response from R2's S3
API. The credentials are host-local and are never committed. See the role README for the file.

**Feasibility, measured 2026-09-28:** the node reaches Cloudflare at **101 MB/s** (25 MB in
0.25 s). At that rate, a full copy of the repository takes seconds.

**Cost.** R2's free tier is 10 GB-month of storage, 1M Class A operations, 10M Class B operations,
and unlimited free egress (permanent, not a trial). The retention policy limits the size of the
repository, so it does not grow without limit. **Class A operations are the metric with the least
headroom.** Restic lists the repository on every run, and the cadence of the class-A timer
multiplies that count. At `OnUnitActiveSec=30min`, the expected count is about half the count at a
15-minute cadence.

**Create the credentials in the dashboard, not with the API.** `POST …/r2/api_tokens` and
`…/r2/tokens` both return `10015 No route matches this url`. The only credential route that exists
is `…/r2/temp-access-credentials`. It issues short-lived credentials, which cannot be used as a
repository credential. Long-lived keys come from **Dashboard → R2 → Manage R2 API Tokens → Create
API Token**, scoped to `vps-backups` with Object Read & Write.


## Current state (2026-09-29): automated, locally-restic'd, offsite to R2, monitored

Backups went **live** on 2026-09-28 (S3/S4). Ansible manages them from `ansible/roles/backup`.
The **R2 offsite copy was enabled on 2026-09-29** (DR-001). Eight systemd timers run on the node:

- class A every 30 min
- class C daily
- etcd snapshots every 12h
- the hourly offsite `restic copy` to R2
- a weekly `restic forget --prune`
- a weekly `restic check`
- two monthly restore drills (class A on the 1st, class C on the 15th)

Targets come from
[`../ansible/files/backup-targets.yaml`](../ansible/files/backup-targets.yaml). Re-check the paths
after a storage move. If a file path is missing or dump preparation fails, the script now rejects
the class before it publishes a snapshot. For each target, the script takes a logical dump for
`postgres`, an archive for `mongo`, or no copy step for `file` (restic reads that path directly).

On 2026-10-23 the vcap v2, bitvault, rankstack, kirro, bandit, and upayan-v5 workloads were retired.
Their namespaces and PVCs remain. The Postgres and Mongo engines no longer run, so their data is
backed up as raw, static files. Read [runbooks/restore-postgres.md](runbooks/restore-postgres.md) or
[runbooks/restore-mongo.md](runbooks/restore-mongo.md) before you recover them.

On 2026-10-27 vcap v1 was retired. Its Postgres data is static now. The registry has three class C
`file` targets for it: the raw Postgres directory, the application-data directory, and the final
logical dump directory `/srv/data/vcap-v1-final-dump`. No logical dump runs for `vcap-v1`. To get a
new logical dump, start a temporary Postgres 16 pod on a copy of the raw tree. Never start Postgres
on the retained tree.

The registry lists every target and its class. Class A holds the `vcap-staging` raw files and the
`gitorgasm` Postgres logical dump. Every other target is class C.

- **Repository: `/var/backups/restic` on the root disk, with an hourly offsite copy in R2.** The
  local repository is on a *different device* from `/srv/data` on purpose. It survives a
  `vps-data` problem and covers accidental deletion, a bad migration and logical corruption. The
  hourly `restic copy` into Cloudflare R2 (`vps-backups`) covers loss of the host. The source
  `backup_restic_repository` stays `/var/backups/restic`. The offsite destination comes from the
  host-local `r2.env`.
- **Restic password:** generated 2026-09-28 and stored SOPS-encrypted at
  `ansible/group_vars/vps/secrets.sops.yaml`. A `no_log` task renders it to `/etc/vps-backup/env`
  (mode 0600). **If the password is lost, every snapshot becomes unreadable.** Keep it in Upayan's
  password manager next to the age keys.
- **Verified restorable (measured 2026-09-28, historical):** `restic restore latest` reproduced 187
  files (20.4 MiB), including the MinIO object tree. `pg_restore --list` inside the live postgres
  pod validated the meghmitra `pg_dump` and showed **100 TOC entries** with the real schema. The
  meghmitra and vcap v2 workloads are now retired. Their data is static, and the current drill
  validates it as raw files.
- **Monitored:** the scripts write into node_exporter's textfile collector (set up 2026-09-28). Five
  timestamp metric families are scraped. They produce six series because class A and class C share
  one family: `vps_backup_last_success_timestamp{class="A"|"C"}`,
  `vps_etcd_snapshot_last_success_timestamp`, `vps_restic_check_last_success_timestamp`,
  `vps_restore_test_last_success_timestamp{class="A"|"C"}`,
  `vps_backup_offsite_last_success_timestamp`, plus the count metric
  `vps_restore_test_restored_files`. Six Grafana rules alert on staleness: class A > 45 min,
  class C > 26 h, etcd > 36 h, restic check > 10 d, restore drill > 40 d, offsite > 4 h. All of them
  also fire on *no data*, because for backups silence means failure.
- **Verified weekly (Sundays 04:00 UTC):** `restic check` plus `--read-data-subset=10%`. A backup tool
  that only ever writes will store corruption without noticing. This check reads the data back.
  First run: 5 snapshots checked, 10% of pack data read, no errors.
- **Verified monthly: automated restore drill.** Class A runs on the 1st at 05:00 UTC. Class C runs
  on the 15th at 06:00 UTC. The drill restores the newest
  snapshot for the requested class into a scratch directory and then *validates the artifacts*. It
  now runs for both class A and class C.
  - Every configured logical target must have its expected non-empty artifacts. It is not enough
    that some dumps were present in the snapshot. Postgres requires its dump and globals file,
    `PGDMP` magic, and the `pg_dumpall` completion marker. If the restic restore fails, the drill
    stops before scratch operations. If `pg_restore --list` fails, it stops before import. Class A
    requires `gitorgasm/postgres`. Class C requires each of its `postgres` targets. The drill imports
    each dump into scratch and compares tables and counts with live.
    It also creates the roles from the globals file in scratch, without production passwords, and
    restores the dump with owners, privileges and policies. `pg_restore --exit-on-error` fails
    the drill on any error. The drill compares roles, row-level security flags, policies and
    effective table, schema, column, function (`EXECUTE`, `SECURITY DEFINER`, settings) and sequence
    grants with live. It names the differing objects and never prints a secret. Every
    login role must connect with a random scratch password and run `select 1`. The drill prints
    the elapsed time of each workload and writes `vps_restore_test_duration_seconds`. Time never
    decides the result.
    The count queries on live and scratch Postgres or Mongo must both succeed. Malformed, negative
    or duplicate count records fail the drill, and so do count-processing failures. A failed drill
    does not advance the per-class metric. Query errors cannot become two empty results that
    compare equal.
  - Raw `file` targets are checked directly. The drill finds `PG_VERSION` and requires version 16. It
    requires a non-empty `global/pg_control` and at least one entry under `base/`. It finds
    `WiredTiger` and requires the sibling `journal/` directory.
  - Every restored file must still exist in the live directory. For `/srv/data/vcap-staging`, this
    covers the Postgres data tree, MinIO, artifacts, and the workspace.
  - If the drill cannot run a check, it **fails**, writes no metric, and removes its scratch
    namespaces. The class-A metric is separate from the class-C metric, so one class cannot mask the
    other.
  - **Result on 2026-10-23, before the vcap v1 retirement on 2026-10-27 (historical):** class A restored snapshot
    `bc2ea61d` in 60.68 s. It imported the `vcap-v1` dump with 416 TOC entries and 58 tables. Its
    104 live rows matched 104 restored rows. Class C restored snapshot `a88c92f5` in 17.05 s and
    matched all 9 targets. Both runs reported success and wrote their metrics. These times cover
    data restore and validation only. The class composition changed on 2026-10-27. Run a new drill
    to get a current result.
  - **Historical first run (2026-09-28, before retirement):** 139 files and directories restored,
    dumps listed 100 and 409 TOC entries, and imports matched the live database (vcap-staging 57
    tables, meghmitra 17). That measurement applied to the retired logical-dump layout.
- **Images that cannot be pulled again are backed up.** The 12h infrastructure job carries
  `/var/backups/images/*.tar`. The tarballs are exported with `k3s ctr images
  export <out.tar> <repo>@sha256:…` from *workload templates*, not from running pods. An export
  from running pods would miss KEDA scale-to-zero workloads. The set holds the S0 MinIO tarball
  plus every private image that could be exported at that time: vcap's `api`, `auth` and frontend
  `web`. Verified 2026-09-28: the run reported 4 tarballs, the snapshot listed them, and 218 MiB
  was stored. These tarballs are historical. The vcap v2, bitvault, and rankstack workloads were
  retired on 2026-10-23.
  - **Historical, 2026-09-28:** `vcap-staging-backend/worker`'s image was **not in the node cache**
    and could not be pulled, so a KEDA scale-up would fail. `bitvaultd`'s manifest was cached, but
    garbage collection had pruned its blobs. Both Deployments are now deleted, so this failure mode
    is gone.
  - **Historical, resolved 2026-09-28.** Upayan refreshed the `gh` token with `write:packages` and
    copied it into the pull Secrets. Results at that time:
    - `vcap-staging-backend/worker`'s image was pulled onto the node.
    - `bitvaultd` pulled successfully. It was not exportable because a layer blob was absent.
    - `argocd-image-updater` reported **`errors=0`** and tracked 23 images. See
      [upgrade-policy.md](upgrade-policy.md) for the current list.
    - `quay.io/minio/minio:RELEASE.2025-04-22` was pushed to
      `ghcr.io/upayanmazumder/mirror/minio`. The three MinIO Deployments ran from it until they were
      retired on 2026-10-23. The mirror image remains published. No current workload in `vcap-dev`,
      `vcap-staging`, or `bitvault` uses it.
- **etcd is offsite now too.** `vps-etcd-snapshot.sh` pushes the snapshot *plus the k3s server token
  and TLS material*, tagged `etcd`. An etcd restore needs the token and TLS material, and nothing
  captured them before. Retention is 14 recent + 12 monthly. First run: 45.4 MiB (6.2 MiB stored).
- **Grafana's sqlite gets a consistent copy.** The registry declared a `sqlite3 .backup` pre-step
  from the day it was written, but the script never ran it. Restic was reading a database that
  Grafana may have been writing to at that moment. The pre-step was implemented on 2026-09-28. A
  missing `sqlite3` is now a hard failure, not a warning.
- **Open item:** R2 bucket-lock tolerance validation. The offsite repository is never pruned, so it
  only grows. Whether a future `restic forget --prune` could run against locked objects is not
  tested. Upayan declined dead-man URLs. Staleness alerting uses the Prometheus textfile
  metrics and `systemctl`/journal status instead. The rankstack Mongo database was empty on
  2026-09-28 (0 documents), so its historical dump was small. The workload is retired now. Its PVC
  is backed up as raw static files.
- **The S0 one-off snapshot still exists** (`/root/pre-migration-2026-09/` on the node, plus the
  copy on Upayan's workstation). It is an independent point-in-time record. It is no longer the
  only backup material.

## Workstation mirror — the copy outside both providers (DR-003, 2026-09-28)

Every other copy of this data lives with the same two providers: the node's restic repository is on
Hetzner, and the offsite copy is in R2 (Cloudflare). The worst case in the DR table is "both
Hetzner and Cloudflare compromised". In that case, the only copy that survives must be somewhere else.

`scripts/pull-backups.sh` copies the repository to a workstation mirror with `restic copy`. Each run
after the first is incremental. The script needs the same password on both sides. It reads the
password from SOPS at run time and never stores it beside the mirror. It copies **all** tags (class A,
class C, etcd, image tarballs), because a class-A-only mirror omits most of what a rebuild needs. To
restrict it on purpose, set `VPS_BACKUP_TAGS=class-A`.

The copy uses `--no-lock` for the repository on the node. A lock there would stay behind if the
connection drops, and it would then block the backup jobs on the node. The script also removes stale
locks from the mirror before each copy.

**Size and cost, measured 2026-09-28.** The node's whole repository (all classes, not one class) is
**383 MB**, so the mirror is of the same order. This matters because `/home` on this workstation is
close to full. The mirror is small enough that this is no reason to wait, and it grows only by the
changes that the node produces. The first copy takes about **20 minutes**. The network *path* sets
that limit, not restic. Measured 2026-09-28: this workstation pulled from the node at ~299 kB/s
(100 MB in 180 s), but it reached Cloudflare at ~1.7 MB/s (25 MB in 14.5 s). So the limit is the
path between the workstation and the node, not the workstation's own capacity. Remember this before
you decide that "the mirror is slow". Later runs copy only new packs. The next run took
**25 seconds**. This difference is the reason to use the timer below instead of a terminal. It is
also why a nightly run is cheap, even though the first copy is not.

**Scheduling it.** Use a systemd *user* timer. The run needs Upayan's age key and `restic` from
`PATH`, so a user unit is the right scope. With `Persistent=true`, a run that was missed while the
machine was off happens at the next login:

```bash
mkdir -p ~/.config/systemd/user
cat > ~/.config/systemd/user/vps-backup-mirror.service <<'EOF'
[Unit]
Description=Mirror the vps restic repository to this workstation

[Service]
Type=oneshot
# A timer has no terminal: without this the first run waits for the `restic init` confirmation and the
# unit appears to hang. `sops` finds the age key in its default location, so no path is configured here.
Environment=VPS_BACKUP_ASSUME_YES=1
ExecStart=%h/dev/upayanmazumder/cluster/scripts/pull-backups.sh
EOF
cat > ~/.config/systemd/user/vps-backup-mirror.timer <<'EOF'
[Unit]
Description=Daily mirror of the vps restic repository

[Timer]
OnCalendar=daily
Persistent=true
RandomizedDelaySec=30m

[Install]
WantedBy=timers.target
EOF
systemctl --user daemon-reload
systemctl --user enable --now vps-backup-mirror.timer
systemctl --user list-timers vps-backup-mirror.timer
```

Two things to know about that unit:

- `ExecStart` points at the local checkout of this repository. The repository is public. If your
  checkout is in another directory, change the path.
- The mirror is a second restic repository with its own key. If the node's repository password is
  ever rotated, the mirror needs the new password too (`restic key add` on the mirror). If it does
  not get it, the script stops working.

## Backup architecture (S4 — live)

Host-level `vps-backup` (Ansible-managed script + systemd timers): **every 30 min for class A**
datasets, daily for class C, 12-hourly for etcd.

1. Per entry in `ansible/files/backup-targets.yaml` (git-tracked registry: namespace, workload,
   engine, class, path):
   - Postgres: `pg_dump -Fc` (+ `pg_dumpall --globals-only`) → the class staging directory. Every
     `postgres` target is a live database, so a logical dump is consistent where a raw file copy is
     not. Class A has `gitorgasm/postgres`. The other `postgres` targets are class C.
   - Mongo: `mongodump --archive --gzip` → the class staging directory. The registry has no Mongo
     target today. The rankstack workload is retired and its PVC is backed up as raw files.
   - `file`: restic reads the exact `path` directly. Each `engine: file` entry in the registry is
     one such path.
   - Grafana and Adhigrahan: `sqlite3 .backup` copy, then the file path.
2. Every 12h: `k3s etcd-snapshot save` + copy of `/var/lib/rancher/k3s/server/{token,tls/}` and
   `/etc/rancher/k3s/`.
3. After every target is prepared, `restic backup` runs with only an `untrusted-class-<X>` tag plus
   the date. The script promotes that exact snapshot to `class-<X>` only if restic exits 0 and
   reports a unique summary snapshot ID. Restic exit 3 can leave a real partial snapshot. That
   snapshot stays untrusted. Class-based restore and retention exclude it, and it does not advance
   the success metric. Missing registry or repository configuration also fails closed. No failure
   cleanup deletes backup history.
   Promotion takes an exclusive repository lock with `--retry-lock 5m`. This lets overlapping
   class A and class C backups, which hold shared locks, finish first. If the bounded wait expires, the
   snapshot stays untrusted and the previous success timestamp does not change. The script does
   not bypass or remove any lock.
   Before the script updates the metric, a successful snapshot lookup must confirm the exact backup
   ID (`id` or `original`), the trusted class tag, and that the untrusted tag is absent.
   Restic 0.16.4 can exit 0 after it fails to save tags. An older trusted snapshot is not proof.
   If the lookup fails or a postcondition is not met, the previous timestamp stays.
   The hourly `restic copy` is unchanged. It copies all tags to the Cloudflare R2 bucket
   `vps-backups`, including untrusted ones. A snapshot in R2 is not, by itself, proof that the
   backup is complete. Class retention does not cover untrusted snapshots. If they accumulate,
   Upayan must review them separately.
   For the disposable test harness with synthetic data, see the
   [role README](../ansible/roles/backup/README.md#disposable-regression-smoke). On 2026-12-12 a
   normal class C run promoted a trusted snapshot with no untrusted tag (see
   `changelog/2026-12.md`). No record shows an offsite copy or a scratch drill of that snapshot.
4. Retention: class A `--keep-within 48h --keep-daily 30 --keep-weekly 12 --keep-monthly 12`.
   Class C `--keep-daily 7` (separate restic tags). `prune` runs weekly.
5. Integrity: `restic check --read-data-subset=10%` every Sunday at 04:00 UTC.
6. Failure detection: script exit status, journal output, and a
   `vps_backup_last_success_timestamp{class="A|C"}` textfile metric → Prometheus alerts if class A
   is > 45 min stale or class C > 26 h stale. No external dead-man service is used.
7. Credential-compromise protection: an R2 bucket-lock rule (e.g. 14 days) on the restic prefix. The
   VM's R2 token is scoped to that bucket only. Offsite retention is disabled, so `prune` does not run
   against R2 today. It is still not validated whether restic's `prune` tolerates failed deletes of
   locked objects. If it does not, drop the lock rule and rely on the workstation mirror (see the
   section above).
8. Restore drills: monthly automated `vps-restore-test` runs for class A and class C. Each run restores
   the latest snapshot of the requested class, validates raw Postgres and Mongo trees, diffs the
   restored file list against the live paths, and removes its scratch namespaces. The import loop
   runs for registry targets with `engine: postgres` or `engine: mongo`. The class A drill imports
   the `gitorgasm/postgres` dump. The class C drill imports each class C `postgres` dump. Each
   import is compared with the live database. The registry has no `mongo` target. See
   [`ansible/roles/backup/templates/vps-restore-test.sh.j2`](../ansible/roles/backup/templates/vps-restore-test.sh.j2).
   There is also a quarterly manual full DR drill on a temporary VM. See the architecture review
   (private, not published) §17 S12.
9. Optional (costs nothing): the workstation mirror. `scripts/pull-backups.sh` copies all tags to
   Upayan's laptop. A daily systemd user timer runs it there (see the section above). It is the only copy that survives a
   simultaneous Cloudflare **and** Hetzner compromise.

**Hetzner's own automated server backups are deliberately NOT enabled.** Upayan decided this on
2026-09-28, because the ~20% server-plan surcharge is over budget. As a result, there is no
whole-VM rollback for a bad OS or k3s upgrade. The only way back is `k3s etcd-snapshot` plus a
rebuild with Ansible (see [`disaster-recovery.md`](disaster-recovery.md)). This decision does not
affect the restic backups to R2. They remain the real, budgeted backup path for the data.

## Related

- [`storage.md`](storage.md): the per-dataset table that this backup policy is based on
- [`disaster-recovery.md`](disaster-recovery.md): RPO/RTO targets per loss scenario
- [`runbooks/restore-postgres.md`](runbooks/restore-postgres.md), [`runbooks/restore-mongo.md`](runbooks/restore-mongo.md), [`runbooks/restore-minio.md`](runbooks/restore-minio.md), [`runbooks/recover-k3s.md`](runbooks/recover-k3s.md), [`runbooks/recover-vm.md`](runbooks/recover-vm.md)
