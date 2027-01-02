# backup role

Deploys the host-level backup scripts, the target registry, and eight systemd timers. It installs
`restic`, `jq`, `yq`, and `sqlite3`. It renders `/etc/vps-backup/env` (mode 0600, `no_log`) from
SOPS-encrypted group vars.

The role does **not** run `restic init` and does **not** enable or start any timer. Both are separate
operator steps.

## What runs on `vps`

| Unit | Schedule | Purpose |
| --- | --- | --- |
| `vps-backup-classA.timer` | every 30 min | class-A dump or raw file backup |
| `vps-backup-classC.timer` | daily | class-C raw file backup |
| `vps-etcd-snapshot.timer` | every 12 h | etcd snapshot, k3s token, TLS, `/etc/rancher/k3s` |
| `vps-backup-offsite.timer` | hourly | `restic copy` of every tag to R2 |
| `vps-backup-prune.timer` | Monday 03:00 UTC | retention on the local repository |
| `vps-restic-check.timer` | Sunday 04:00 UTC | `restic check --read-data-subset=10%` |
| `vps-restore-test.timer` | 1st at 05:00 UTC | class-A restore drill |
| `vps-restore-test-c.timer` | 15th at 06:00 UTC | class-C restore drill |

The local repository is `/var/backups/restic`. The offsite repository is Cloudflare R2 bucket
`vps-backups`. As of 2026-10-23 all eight timers are enabled. The offsite copy is live. Its metric
file `vps_backup_offsite.prom` receives `vps_backup_offsite_last_success_timestamp` after each
successful copy.

Class A holds two targets: `vcap-staging` (raw `file`) and `gitorgasm` Postgres (logical dump).
The vcap v1 Postgres raw directory, the vcap v1 app-data directory, and the final dump directory
are class C `file` targets. vcap v1 was retired on 2026-10-27. It is no longer a logical `postgres`
dump. Every retired Postgres and Mongo dataset is a raw `file` target because no server runs on it.
Read `files/backup-targets.yaml` for the exact target list and sizes. Class C includes the 509 MB rankstack tree.

Each run clears its class staging tree before it dumps. It holds a per-class lock for the whole run.
A target removed from the registry therefore stops entering new snapshots.

Publication is fail-closed. The scripts load and validate the registry once; missing, malformed,
unsupported or empty class configurations fail. Dump/copy/SQLite failures retain per-target
diagnostics but prevent the entire class snapshot from being published. An unset or inaccessible
repository is not a successful backup and cannot advance the class success timestamp.

Restic initially receives only `untrusted-class-A` or `untrusted-class-C` and the date tag.
Only exit 0 plus a unique JSON summary snapshot ID permits `restic tag` to add the trusted
`class-A`/`class-C` tag and remove the untrusted tag from that exact snapshot. Restic exit 3 can
create a partial snapshot; it stays untrusted and the success metric remains unchanged. A crash
before promotion also leaves the snapshot untrusted. No failure cleanup deletes backup history.
Promotion uses `restic --retry-lock 5m tag`: tagging needs an exclusive repository lock, while
class A and C backups legitimately overlap under shared Restic locks and separate staging locks.
It waits at most five minutes to acquire that lock. A timeout still leaves the exact completed
snapshot untrusted and preserves the old success metric; no live lock is removed or bypassed.
Before advancing the success metric, a fresh snapshot lookup must confirm the trusted tag,
absence of the untrusted tag, and the exact completed backup ID through `id` or `original`.
Restic 0.16.4 can return exit 0 despite a tag-write failure; command success alone is not proof.
An older trusted snapshot cannot satisfy this check. Failed lookup/verification retains the old metric.
Existing class-based restore and retention selectors do not select these untrusted snapshots.
The unchanged hourly offsite copy still copies every tag, including untrusted ones; offsite
presence alone does not make a snapshot complete. Untrusted snapshots are not automatically
pruned by class retention and may need separately reviewed operator attention.

`vps-restore-test.sh` creates a scratch pod for class A on the 1st. It creates one for class C on the
15th. The two runs must not overlap. Each run takes the drill lock
`/var/lock/vps-restore-test.lock`.

