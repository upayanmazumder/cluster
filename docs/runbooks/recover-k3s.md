# Runbook: recover k3s / etcd from a snapshot

Use this runbook when the k3s control plane or the embedded etcd is corrupted, but the VM and its
disk are intact. If the whole VM is lost, see [`recover-vm.md`](recover-vm.md) instead.

## Preconditions

- An etcd snapshot exists. As of 2026-09-28, the snapshots are automatic. On the node,
  `vps-etcd-snapshot.timer` runs every 12h (script `/usr/local/sbin/vps-etcd-snapshot.sh`). It
  writes to `/var/backups/etcd` and pushes the same set to the restic repository under
  `--tag etcd`. Since 2026-09-29, the hourly `vps-backup-offsite.timer` copies every tag, `etcd`
  included, to the **Cloudflare R2** repository `vps-backups`. So the recovery source is R2, not
  the node. That is why you can also use this runbook after a full rebuild. The node still prunes
  its own `on-demand-*` snapshots after 7 days (P4-07). R2 keeps the restic copies.
- The k3s server token and TLS material from **the same point in time** are also available. If
  you restore etcd without the matching `/var/lib/rancher/k3s/server/{token,tls/}`, the node and
  certificate identity become inconsistent. The automated job captures them **in the same restic
  snapshot** as the etcd dump. So one snapshot always gives a matched set. The S0 bundle also
  captured both together (`/root/pre-migration-2026-09/etcd/pre-arch-vps-<timestamp>` +
  `/root/pre-migration-2026-09/k3s-server-secrets/`). It remains a valid fallback.
- **The node must be named `vps`.** Every PV in the cluster has `nodeAffinity: vps`. On a node
  with any other name, all PVs stay `Pending` and nothing schedules. The DR drill names its
  throwaway server `vps-rebuild` for this reason, but only as a *drill* name. Do not reuse that
  name for a recovery (P4-05). Check the name with `kubectl get nodes`. If the name drifted, rename
  the node before you restore.
- k3s is stopped on the node.

### Getting the newest matched set

R2 is now the source of truth, because the node-local repository does not survive the loss of the
host. The repository coordinates and keys are in `/etc/vps-backup/r2.env`. The repository password
is in `/etc/vps-backup/env`. Both files have mode 0600 on the node:

```bash
# On the node, as root.
set -a; . /etc/vps-backup/env; . /etc/vps-backup/r2.env; set +a

restic snapshots --tag etcd                       # newest is what you want
restic restore latest --tag etcd --target /var/tmp/etcd-restore
# /var/tmp/etcd-restore/var/backups/etcd/                       <- snapshot file
# /var/tmp/etcd-restore/var/lib/rancher/k3s/server/{token,tls}  <- the matching identity material
```

`r2.env` supplies `RESTIC_REPOSITORY` (the R2 URL) and the S3 keys. `/etc/vps-backup/env` supplies
`RESTIC_PASSWORD`. You must source both files. If you source only one, restic either points at the
node-local repository or has no password.

If you must work only from the node without R2 (for example, in a control-plane-only incident where
the data you need is still local), set the local repository explicitly:

```bash
set -a; . /etc/vps-backup/env; set +a
export RESTIC_REPOSITORY=/var/backups/restic
restic restore latest --tag etcd --target /var/tmp/etcd-restore

# Newest local snapshot without restic, if that is all you need:
ls -t /var/backups/etcd/on-demand-* | head -1
```

## Procedure

```bash
ssh vps
systemctl stop k3s

# If token/tls need restoring too (e.g. after a full server rebuild — see recover-vm.md):
# cp -r <backup>/k3s-server-secrets/tls /var/lib/rancher/k3s/server/
# cp <backup>/k3s-server-secrets/token /var/lib/rancher/k3s/server/

k3s server \
  --cluster-reset \
  --cluster-reset-restore-path=<path-to-snapshot-file>

# k3s exits after the reset; start it normally
systemctl start k3s
```

## Validation

```bash
kubectl get nodes                          # 'vps', Ready — any other name means every PV is Pending
kubectl get applications -n argocd -o wide # ArgoCD apps reconcile back to git state
kubectl get pv | grep -v Bound             # should be empty — nodeAffinity 'vps' must be satisfied
kubectl get pods -A | grep -v Running      # should shrink back to the pre-incident baseline
```

Git is the source of truth for the desired state. So when the apiserver is back, ArgoCD's
`selfHeal` will reconcile most Kubernetes objects back to the committed state. The etcd snapshot
mainly needs to be recent enough to keep the cluster identity (node registration, the CA and
certificate chain, and Secrets that are not yet in git, per [`../secrets.md`](../secrets.md)). It
also needs to keep any live-only objects that the review flagged as unmanaged (see
[`../architecture.md`](../architecture.md)).

## Rollback

The restore destroys the current (broken) etcd state. If the restore makes things worse, the only
rollback is *another* snapshot from before you started. If the current state has any value left,
take a fresh `k3s etcd-snapshot save` immediately before you start the restore.

## When this hasn't been tested

This procedure was never run end to end. The implementation brief of the architecture programme
puts `--cluster-reset` explicitly on its "never run without owner confirmation" list. Outside a
real incident, get sign-off from Upayan before you run it.
