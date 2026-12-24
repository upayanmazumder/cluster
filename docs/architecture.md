# Architecture

The full detail is in §1 (current) and §7 (target) of the architecture review (private, not published).
This page summarizes both. It also tracks which parts of the target are already true after S0.

## Historical state (2026-09-27, before S2 — superseded)

> **This block records what the cluster looked like when the review was written.** Do not use it as
> the current state. For the current state, read the "What's now live" section at the end of
> this page, and also [`storage.md`](storage.md), [`backups.md`](backups.md) and [`certificates.md`](certificates.md).

```
Cloudflare (DNS + proxy, every *.upayan.dev record orange-clouded; codechefvit.com zone separate)
   │  HTTPS (origin presents Cloudflare Origin CA cert *.upayan.dev, exp 2027-09-28)
   ▼
Hetzner cx33 "vps" fsn1 — 138.201.157.147 / 2a01:4f8:c012:957::/64
   NO Hetzner Cloud Firewall · host iptables INPUT policy ACCEPT · ufw inactive · no fail2ban
   Ubuntu 24.04.5, kernel 6.8.0-142, unattended-upgrades on, Tailscale 100.96.250.81
   k3s v1.34.4+k3s1, embedded etcd (cluster-init leftover from 2-node era),
       flags: --node-ip=138.201.157.147 --node-external-ip=100.96.250.81 --flannel-iface=tailscale0
   ├─ k3s bundled: Traefik (HelmChart 38.0.2, patched by HelmChartConfig from git), CoreDNS,
   │  local-path provisioner, metrics-server, ServiceLB
   ├─ ArgoCD v2.14.11 self-managed, app-of-apps "root" → k8s/argocd/ (30 Applications)
   ├─ Platform: cert-manager (since removed, 2026-09-28), KEDA + http add-on, argocd-image-updater, hcloud-csi (manual sync),
   │  priority-classes, monitoring (Prometheus/Loki/Promtail/Grafana/KSM/node-exporter)
   ├─ Apps (apps project + vcap project; 3 charts from external repos)
   └─ Unmanaged: default/{keel,mochi,scamzap-web,gdsc-25-tasks,kodesphere(dup)},
      ns-68f3b786…-nginx, velero ns (stuck Job), hand-made TLS secrets, NodePort+IngressRouteTCP
      for vcap Postgres
Storage: root disk 75G ext4 (73% used in 2026-09-27) + 2× Hetzner 10G volumes via hcloud CSI (vcap dev/staging)
Backups: one-off manual bundle from S0 (see ../changelog/2026-09.md). No automation, no offsite R2 yet.
```

See [`inventory.md`](inventory.md) for exact IDs, [`storage.md`](storage.md) for the per-dataset
table, and [`ports.md`](ports.md) for the network surface.

## Target architecture (S2-S11 — see "What's now live" below for what is actually done)

```
                         Cloudflare (DNS, proxy, Full(strict), Always HTTPS, R2)
                                   │ 80/443 from CF IP ranges only
┌──────────────── Hetzner Cloud Firewall "vps" (Terraform) ─────────────────┐
│ in: tcp 80,443 ← Cloudflare ranges | udp 41641 ← any (Tailscale) | icmp   │
│ tcp 22 ← any (N5 restricts) | tcp 6443 ← any (N5 restricts)             │
└───────────────────────────────────────────────────────────────────────────┘
  vps (cx33) — Ubuntu 24.04 — Ansible-managed
   ├─ /            root disk: OS, k3s, images, Prometheus/Loki TSDB, logs, caches
   ├─ /srv/data    Hetzner volume "vps-data" (20 GB, ext4, delete-protected)
   │    └─ static hostPath PVs (retained vcap-v1, vcap-dev, vcap-staging, meghmitra; live adhigrahan-radar, gitorgasm)
   ├─ /var/lib/rancher/k3s/storage  local-path PVs (retained vcap-v1 app data, bitvault, rankstack, kirro)
   ├─ /var/backups/staging  dumps produced by the backup timer (root disk)
   ├─ vps-backup-class{A,C}.timer (30 min for class A, daily for C) → restic → R2 (bucket lock rule)
   ├─ Tailscale: the ONLY admin path (SSH, kubectl 6443). No database port is open (5432/5433 never reopen)
   └─ k3s (single server, embedded etcd, pinned version)
        ├─ ArgoCD (pinned chart) + repo-server with sops/ksops/helm-secrets (age key)
        ├─ platform: Traefik config (TLSStore default = Origin CA wildcard),
        │           KEDA, image-updater, priority-classes, storage (local-retain SC),
        │           monitoring (Prometheus, Grafana, Loki, Promtail, KSM, node-exporter)
        └─ apps: cas-api, adhigrahan-radar, gitorgasm, mochi, and other active apps
External: Cloudflare Access (ArgoCD, Grafana)
```

