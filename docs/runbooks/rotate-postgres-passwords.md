# Runbook: rotate a Postgres password

Use this runbook to change the password of a role that an app uses to log in to a live Postgres
database. Rotate one role at a time. Do not add an unrelated change.

> **Not tested on the live cluster.** The commands come from the files in this repository and from
> a read-only check of the live cluster on 2026-12-24. Read each command before you run it. Points
> that are still open are marked **Not confirmed** and are listed at the end.

The general rules for secrets are in [`rotate-secrets.md`](rotate-secrets.md) and
[`../secrets.md`](../secrets.md).

## The live databases

Each `engine: postgres` target in
[`../../ansible/files/backup-targets.yaml`](../../ansible/files/backup-targets.yaml) is a live
database. There are five. `k8s/platform/` runs no Postgres. The retired datasets have no workload.
Do not rotate their Secrets. See [`rotate-secrets.md`](rotate-secrets.md#database-passwords).
`batch-autopsy` is left out because it is removed.

| Namespace | Where Postgres is defined | Where the password is in git | Backup class |
|---|---|---|---|
| `memory-book-backend` | [`k8s/apps/memory-book-backend/postgres.yaml`](../../k8s/apps/memory-book-backend/postgres.yaml) | [`k8s/apps/memory-book-backend/secrets.sops.yaml`](../../k8s/apps/memory-book-backend/secrets.sops.yaml) | C |
| `krikbuzz` | Chart `deploy/helm/krikbuzz` in `Cheetos-gif/krikbuzz`, values in [`k8s/apps/krikbuzz/values/krikbuzz.yaml`](../../k8s/apps/krikbuzz/values/krikbuzz.yaml) | [`k8s/apps/krikbuzz/secrets.sops.yaml`](../../k8s/apps/krikbuzz/secrets.sops.yaml). Tenant-held. Cheetos-gif runs the `sops edit` step in her fork PR. Upayan runs the other steps. | C |
| `mirro` | Chart `deploy/helm/mirro` in `upayanmazumder/mirro` | [`k8s/apps/mirro/secrets.sops.yaml`](../../k8s/apps/mirro/secrets.sops.yaml) | C |
| `recruitment-2026-dev` | Chart `infra/helm/recruitment-2026` in `upayanmazumder-DevLabs/recruitment-2026`, branch `dev` | [`k8s/apps/recruitment-2026-dev/secrets.sops.yaml`](../../k8s/apps/recruitment-2026-dev/secrets.sops.yaml) | C |
| `gitorgasm` | `deploy/argocd` in `upayanmazumder/gitorgasm` | Not in this repository. `deploy/argocd/secrets.sops.yaml` in `upayanmazumder/gitorgasm`. See [`../secrets.md`](../secrets.md). | A |

### Roles and readers

From the live check on 2026-12-24. Every database runs as a StatefulSet with one pod.

| Namespace | Pod | Postgres | Role and database | Keys that hold the password | Workloads that read them |
|---|---|---|---|---|---|
| `memory-book-backend` | `postgres-0` | 16.4 | `memory` (superuser), `memory_book` | `memory-book-postgres` / `POSTGRES_PASSWORD`, and `memory-book-backend-env` / `DATABASE_URL` | StatefulSet `postgres` reads `POSTGRES_PASSWORD`. Deployment `memory-book-backend` (init container `migrate`, container `api`) reads `DATABASE_URL` through `envFrom`. |
| `krikbuzz` | `krikbuzz-postgres-0` | 16.16 | `krikbuzz` (superuser), `krikbuzz` | `krikbuzz-secrets` / `postgres-password` | StatefulSet `krikbuzz-postgres` and Deployment `krikbuzz-server`. The server builds its `DATABASE_URL` from this key when the pod starts. |
| `mirro` | `postgres-0` | 18.7 | `mirro` (superuser), `mirro` | `mirro-secrets` / `POSTGRES_PASSWORD`, and `mirro-secrets` / `MIRRO_DATABASE_URL` | StatefulSet `postgres` reads `POSTGRES_PASSWORD`. Deployments `api` (containers `migrate` and `api`) and `sync` read `MIRRO_DATABASE_URL`. `ai-worker` reads neither. |
| `recruitment-2026-dev` | `recruitment-postgres-0` | 15.20 | `recruitment` (superuser), `recruitment` | `recruitment-backend` / `POSTGRES_PASSWORD` | StatefulSet `recruitment-postgres`, Deployments `recruitment-backend` and `recruitment-calendar-worker`, and CronJob `recruitment-task-reminders` through `envFrom`. |
| `gitorgasm` | `postgres-0` | 18.7 | `gitorgasm` (superuser), `gitorgasm_api`, `gitorgasm_worker`, `gitorgasm_system`, database `gitorgasm` | See [gitorgasm](#gitorgasm) | See [gitorgasm](#gitorgasm) |

The database URLs have these forms:

```text
memory-book-backend  postgres://memory:<password>@postgres.memory-book-backend.svc.cluster.local:5432/memory_book
krikbuzz             postgres://krikbuzz:<password>@krikbuzz-postgres:5432/krikbuzz      (built in the pod)
mirro                postgres://mirro:<password>@postgres:5432/mirro?sslmode=disable
gitorgasm            postgres://<role>:<password>@postgres.gitorgasm.svc:5432/gitorgasm?sslmode=disable
```

To see the readers again, run this read-only command. It prints the names of the environment
variables and the Secret keys that each workload reads. It prints no secret value.

```bash
for ns in memory-book-backend krikbuzz mirro recruitment-2026-dev gitorgasm; do
  echo "== $ns"
  kubectl -n "$ns" get statefulset,deployment,cronjob -o json | jq -r '
    .items[]
    | (.kind + "/" + .metadata.name) as $w
    | (.spec.template.spec // .spec.jobTemplate.spec.template.spec) as $p
    | (($p.initContainers // []) + ($p.containers // []))[]
    | "\($w) \(.name): env=" + ([.env[]? | .name
        + (if .valueFrom.secretKeyRef then "<-secret:\(.valueFrom.secretKeyRef.name)/\(.valueFrom.secretKeyRef.key)"
           elif (.name | test("^(POSTGRES_USER|POSTGRES_DB|PGUSER|PGDATABASE)$")) then "=\(.value)"
           else "" end)] | join(","))
      + " envFrom=" + ([.envFrom[]? | if .secretRef then "secret:\(.secretRef.name)" else "configmap:\(.configMapRef.name)" end] | join(","))'
done
```

### How Postgres checks the password

All five pods have the same `pg_hba.conf`: `trust` for the local socket, `127.0.0.1` and `::1`, and
`scram-sha-256` for every other host. `password_encryption` is `scram-sha-256` everywhere.

- A login over the socket or `localhost` in the pod accepts any password. So the backup script and
  `psql` in the pod keep working while the password changes.
- A login test must use the pod IP or the Service name. A test on `localhost` proves nothing.

## Why a change of the Secret alone does nothing

The Postgres image reads `POSTGRES_PASSWORD` only when it creates the database in an empty data
directory. Each later start finds the data directory and skips this step. So a new value in the
Secret does not change the password in the database. You must change the password in the database
yourself, then change the Secret to match.

## What breaks between two steps

| From | To | What fails | For how long |
|---|---|---|---|
| Step 3, password changed in the database | Step 6, apps restarted | Every new connection from an app, because apps connect over the network and send the old password. Open connections keep working, because Postgres checks the password only when a connection opens. New connections come from a pod start, a connection pool that opens or reopens a connection, the `migrate` containers, and the recruitment CronJob. | The time for the checks, the merge, the sync and the restart. On PR #166 the checks took about 7 minutes, and `ansible` was the slowest. Argo CD syncs within about 3 minutes. If you open the PR and let its checks pass before step 3, only the merge, the sync and the restart are left. **Not measured.** |
| Step 5, Secret synced | Step 6, apps restarted | Running pods still have the old value in their environment. A pod that starts now gets the new value and works. | Until step 6. |
| Step 6 | Step 6 done | Each app restarts. `memory-book-backend` has `maxSurge: 0`, so its API is down while the new pod starts. | Until the pods are Ready again. |

The backups do not break. The backup script runs `pg_dump` over the socket in the database pod, and
the socket uses `trust`. The node time zone is `Etc/UTC`. Class C runs at 00:00 UTC. Class A runs
every 30 minutes, at about :07 and :37.

Do not change the Secret first. If a pod restarts after the merge but before the database change,
it sends the new password and fails.

## Before you start

You need these tools on the laptop: `kubectl` with access to the cluster, `sops` 3.11 or later
(for `SOPS_EDITOR`, and the files were written with 3.13.3), `yq` v4 by Mike Farah, `openssl`,
`kustomize` with ksops as in [`rotate-secrets.md`](rotate-secrets.md), `gh`, and `wl-copy` (Wayland)
or `xclip` (X11).

Set the names for the role you rotate. This example is `memory-book-backend`:

```bash
export NS=memory-book-backend DB_POD=postgres-0 DB_ROLE=memory DB_NAME=memory_book
export APP_DIR=k8s/apps/memory-book-backend
export SECRET_FILE="$APP_DIR/secrets.sops.yaml"
export SECRET_NAME=memory-book-postgres SECRET_KEY=POSTGRES_PASSWORD     # empty if no password key
export URL_SECRET_NAME=memory-book-backend-env URL_KEY=DATABASE_URL      # empty if no URL key
export SECRETS_APP=memory-book-backend
```

The values for the others:

| Namespace | `DB_POD` | `DB_ROLE` / `DB_NAME` | `SECRET_NAME` / `SECRET_KEY` | `URL_SECRET_NAME` / `URL_KEY` | `SECRETS_APP` |
|---|---|---|---|---|---|
| `krikbuzz` | `krikbuzz-postgres-0` | `krikbuzz` / `krikbuzz` | `krikbuzz-secrets` / `postgres-password` | empty | `krikbuzz-secrets` |
| `mirro` | `postgres-0` | `mirro` / `mirro` | `mirro-secrets` / `POSTGRES_PASSWORD` | `mirro-secrets` / `MIRRO_DATABASE_URL` | `mirro-secrets` |
| `recruitment-2026-dev` | `recruitment-postgres-0` | `recruitment` / `recruitment` | `recruitment-backend` / `POSTGRES_PASSWORD` | empty | `recruitment-2026-dev-secrets` |

For `gitorgasm`, see [gitorgasm](#gitorgasm).

## 1. Make the new password

Use letters and digits only. A password in a database URL must be URL-safe. Keep both passwords in
files that only you can read. Never echo them.

```bash
umask 077
export WORK="$(mktemp -d)"                 # mode 0700
export NEWPW_FILE="$WORK/new" OLDPW_FILE="$WORK/old"
openssl rand -hex 32 | tr -d '\n' > "$NEWPW_FILE"     # 64 characters from 0-9 and a-f
```

Keep the old password for the way back. These commands read the file in git and print nothing.
For krikbuzz, the owner key cannot decrypt the file. Cheetos-gif runs these commands and sends you the old password privately. Save it in `$OLDPW_FILE`. Send her the new password from `$NEWPW_FILE` privately.

```bash
# With a password key:
sops decrypt "$SECRET_FILE" \
  | yq 'select(.metadata.name == strenv(SECRET_NAME)) | .stringData[strenv(SECRET_KEY)]' \
  | tr -d '\n' > "$OLDPW_FILE"
# With a URL key only (some gitorgasm roles):
sops decrypt "$SECRET_FILE" \
  | yq 'select(.metadata.name == strenv(URL_SECRET_NAME)) | .stringData[strenv(URL_KEY)] | capture(":(?P<pw>[^:@/]+)@").pw' \
  | tr -d '\n' > "$OLDPW_FILE"

test -s "$OLDPW_FILE" && echo "old password saved"
```

## 2. Take a fresh backup

On the node, as root. Use `vps-backup-classA` for `gitorgasm`.

```bash
systemctl start vps-backup-classC          # Type=oneshot: returns when the run ends
systemctl status vps-backup-classC --no-pager
journalctl -u vps-backup-classC -n 50 --no-pager

set -a; . /etc/vps-backup/env; set +a
export RESTIC_REPOSITORY=/var/backups/restic
restic snapshots --tag class-C --latest 1
```

The newest snapshot must be from this run. If a target failed, the class has no new snapshot. Fix
that before you go on. See [`../backups.md`](../backups.md). If the timer is already running, the
manual run waits up to 5 minutes for it.

## 3. Change the password in the database

Put the new password on the clipboard. Then open `psql` in the database pod. It connects over the
socket as the superuser, so it needs no password.

```bash
wl-copy < "$NEWPW_FILE"                    # or: xclip -selection clipboard < "$NEWPW_FILE"
kubectl -n "$NS" exec -it "$DB_POD" -- sh -c 'exec psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
```

In `psql`, type `\password` and the role, for example `\password memory`. Paste the password at both
prompts. The prompts do not show what you paste. Then type `\q`.

`\password` makes the SCRAM hash of the password in `psql` and sends only the hash to the server.
So the password is not in the server log and not in the statement. The `psql` history keeps only
`\password memory`. Do not use `ALTER ROLE ... PASSWORD '...'`. Postgres writes a failed statement
to its log, and Promtail sends pod logs to Loki.

Clear the clipboard:

```bash
wl-copy --clear                            # or: xclip -selection clipboard < /dev/null
```

If you use a clipboard manager, remove the entry from its history too.

## 4. Change the Secret in git

Make a small editor script outside the repository. `sops edit` runs it on the decrypted temporary
file, so the values never show on the screen.

```bash
cat > "$WORK/set-password" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
yq -i "$YQ_EXPR" "$1"
EOF
chmod 700 "$WORK/set-password"
```

Change the key or keys:

```bash
git fetch origin && git switch -c ops/rotate-postgres-"$NS" origin/main
export NEWPW="$(cat "$NEWPW_FILE")"

PW_EXPR='(select(.metadata.name == strenv(SECRET_NAME)) | .stringData[strenv(SECRET_KEY)]) = strenv(NEWPW)'
URL_EXPR='(select(.metadata.name == strenv(URL_SECRET_NAME)) | .stringData[strenv(URL_KEY)]) |= sub(":[^:@/]+@", ":" + strenv(NEWPW) + "@")'

# Password key and URL key (memory-book-backend, mirro):
YQ_EXPR="$PW_EXPR | $URL_EXPR" SOPS_EDITOR="$WORK/set-password" sops edit "$SECRET_FILE"
# Password key only (krikbuzz, recruitment-2026-dev):
YQ_EXPR="$PW_EXPR" SOPS_EDITOR="$WORK/set-password" sops edit "$SECRET_FILE"
# URL key only (gitorgasm_api, gitorgasm_worker, gitorgasm_system):
YQ_EXPR="$URL_EXPR" SOPS_EDITOR="$WORK/set-password" sops edit "$SECRET_FILE"
```

`URL_EXPR` replaces the text between the `:` after the role and the `@` before the host.

For krikbuzz, Cheetos-gif does all of step 4 in her clone and opens the fork PR. She sets the variables
from "Before you start" and `WORK`, and saves the new password that you sent in `$NEWPW_FILE`. She also
runs the `sops decrypt` and `kustomize build` checks below, because the owner key cannot decrypt the
file. Do this before step 3, so that the PR is ready to merge. Upayan runs the other steps.

Do not use `sops set` for this. It changes only the first YAML document, and the URL of
`memory-book-backend` is in the second document.

Check the result. It prints only `true` or `false`:

```bash
sops decrypt "$SECRET_FILE" | yq '
  (select(.metadata.name == strenv(SECRET_NAME)) | .stringData[strenv(SECRET_KEY)] == strenv(NEWPW)),
  (select(.metadata.name == strenv(URL_SECRET_NAME)) | .stringData[strenv(URL_KEY)] | contains(":" + strenv(NEWPW) + "@"))'
git diff --stat
kustomize build --enable-alpha-plugins --enable-exec "$APP_DIR" > /dev/null && echo "render OK"
```

Every line must be `true`. With one key, you get one line. The diff changes only the changed keys,
`lastmodified` and `mac`. Send the output of `kustomize build` to `/dev/null`, because it prints the
decrypted Secret.

## 5. Commit, merge and wait for the sync

Add an entry to `changelog/YYYY-MM.md` in the same commit. It names the database change of step 3
and the restarts of step 6. See [`../../.claude/skills/changelog/SKILL.md`](../../.claude/skills/changelog/SKILL.md).

```bash
git add "$SECRET_FILE" changelog/
git commit -m "chore: rotated the Postgres password of $DB_ROLE in $NS"
git push -u origin ops/rotate-postgres-"$NS"
gh pr create --fill
```

Merge after all required checks pass. To make the gap shorter, you can do step 4 and open the PR
before step 3. Then merge right after step 3. Do not merge before step 3.

Make Argo CD read the merge. Then check that the live Secret has the new value. The checks print a
hash or a count, not the password.

```bash
kubectl -n argocd annotate app "$SECRETS_APP" argocd.argoproj.io/refresh=hard --overwrite
kubectl -n argocd get app "$SECRETS_APP" \
  -o jsonpath='{.status.sync.status} {.status.sync.revision}{"\n"}'

# Password key: the two hashes must be the same.
kubectl -n "$NS" get secret "$SECRET_NAME" -o json \
  | jq -r --arg k "$SECRET_KEY" '.data[$k]' | base64 -d | sha256sum
sha256sum < "$NEWPW_FILE"

# URL key: must print 1.
kubectl -n "$NS" get secret "$URL_SECRET_NAME" -o json \
  | jq -r --arg k "$URL_KEY" '.data[$k]' | base64 -d \
  | grep -cFf <(printf ':%s@' "$(cat "$NEWPW_FILE")")
```

The Application must be `Synced` at the merge commit.

## 6. Restart the apps

`rollout restart` is a permitted break-glass operation. You do not need to restart the database
pod. The server ignores `POSTGRES_PASSWORD` after the first start, and the socket in the pod uses
`trust`.

```bash
kubectl -n "$NS" rollout restart deploy/<name>
kubectl -n "$NS" rollout status deploy/<name>
```

| Namespace | Deployments to restart |
|---|---|
| `memory-book-backend` | `memory-book-backend` |
| `krikbuzz` | `krikbuzz-server` |
| `mirro` | `api` and `sync` |
| `recruitment-2026-dev` | `recruitment-backend` and `recruitment-calendar-worker` |

A CronJob, such as `recruitment-task-reminders`, reads the new value at its next run.

## 7. Check the result

Test both passwords over the pod IP. `localhost` in the pod accepts any password, so a test there
proves nothing. `psql` reads each password from the file on standard input, so it is not in a
command line or in the shell history.

```bash
POD_IP="$(kubectl -n "$NS" get pod "$DB_POD" -o jsonpath='{.status.podIP}')"
for f in "$NEWPW_FILE" "$OLDPW_FILE"; do
  kubectl -n "$NS" exec -i "$DB_POD" -- sh -c \
    'PGPASSWORD="$(cat)" psql -h "$1" -U "$2" -d "$3" -tAc "select 1"' sh "$POD_IP" "$DB_ROLE" "$DB_NAME" < "$f"
done
```

The new password prints `1`. The old password prints `password authentication failed`.

Then check the apps and the logs:

```bash
kubectl -n "$NS" get pods
kubectl -n "$NS" logs "$DB_POD" --since=15m | grep -c 'password authentication failed'
kubectl -n "$NS" logs deploy/<name> --since=15m | grep -ci 'password'
```

All pods must be Ready, with no new restarts. The database log may show the one failure from the
old password test, and no more. Read any app log line that has `password`.

Run step 2 again. The new backup proves that the dump still works.

After the checks, add a second changelog entry with the result in a new PR. Past entries do not
change.

## gitorgasm

The Postgres manifests and both Secrets are in `upayanmazumder/gitorgasm`. Do steps 4 and 5 there,
with a pull request to its protected `main`. A merge there deploys. Log the database change and the
restarts in this repository's changelog with a separate PR. Use `vps-backup-classA` in step 2.

From the live check on 2026-12-24:

| Role | Keys that hold the password | Read by | Restart after the change |
|---|---|---|---|
| `gitorgasm` (superuser) | `gitorgasm-postgres` / `POSTGRES_PASSWORD`, and `gitorgasm-core` / `DATABASE_URL` | StatefulSet `postgres` reads `POSTGRES_PASSWORD`. The init container `migrate` of Deployment `api` reads `DATABASE_URL`. | `api` |
| `gitorgasm_api` | `gitorgasm-core` / `API_DATABASE_URL` | `api`, and the `userlist` init container of `pgbouncer` | `pgbouncer` first, then `api` |
| `gitorgasm_worker` | `gitorgasm-core` / `WORKER_DATABASE_URL` | `worker` | `worker` |
| `gitorgasm_system` | `gitorgasm-core` / `SYSTEM_DATABASE_URL` | `api` and `worker`, through `envFrom` | `api` and `worker` |

Set the variables in the same way. Example for `gitorgasm_api`:

```bash
export NS=gitorgasm DB_POD=postgres-0 DB_ROLE=gitorgasm_api DB_NAME=gitorgasm
export SECRET_FILE=deploy/argocd/secrets.sops.yaml    # in the gitorgasm repository
export SECRET_NAME= SECRET_KEY=
export URL_SECRET_NAME=gitorgasm-core URL_KEY=API_DATABASE_URL
export SECRETS_APP=gitorgasm APP_DIR=deploy/argocd
```

In step 3, `psql` connects as `gitorgasm`. Type `\password gitorgasm_api`. A superuser can set the
password of another role. Both Secrets are in `deploy/argocd/secrets.sops.yaml`, as two YAML documents.
For the render check in step 4, use `APP_DIR=deploy/argocd`. `make manifests` in that repository
renders with placeholder values, so it does not test the encrypted file.

## Go back

| Where it failed | What to do |
|---|---|
| Step 3 | Nothing changed if `psql` printed an error. Stop. |
| After step 3, before the merge | Set the old password with `\password`, as in step 3, with `wl-copy < "$OLDPW_FILE"`. Close the PR. |
| After the merge | First check step 5 and the logs of step 7. To go back, set the old password with `\password`. Then open a PR with `git revert <commit>`, merge it, and do steps 5 and 6 again. The apps fail for new connections until step 6 is done. |
| Neither password works | The socket in the pod uses `trust`. Open `psql` as in step 3 and set the password again. If that fails too, restore from the backup of step 2. See [`restore-postgres.md`](restore-postgres.md). |

## Clean up

```bash
unset NEWPW YQ_EXPR PW_EXPR URL_EXPR
rm -rf "$WORK"
wl-copy --clear                            # or: xclip -selection clipboard < /dev/null
```

## Not confirmed

The length of the gap between step 3 and step 6. It is not measured.

## Related

- [`rotate-secrets.md`](rotate-secrets.md): the general rotation steps.
- [`restore-postgres.md`](restore-postgres.md): restore a database.
- [`../backups.md`](../backups.md): backup classes and the restore drill.
- [`../secrets.md`](../secrets.md): SOPS rules and the Secret inventory.
