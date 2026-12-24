# k3s role

**Cutover applied 2026-09-28** (see `changelog/2026-09.md`) — the systemd drop-in
(`/etc/systemd/system/k3s.service.d/tailscale.conf`) is gone; k3s now runs from
`/etc/rancher/k3s/config.yaml` with the identical flags plus the new
`kubelet-arg` image-GC thresholds (75%/60%). Verified: node stayed `Ready` through the restart,
all 28 ArgoCD Applications' Sync/Health status identical before/after, `kubectl get --raw
/api/v1/nodes/vps/proxy/configz` confirms the new kubelet thresholds took effect, tailscale0
interface/IP unchanged, `https://argocd.upayan.dev/` still `200`.

On a host that already has `/etc/rancher/k3s/config.yaml` (the live node) this role still renders
`config.yaml.pending` first and never restarts k3s automatically — the steps below are kept for the
next time this role's rendered config changes and needs re-applying. On a **fresh** host, where
there is no config to protect, it renders `config.yaml` directly and before the installer runs,
because k3s's first start reads it (P4-02).

```bash
# 1. Snapshot first
ssh vps "mkdir -p /root/pre-k3s-config-cutover && k3s etcd-snapshot save --name pre-k3s-config-cutover --dir /root/pre-k3s-config-cutover"

# 2. Diff and review
ssh vps "diff -u /etc/rancher/k3s/config.yaml /etc/rancher/k3s/config.yaml.pending 2>&1 || true"

# 3. Apply (maintenance window — this restarts the control plane)
ssh vps '
  set -e
  mv /etc/rancher/k3s/config.yaml.pending /etc/rancher/k3s/config.yaml
  rm -f /etc/systemd/system/k3s.service.d/tailscale.conf
  systemctl daemon-reload
  systemctl restart k3s
'

# 4. Validate
kubectl get nodes
kubectl get applications -n argocd -o wide   # compare against the pre-cutover snapshot
```

Rollback: restore `/etc/systemd/system/k3s.service.d/tailscale.conf`, remove
`/etc/rancher/k3s/config.yaml`, `systemctl daemon-reload && systemctl restart k3s`; if that doesn't
recover, restore the etcd snapshot from step 1 per `../../docs/runbooks/recover-k3s.md`.

## Flannel repair

`flannel.1` uses `tailscale0` as its lower device.
A tailscaled restart deletes `tailscale0`, and the kernel deletes `flannel.1` with it.
Flannel does not create the device again until k3s restarts.
On vps this lasted from 2026-12-14 to the planned restart before the `serenade` join.

With `k3s_flannel_repair_enabled: true`, the role installs:

- `/usr/local/sbin/k3s-flannel-repair` (from `files/`), with the rules in its header.
- `k3s-flannel-repair.service` (oneshot) and `k3s-flannel-repair.timer` (15 min after boot, then every 5 min).
- `tailscaled.service.d/50-k3s-flannel-repair.conf`, which queues the check on every tailscaled start.

The script restarts k3s only when all of these are true:

- k3s is active and became active more than 5 min ago.
- `tailscale0` is up with an IPv4 address.
- `flannel.1` is still missing 30 s later.
- The last repair restart was more than 30 min ago, and fewer than 3 ran in 24 h.
- The etcd snapshot `pre-flannel-repair` succeeded.

Nothing binds k3s to tailscaled. A tailscaled stop never stops k3s.
The role refuses to enable the timer while `flannel.1` is missing, unless
`k3s_flannel_repair_allow_first_restart=true`.
Read the actions with `journalctl -u k3s-flannel-repair`.
Turn it off with `k3s_flannel_repair_enabled: false` and a role run.