**Already removed** (2026-09-28): cert-manager (Traefik's default certificate is now the Origin CA
wildcard, SOPS-encrypted in git), keel, and the per-namespace `*-tls` Secrets. **Removed with the
2026-10-23 retirement**: the v2 Traefik Postgres entrypoints and routes, and the retired
workloads. **Still planned** for removal: the hcloud CSI driver (and its in-cluster Hetzner token), unmanaged
NodePorts, duplicate and retired orphan apps, legacy TLS scripts, and the dead `docker/` stack
(archived). **Added**: nothing new in the cluster except ksops and helm-secrets inside the existing
repo-server pod. The host has restic and the backup scripts.

### What's already true after S0

- At S0, all 9 relevant dynamic PVs used `Retain`, not `Delete`. See the changelog's 2026-09-27
  entry. Current reclaim policies differ by PV. See [`storage.md`](storage.md).
- A one-off backup bundle exists on the node and off the VM, as a workstation copy. See
  [`backups.md`](backups.md).
- The TLS cutover (S7, 2026-09-28) made the Origin CA wildcard Traefik's default certificate and
  removed cert-manager. See [`certificates.md`](certificates.md).

### What's now live (status as of 2026-10-27)

Everything in the target diagram above is **implemented and verified**, except the items listed at
the end of this section. The linked docs and [`../changelog/2026-10.md`](../changelog/2026-10.md)
have the detail for each stage. The plan itself is in §14/§17 of
the architecture review (private, not published).

- **Terraform** (S2): the server, IPs, SSH key, firewall, R2 buckets and Cloudflare zone settings are
  imported and managed. The configuration is `terraform/` **in this repository** (see
  [`terraform/README.md`](../terraform/README.md)). `scripts/tf.sh` enforces this.
- **Ansible** (S3): the host baseline, k3s config, `vps-data` mount, and backup role are applied from
  git. `admin_user` is the only role not applied yet. It needs Upayan's public key.
- **`vps-data` volume** (S8): 20 GB Hetzner volume mounted at `/srv/data`. The retained
  PostgreSQL datasets use static `Retain` PVs. The class-A set is `vcap-staging` (raw files) and
  the `gitorgasm` Postgres (logical dump). The retained `vcap-v1` trees are class C. See
  [`storage.md`](storage.md).
- **SOPS/age** (S5): every `Secret` manifest under `k8s/` is a `secrets.sops.yaml` file, and a
  `ksops` generator in the repo-server decrypts it. Rotation and the history rewrite are not done yet.
  See [`secrets.md`](secrets.md) and [`runbooks/rotate-secrets.md`](runbooks/rotate-secrets.md).
- **Network lockdown** (S11): per-namespace NetworkPolicies based on observed traffic. See
  [`networking.md`](networking.md).
- **Monitoring fixes** (S9) and **hardening** (S11): see below and
  [`monitoring.md`](monitoring.md).
- **Backups** (S4): automated on the node. Class A runs every 30 minutes. Class C runs daily. etcd
  snapshots run every 12 hours. The offsite `restic copy` to R2 runs hourly. Weekly prune and
  integrity checks run. Two monthly restore drills cover class A and class C. Staleness alerts
  cover both classes, etcd, offsite copy, restic check, and drills. See [`backups.md`](backups.md).
- **Orphan cleanup** (S10) and the **dead `docker/` stack**: retired/archived.
- **Retirement** (2026-10-23): the v2, bitvault, rankstack, kirro, bandit, and upayan-v5
  workloads are removed. Their data, namespaces, Secrets, and retain policies remain.
- **vcap v1 retirement** (2026-10-27): the `vcap-v1` workloads, the `vcap` AppProject, the Postgres
  edge on TCP `15434`, and the firewall rule are removed. The data, Secrets, and ConfigMaps remain in
  namespace `vcap-v1`. See [`storage.md`](storage.md).
- **`status-page` and `kodesphere` removal** (2026-12-24): the workloads, namespaces, and live Secrets
  are removed. Neither app had a PVC. Their external MongoDB Atlas databases are not managed here.
- **Portfolio API** (2026-10-25): `upayan-api` serves `api.upayan.dev` for the Vercel website.
  The retired `upayan-v5` namespace remains separate. The website does not run in this cluster.