## Run the playbook

Run from `ansible/`. `ansible/ansible.cfg` enables the `community.sops` vars plugin. Ansible reads a
cwd `ansible.cfg` only. From the repository root the SOPS values stay encrypted. On 2026-09-28 that
wrote `ENC[AES256_GCM,…]` as the restic password and broke class-A backups. The role now asserts
against it, but the correct invocation is:

```bash
cd ansible && ansible-playbook site.yml --limit vps
```

On an existing host, registry publication is gated before the active file is replaced.
Every added or changed database target must have a Running pod and complete real logical dumps;
added file targets must exist, including any named non-empty SQLite source. Failure leaves the
active registry unchanged and reports the unavailable targets, including under `--check`.
Existing targets are not re-probed during publication; backup runs still fail closed for them.
A first installation can publish its complete registry before workloads exist because no active
coverage is being replaced; do not enable its timers until all targets are ready.

For recruitment activation, run only `--tags data_volume` before the first sync. After its
database is Ready, run `--tags backup` to publish the targets, then verify a successful class-C
backup. A full `site.yml` run before activation stops at this guard, before `data_volume` runs.

## Gated step: `restic init`

The local repository was initialised on 2026-09-28. Do not initialise it again. `restic init` refuses
a non-empty repository. That refusal is the expected result on a host that already has data.

On a new host, confirm the repository path is empty before `restic init`. Run the command only after
an explicit check:

```bash
ssh vps "install -d -m 700 /var/backups/restic"
ssh vps 'set -a; . /etc/vps-backup/env; set +a; \
  RESTIC_REPOSITORY=/var/backups/restic restic init'
```

The R2 repository was initialised in the same way on 2026-09-29.

## Enable the timers

All eight are enabled on the current host. To enable them on a rebuilt host:

```bash
ssh vps 'systemctl enable --now \
  vps-backup-classA.timer vps-backup-classC.timer \
  vps-etcd-snapshot.timer vps-backup-offsite.timer \
  vps-backup-prune.timer vps-restic-check.timer \
  vps-restore-test.timer vps-restore-test-c.timer'
```

Do not omit `vps-backup-prune.timer`. Without it the local repository grows without bound.

## Offsite credentials

The R2 endpoint and S3 key pair are host-local in `/etc/vps-backup/r2.env`, mode 0600. They are not
in git and not in SOPS. The unit loads the file with `EnvironmentFile=`. The key is scoped to the
`vps-backups` bucket with Object Read & Write. Do not use the Terraform state token.

The script is a no-op when `RESTIC_REPOSITORY` is absent. On the current host the file exists and the
hourly copy runs. The script sets `RESTIC_FROM_REPOSITORY` and `RESTIC_FROM_PASSWORD` from the local
repository. It writes its metric only after a successful copy. Missing data therefore raises the
`vps-backup-offsite-stale` alert, which is correct for a host with no offsite copy.

`RESTIC_OFFSITE_PASSWORD` in `r2.env` is optional. If set, the R2 repository must have that key. The
default is the local repository password. A password rotation on the local repository must also be
applied to R2 or the copy stops.

The offsite repository is never pruned. Retention runs on the local repository only. R2 bucket-lock
rules are intended to make deletion impossible. The offsite repository grows monotonically.

## Restore drill behavior

`vps-restore-test.sh [A|C]` defaults to class A. Each run:

1. Restores the newest `class-<X>` snapshot into a scratch directory. A non-zero restic restore
   result stops the drill before any scratch Kubernetes operation, even if some files were restored.
