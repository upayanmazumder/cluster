# Maintenance

The full detail is in the architecture review (private, not published): §2.3 (host state) and §8
(ownership model).

## Before you touch anything

Read [`../.claude/CLAUDE.md`](../.claude/CLAUDE.md) and [`../AGENTS.md`](../AGENTS.md) first. This
page does not repeat their hard rules. In short:

- Changes that affect the cluster go through git, not break-glass `kubectl`. The exception is
  the small permitted set that both docs list.
- Every change (git or break-glass) gets a `changelog/` entry.
- For this architecture programme only: nothing marked ⚠️ in the architecture review (private, not
  published) §17 runs without explicit confirmation first.

## Ownership model

Each layer has one owner. Ansible owns the host (this repo's `ansible/`). Terraform owns the
provider layer (in the `cluster` checkout, `cluster/terraform/`). k3s owns the runtime. ArgoCD owns
the Kubernetes objects.

| Layer | Tool | Owns | Must never own |
|---|---|---|---|
| Provider | Terraform (`cluster/terraform/`) | hcloud server (imported, `prevent_destroy`), primary IPs, firewall, `vps-data` volume, server backup flag, SSH keys; Cloudflare DNS records (zero-diff import only), zone SSL/HTTPS settings, R2 buckets, Access apps/policies | anything inside the VM or Kubernetes |
| First boot (new VMs only) | cloud-init (rendered by Terraform) | admin user + SSH key + python3 + tailnet join | ongoing config |
| Host | Ansible (`ansible/`) | packages, sshd, unattended-upgrades, journald/atop limits, volume mount, Tailscale, k3s install/config, kubelet GC thresholds, restic + backup timers | Kubernetes objects |
| Runtime | k3s | control plane, CoreDNS, bundled Traefik chart, local-path provisioner, ServiceLB | — |
| Kubernetes | ArgoCD (`k8s/`) | every Kubernetes object except the bootstrap set below | host, provider |
| Bootstrap (manual, documented) | `kubectl` once | ArgoCD install, `argocd/sops-age` Secret, root Application | — |
| App repos | their owners | chart templates of multi-source apps, and the `upayan-api` manifests and digest pins | secrets (values with secrets stay in this repo, encrypted) |

**Hard rule**: two layers never own the same resource. Before you add something, check which
layer already owns the state next to it. Then choose where it goes.

The Hetzner Cloud Firewall is the only packet filter that this repo's tooling
manages. Ansible adds no `ufw` or `nftables` rules.

## Routine tasks / disk hygiene

This table is a snapshot of the host state from the 2026-09-27 review. Check it against the live
host before you act:

| Item | State | Target |
|---|---|---|
| Root disk `/` | 75G, ~73% used | < 60% (S8 moves the biggest movable data off) |
| containerd images | ~30 GB (65 images) | kubelet image-gc-high/low thresholds 75%/60% (S3) |
| journald | 4.1 GB | `SystemMaxUse=500M` (S3) |
| atop | 1.1 GB | 7-day retention (S3) |
| etcd DB | 523 MB dir | unchanged; snapshots go offsite at S4 |
| Prometheus TSDB | 3.3 GB | `--storage.tsdb.retention.size=4GB` cap (S9) |
| Loki chunks | 5.2 GB, retention unenforced | 7-day compactor retention (S9) |

## Related

- [`upgrade-policy.md`](upgrade-policy.md): target cadence for OS, k3s, ArgoCD and chart upgrades
- [`architecture.md`](architecture.md): how the layers above fit together
- [`../changelog/`](../changelog/): log every change here, with no exceptions