- **Portfolio API source move** (2026-12-20): `upayan-api` manifests and SOPS Secrets now live in
  [`upayanmazumder/upayan.dev`](https://github.com/upayanmazumder/upayan.dev/tree/main/k8s/apps/upayan-api)
  at `k8s/apps/upayan-api`. This repository keeps only the Application
  (`k8s/argocd/applications/apps/upayan-api.yaml`), its own AppProject `upayan-api`, and the
  Image Updater registration. Image Updater writes digest pins to that repository's `main` as
  `noodle-cluster` through `git-creds-noodle`. Runtime changes to the API now merge there. This
  repository still owns the namespace, project, and updater credentials.
- **Portfolio API scaling** (2026-12-07, minimum reduced 2026-12-24): one to five `upayan-api` pods
  (HPA 1-5 at 70% CPU, PDB `minAvailable: 1`) share state through a dedicated single-pod Valkey,
  `upayan-api-state`. The minimum is one pod because memory requests on `vps` are nearly full. So a
  pod crash causes a short outage. Rolling updates need 128Mi of unreserved memory for the new pod. The API
  fails closed when Valkey is down: pods report not ready on `/ready` and admission returns `503`.
  Traefik admits requests through a `forwardAuth` Middleware that calls `/internal/admit`, a global
  token bucket held in Valkey. The Ingress routes only `/api`, `/devjourney`, `/health` and `/ready`.
  All workloads run on `vps`, so the API PDB intentionally blocks a full drain.
  Before planned node maintenance, merge a GitOps change that sets `minAvailable: 0`. Wait for the sync.
  After you uncordon the node and an API pod is ready again, set `1` again through GitOps. Expect an
  outage during node maintenance. No replica on the same node and no PDB setting gives node high
  availability.

**Still not implemented** (each item waits on Upayan):

- credential rotation and the git-history rewrite (S5)
- re-issuing the serving Origin certificate and revoking the old one (S7)
- the Hetzner firewall's final rules
- Cloudflare Access in front of ArgoCD/Grafana
- the external-VM restore drill (S12)

## Hardening posture (S11, 2026-09-28)

Two cluster-wide controls are now enforced. Both were checked against the live state, not
assumed:

**Pod Security Admission.** All active app namespaces that this repository owns carry
`pod-security.kubernetes.io/enforce=baseline` and `warn=restricted`. Before this change they were
warn-only, so nothing stopped a privileged, host-network, hostPath or hostPort pod from being
scheduled into them. Before the switch, each namespace was checked against the full Baseline
control list, including the v1.34 probe/lifecycle `host` control. The check covered all workload
templates, not only running pods, so it included the KEDA scale-to-zero workloads. It found zero
violations. `monitoring` carries explicit `privileged` labels (its TSDBs use `hostPath`, and
Prometheus uses the host network). `kube-system` has no label. An unlabelled namespace already
means `privileged`, and k3s owns `kube-system`, so a label would be untracked drift. The retained `vcap-dev` and `vcap-staging`
namespaces keep `warn` only. They have no workloads. `rankstack` is a retained namespace with no
workload and no live chart owner.

**AppProject scopes.** Each project (`apps`, `platform`) lists its destination namespaces
instead of `namespace: "*"`. `platform` also lists the 11 cluster-scoped kinds that its apps
manage, instead of `*`. So when you add an app, you must also add its namespace to the `apps`
project. This step is a deliberate review gate. If the namespace is missing, the sync fails loudly
(`namespace <x> is not permitted in project <y>`) instead of mis-syncing silently. The `root` app
has its own project too: `bootstrap`. It is scoped to this repository, the `argocd` namespace and
the three `argoproj.io` kinds under `k8s/argocd/`. It replaces the built-in `default` project,
which permits `'*'` everywhere. Because `default` is shared, it made the other projects' whitelists
bypassable. The remaining step is mechanical, not a design question. ArgoCD does not reconcile
`k8s/bootstrap/root-app.yaml`, so the live `root` moves only when someone applies it again by hand.
`AppProject/default` can be locked down only after that.

**Network policies** are covered in [`networking.md`](networking.md#networkpolicy-posture).
**Upgrade/pinning policy** is in [`upgrade-policy.md`](upgrade-policy.md).

### Gitorgasm publication-attestation admission (2026-11-05)

Sigstore policy-controller verifies signed custom publication attestations for **gitorgasm
only**, with exact workflow identity and repository/ref CUE constraints. **Enforce/Fail is
live and verified:** the controller admitted the attested core and denied the unsigned core. It
admitted the Postgres and default-namespace controls. Experimental discovery remains disabled.
Postgres has no attestation requirement, but namespace-wide image normalization caused a separate
StatefulSet image drift. The tenant canonical-digest pin resolved that drift, and gitorgasm is now
Synced/Healthy.
See [ADR 0010](adr/0010-gitorgasm-image-signatures.md)
for the evidence, the recurring checks and the paired warn/Ignore rollback.

## Ownership model (target)

Each resource has one owner. This rule is enforced so that Terraform, Ansible, k3s and ArgoCD never
fight over the same object.
Full table: [`maintenance.md`](maintenance.md#ownership-model). The split is live: Ansible owns the
host (this repo's `ansible/`) and Terraform owns the provider layer, in the `cluster` checkout
(`cluster/terraform/`).