2. Requires every configured `postgres` target's non-empty dump and globals file, the dump's
   `PGDMP` magic, and the globals file's `pg_dumpall` completion marker before scratch imports.
   Missing or partial Gitorgasm artifacts cannot be masked by valid unrelated raw targets.
   The archive must also pass `pg_restore --list` before import. The drill imports the dump
   into a scratch database and compares its table list and row counts with the live database.
   Class A has one such target. Class C has none, so its import loop does nothing.
   The drill also applies the globals file to the scratch server only, never to production. It
   removes every `PASSWORD` clause and every `GRANTED BY` clause from its copy first, so no
   production hash reaches the scratch pod. It creates the roles, gives each login role a random
   scratch password, and runs `pg_restore --exit-on-error` with owners and privileges. Any restore
   error fails the drill. No error is tolerated. A production role named `drill` fails the drill,
   because that is the scratch superuser. It then compares production and scratch: roles
   (login, superuser, bypassrls, inherit, create, replication, connection limit and memberships),
   row-level security flags and owner of each table, policies (command, roles, `USING` and
   `WITH CHECK`), effective table and schema grants, column grants, functions and procedures
   outside system schemas and extensions (owner, `SECURITY DEFINER`, volatility, `proconfig` and
   the roles that may `EXECUTE`; never the body), and sequence privileges. It reports the number and the names of
   differences, never an expression or a secret. Last, every login role must connect to the
   restored database with its scratch password and run `select 1`. A wrong password must fail
   first, otherwise the proof is void. The scratch superuser password is random, and a
   `deny-all` NetworkPolicy (no ingress, no egress) is applied to the scratch namespace before any
   scratch Pod; if it cannot be created, the drill fails. The grantor of a role membership and database-level
   settings and grants are not compared.
3. Requires each configured `mongo` archive to be non-empty before any scratch import, then checks
   collections and document counts. The registry has no `mongo` target today, so this loop does
   nothing.
   Both engines require successful live and scratch count queries before comparison. The shared
   count parser rejects malformed, negative or duplicate records instead of skipping them; a
   query/parser/comparison failure fails the drill and preserves its existing per-class timestamp.
   Empty query output is accepted only after a successful query (an actually empty database).
4. For each `file` target, validates raw database trees where present. It treats a directory that
   holds `PG_VERSION` as a cluster root only when a sibling `global/` directory exists. The
   `PG_VERSION` file must record version 16. The `global/pg_control` file must not be empty. At
   least one entry must exist under `base/`. A nested `base/<oid>/PG_VERSION` file is not a cluster
   root and does not fail the check. It treats a `WiredTiger` file as a Mongo tree when the file is
   not empty and a sibling `journal/` directory exists.
5. Requires every registered `file` target path to exist in the restored snapshot. A missing path is
   a failure, not a skip.
6. Diffs the restored file list against the live directories for each `file` target.
7. Removes its scratch namespace and writes the per-class metric
   `vps_restore_test_last_success_timestamp{class="A"|"C"}` only on success. The same file holds
   `vps_restore_test_duration_seconds`. The run prints the elapsed time of each workload next to
   its result. A slow drill is not a failed drill: time never decides the result.

Only the supported `postgres`, `mongo` and `file` engines are accepted. Unsupported engines fail
registry validation rather than counting as a successful drill with uncovered targets.

The class label is load-bearing. Without it a class-C run would satisfy the class-A staleness alert.
The pre-DR-004 unlabelled metric file is removed on a class-A run only.

The Mongo check does not replay an archive oplog. It tests the dumped data against a standalone
scratch instance. The production instance was a replica-set member. Replaying oplog entries on a
standalone instance would test a path production never uses.

## Disposable regression smoke

Run as a non-root Linux user with Docker access, Python/Jinja2, ansible-core (`ansible-playbook`),
restic, mikefarah yq v4, jq and sqlite3 installed:

```bash
python3 scripts/check-backup-behavior.py
# Optional installed binary or cached image override:
RESTIC_BIN=/path/to/restic POSTGRES_IMAGE=postgres:18.7-alpine python3 scripts/check-backup-behavior.py
```

Run from the repository root. CI runs this harness in the Ansible validation job. It renders the
real templates with synthetic paths, runs real restic backups/restores and Docker PostgreSQL
dumps/imports/count queries, and adapts only fixture Kubernetes metadata/transport to Docker.
It checks successful backup/drill metrics, a restore of row-level security policies, grants,
roles and logins with one failing case each for a missing role, policy, table grant, column grant and
`EXECUTE` grant, target/copy/registry/repository failures, a real restic
exit-3 partial snapshot, missing/empty/truncated artifacts, a real restic restore read failure,
and SQLite/file backup behavior. Real PostgreSQL division-by-zero views exercise live-only,
scratch-only and both-side count failures; a newline identifier exercises malformed count output.
Concurrent real Restic stdin backups hold shared locks while promotion waits: releasing the lock
must promote the exact completed snapshot, while expiry must leave it untrusted without advancing
the metric. No live Kubernetes context or host credentials are used.
The registry-publication cases run the real Ansible tasks against temporary paths: unavailable
pods and failed dumps preserve an active registry byte-for-byte, including in check mode;
successful real PostgreSQL dumps permit complete publication. Initial publication remains inert.
A real snapshots-directory write denial exercises Restic's exit-0 tag failure while an older trusted
snapshot exists; neither that older snapshot nor the new untrusted snapshot can advance the metric.
`RESTIC_BIN` accepts an absolute path or a name resolved through `PATH` before fixture adapters are added.
All fixtures, repositories and containers are disposable; corruption tests touch only those fixtures.
The real unreadable-file test deliberately requires a non-root user rather than skipping coverage.

`backup_lock_dir` and `backup_restore_test_workdir` are optional render-time path overrides for
isolation; defaults remain `/var/lock` and `/var/tmp`. `backup_restic_promotion_retry_lock` overrides
only the bounded promotion lock wait (default `5m`; the regression timeout uses `2s`).
The scratch namespace remains `restore-test`
for class A and `restore-test-c` for class C. Locks and successful/error cleanup remain in use;
preflight failures clean only local scratch files and never delete a scratch namespace they did not use.

Runtime proof for this change is pending the PR checks and a subsequent authorized complete
local/offsite snapshot and scratch-drill run. Repository changes do not establish production backup
freshness or recoverability.

## Known gaps

- R2 bucket-lock tolerance is unvalidated. The offsite repository is never pruned, so the question is
  whether a future `restic forget --prune` could run against locked objects. It remains open.
- `meghmitra-data-pvc` has no host path. It has no recoverable content and no backup target. See
  [`docs/storage.md`](../../../docs/storage.md).
- Prometheus and Loki are not backed up. They are disposable monitoring data.
- Healthchecks.io dead-man URLs were declined by the owner on 2026-09-28. Alerting uses the
  node-exporter textfile metrics plus `systemctl` and journal output.
- The offsite repository only grows. This is deliberate until bucket-lock behavior is tested.

## Historical validation

Measurements below are historical. They describe the retired logical-dump layout, not the current
raw file targets.

- **2026-09-28, check then apply:** `ok=21 changed=12 failed=0`. Before the run, two vcap paths
  pointed at a missing directory, the Grafana SQLite pre-copy was claimed but absent, and
  `RESTIC_REPOSITORY` was assigned but not exported.
- **2026-09-28, restore test:** `restic restore latest` produced 187 files and 20.4 MiB. The
  meghmitra dump listed 100 TOC entries with the real schema.
- **2026-09-28, drill import:** class-A dumps imported into scratch databases and matched table
  counts (vcap-staging 57, meghmitra 17).
- **2026-09-28, first full run:** check, drill, and etcd push exited 0. `restic check` verified 5
  snapshots and read 10% of pack data. The etcd push stored 45.4 MiB, 6.2 MiB on disk.
- **2026-09-28, drill bug:** the first drill called `kubectl exec "$ns/$name"` without `-n`. Every
  exec failed with stderr suppressed. The fix is `kubectl exec -n "$ns" "$name"`. Do not reintroduce
  the silent-stderr pattern.
- **2026-09-29, offsite:** the R2 copy was enabled. The first copy completed. Since then the hourly
  timer has copied every tag.

The current drills were rewritten on 2026-10-23 for raw static data and the then-live `vcap-v1` Postgres
target. That target was retired on 2026-10-27. They are deployed with this role revision. Their next scheduled runs are 2026-11-01 (class A)
and 2026-11-15 (class C).
