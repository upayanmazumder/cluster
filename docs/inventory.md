# Machine inventory

A reference sheet of facts about this machine. Source: §1 and §2.1 of the architecture
review (kept private, not published). Hetzner rows use `terraform/` as the source. Host and storage
facts were checked on 2026-10-23 with `ssh` and `kubectl` read commands.

## Hetzner project

| Resource | ID / value | Notes |
|---|---|---|
| Server `vps` | 122385524, cx33, fsn1, created 2026-02-28 | Hetzner server backup off. Delete and rebuild protection on. Firewall `vps` (11692068) attached 2026-09-28. Declared in `terraform/hcloud.tf`. |
| Primary IPv4 | 138.201.157.147 | `auto_delete=false` and delete protection on, so the address survives a server rebuild. |
| Primary IPv6 | 2a01:4f8:c012:957::/64 | `auto_delete=false` and delete protection on. |
| Volume `vps-data` | 106969476, Terraform-managed, 20 GB | Attached as `/dev/sdb` and mounted at `/srv/data`. Delete protection on. The static `hostPath` PVs use this volume. |
| Legacy volume 106574315 (staging) and 106574316 (dev) | two 10 GB hcloud CSI volumes | No PV references them. The data moved to `/srv/data`. Teardown is pending. |
| Legacy volume 106353532 | **does not exist** | No PV references it. The former `smart-home-system-api` Hetzner CSI volume is gone. Two local-path PVCs for that app remain bound in `default` and `smart-home-system-api`. The Deployment is scaled to zero. The loss is deliberate, and Upayan confirmed it. See [`storage.md`](storage.md). |
| Firewall `vps` | 11692068 | Attached 2026-09-28. The repository declares tcp/22, tcp/80, tcp/443, tcp/6443, udp/41641, and icmp. TCP 80 and 443 use Cloudflare ranges while `cloudflare_only_ingress` is true. Terraform applied the removal of TCP 15434 on 2026-10-27. No database port is open. Live rules can lag until Terraform applies `firewall.tf`. See [`networking.md`](networking.md). |
| R2 buckets | `vps-backups`, `vps-tfstate` | Offsite restic snapshots and Terraform state. Location WEUR. No versioning. |
| Networks, load balancers, floating IPs, snapshots | none | The Kubernetes API uses a host port. |
| SSH keys (Hetzner project) | `vps-root`, and Upayan's personal key (its name is an address, so it is held privately) | |

## k3s

| Field | Value |
|---|---|
| Version | `v1.34.4+k3s1` |
| Topology | one server (`vps`, embedded etcd) and one agent (`serenade`, since 2026-12-24). `cluster-init` is left over from an earlier 2-node setup. See the stale-reference cleanup below.
| Flags | `--tls-san vps.upayan.dev`, `--node-ip=138.201.157.147`, `--node-external-ip=100.96.250.81`, `--flannel-iface=tailscale0` |
| Node names | `vps` (server). `serenade` (agent, laptop, label and NoSchedule taint `upayan.dev/node-class=laptop`, node IP `100.121.108.106`, flannel on `tailscale0`). The laptop setup lives in the private repository `dotfiles-serenade`, `docs/k3s-agent.md` |
| Bootstrap | `k8s/bootstrap/root-app.yaml`, applied once by hand. See `k8s/bootstrap/README.md` |

## Host

| Field | Value |
|---|---|
| OS | Ubuntu 26.04.1 LTS, kernel 7.0.0-48-generic (verified 2026-12-12) |
| Public IPv4 | 138.201.157.147 |
| Public IPv6 | 2a01:4f8:c012:957::/64 |
| Tailscale IP | 100.96.250.81 |
| Disk | 75 GB root (ext4), 64% used as of 2026-10-23. A 20 GB data volume is mounted at `/srv/data`, 3% used. |
| Patching | `unattended-upgrades` on (OS packages only, with no other schedule. See `upgrade-policy.md`.) |

## Cloudflare

| Field | Value |
|---|---|
| Zone | `upayan.dev`. Cloudflare proxies the hostnames of cluster apps. `cluster.upayan.dev` (this site, on GitHub Pages) is DNS only, because GitHub issues its certificate |
| SSL mode | Full (strict), already set, confirmed by Upayan |
| Out of scope | `codechefvit.com` zone (someone else's) |
| Target-managed by | Terraform, only if the import plan is zero-diff (S2) |

## Batch Autopsy application

- **GitOps registration:** explicit Application
  `k8s/argocd/applications/apps/batch-autopsy.yaml`, project `apps`, namespace `batch-autopsy`.
  This is a two-image workload, not an ApplicationSet member.
- **Public routes:** `https://batch-autopsy.upayan.dev` serves the web application.
  `https://api-batch-autopsy.upayan.dev/docs` serves the API documentation.
  The web application also proxies same-origin `/api` requests to the API Service.
  Existing Cloudflare DNS resolves both hosts. Traefik uses the wildcard Origin CA certificate.
- **Access decision:** Upayan explicitly asked for open access without Cloudflare Access.
  The app has no login, identity policy or authenticated signature. Visitors can read and change
  shared records, and they can call any configured AI provider. Use fictional data only.
- **Workloads:** API on `api:8000`, web on `web:8080`, PostgreSQL 18.6 on `postgres:5432`.
  All Services remain ClusterIP. The database stays private.
- **Network boundary:** default-deny ingress and egress remain active.
  Public ingress policies permit only labelled Traefik pods in `kube-system` to reach web TCP/8080
  and API TCP/8000. Existing web-to-API, API-to-Postgres and CoreDNS allowances remain unchanged.
  The API permits public IPv4 TCP/443 for Groq. Standard NetworkPolicy cannot enforce Groq's FQDN.
- **Secrets:** ksops consumes `k8s/apps/batch-autopsy/secrets.sops.yaml`.
  It holds `batch-autopsy-db` and `ghcr-batch-autopsy`. `ghcr-batch-autopsy` is a copy of the approved private
  registry credential, with the same permissions. Rotate the copy when its source rotates.
  `batch-autopsy-ai` holds the dedicated Groq key. Only the API environment references it.
  The key expires on 6 December 2026. Renew it through the provider and encrypted GitOps workflow.
  Git ignores the local development copy, and its mode is restricted to `0600`.
- **Provider schema mode:** the deployment uses `GROQ_STRICT=false` after a real strict-mode
  `json_validate_failed` response. Pydantic validation, source quote verification and the existing
  bounded repair remain active. Model and application retry policy are unchanged.
- **Application release:** image pins reference source `9f452e10e4ff66b92cd34b916edc9aecdb4d2f09`.
  Its six CI jobs passed, including tests, formatters, secret scanning and private image publication.
  Specific schema repair diagnostics retain the two-attempt limit.
- **Quality boundary:** targeted real extraction and reassessment passed, but the complete three-case
  model qualification remains unmet. Human review is mandatory. This is not validated causal analysis.
- **Resources:** one replica per workload, pinned to `vps`, `low-priority`, non-root,
  read-only roots, dropped capabilities, RuntimeDefault seccomp and no service-account token mount.
  Requests total **225m CPU / 416 MiB RAM**. Limits total **1100m CPU / 832 MiB RAM**.
  Concurrent API/web rolling surges can add **125m / 288 MiB** requests and **600m / 576 MiB** limits.
- **Storage/cost:** the retained 2 Gi claim uses `/srv/data/batch-autopsy-postgres` on the existing
  volume. Ansible set the directory mode to `0700` and the owner and group to `70:70`.
  No new server, volume or IP is required. Backup integration remains absent.
  See [storage.md](storage.md#batch-autopsy-dataset).
- **Verified private baseline:** deployment PR #88 merged after all seven required checks.
  ArgoCD reported Synced/Healthy. Separate rollout waits confirmed all three workloads ready.
  The retained claim was bound. Browser checks confirmed creation, saved-title reload and text ingestion.
  Public PR #90 then passed all seven checks and merged as `8309a65`.
  Both public hosts responded over HTTPS. Thorium loaded the workbench without a login gate.

## Memory Book Backend application

- **GitOps registration:** explicit Application
  `k8s/argocd/applications/apps/memory-book-backend.yaml`, project `apps`, namespace
  `memory-book-backend`. This is not an ApplicationSet member, because the ApplicationSet template
  is deliberately single-image and this package lives in another GitHub organization. The
  image-updater reads it through the shared `ghcr.io` registry entry, which uses
  `argocd/ghcr-creds`. Image-updater v1.3.1 rejects a per-image `pullSecrets` annotation
  whenever its namespace differs from the Application's, so the setup does not use one.
- **Public routes:** `https://codechef-lovers.upayan.dev` serves the API, with Swagger UI at `/docs`
  and the health routes under `/api/health/`. `https://s3-codechef-lovers.upayan.dev` serves the
  S3-compatible object store used for media uploads and derived assets.
  Existing Cloudflare DNS resolves both hosts. Traefik uses the wildcard Origin CA certificate.
- **Workloads:** API on `memory-book-backend:3000`, PostgreSQL 16 with PostGIS 3.4 on
  `postgres:5432` (headless), Redis 7 on `redis:6379`, and SeaweedFS on `seaweedfs:8333` (S3),
  `9333` (master) and `8888` (filer). All Services remain ClusterIP. The datastores stay private.
- **Migrations:** a `migrate` init container runs the compiled TypeORM runner on every pod start.
  The first migration creates the `postgis` and `pgcrypto` extensions.
- **Network boundary:** default-deny ingress and egress remain active.
  Traefik reaches the API on TCP/3000 and the S3 gateway on TCP/8333. The API reaches its three
  datastores in-namespace, and public IPv4 TCP/443 for Google ID-token verification and the
  Cloudflare hairpin to the S3 host. The bucket-creation hook Job reaches the SeaweedFS master.
- **Object storage:** self-hosted SeaweedFS, one process serving master, volume, filer and the S3
  gateway. A `PostSync` hook Job creates the bucket `memory-book`. The backend signs
  presigned URLs for the public S3 host, so SeaweedFS validates them from Traefik's
  `X-Forwarded-Host` and `X-Forwarded-Proto` headers.
- **Secrets:** ksops consumes `k8s/apps/memory-book-backend/secrets.sops.yaml`.
  `memory-book-postgres` holds the database password. `memory-book-backend-env` holds the database
  URL, both JWT secrets and the S3 key pair. `memory-book-s3` holds the SeaweedFS identities file.
  `ghcr-memory-book` is a `dockerconfigjson` for the private DevLabs package.
  Rotate `ghcr-memory-book` together with the other GHCR pull secrets.
- **Delivery:** CI runs in `upayanmazumder-DevLabs/memory-book-backend`. Image Updater tracks
  `ghcr.io/upayanmazumder-devlabs/memory-book-backend:latest` and writes its digest to
  `k8s/apps/memory-book-backend/.argocd-source-memory-book-backend.yaml` in this cluster repository.
  Both the migration container and API consume that pin. GitHub CI does not write cluster files.
- **Resources:** one replica per workload, pinned to `vps`, `low-priority`, non-root, read-only
  roots, dropped capabilities, RuntimeDefault seccomp and no service-account token mount.
  Requests total **325m CPU / 736 MiB RAM**. Limits total **1850m CPU / 2304 MiB RAM**.
- **Storage/cost:** the retained 2 Gi Postgres claim uses `/srv/data/memory-book-postgres`.
  The retained 5 Gi SeaweedFS claim uses `/srv/data/memory-book-seaweedfs`. The 1 Gi Redis claim
  uses the shared `local-path` class. No new server, volume or IP is required.
  See [storage.md](storage.md#memory-book-backend-datasets).

## recruitment-2026-dev

- **GitOps registration:** the `recruitment-2026-dev` Application reads chart `infra/helm/recruitment-2026` from `upayanmazumder-DevLabs/recruitment-2026` branch `dev`. The Helm release name is `recruitment`. The separate secrets Application reads this repository. Storage owns the namespace.
- **Delivery:** DevLabs publishes both images to `ghcr.io/upayanmazumder-devlabs`. Image Updater writes digest pins to the DevLabs `values-dev.yaml` as `noodle-cluster`. It does not write to GDGVIT. Sync upstream application changes into DevLabs without replacing the fork's deployment pins.
- **Public routes:** `https://pord.upayan.dev` (web) and `https://api-pord.upayan.dev` (API) go through Traefik's wildcard Origin CA and `recruitment-edge:8080`. Caddy retains body caps, HSTS and read-only `/files` hardening. WhiteNoise serves `/static`.
- **Workloads:** backend `:8000`, web `:3000`, edge `:8080`, calendar worker, task-reminder CronJob, PostgreSQL 15 `:5432` (headless), SeaweedFS 3.80 (S3 8333, master 9333/19333, volume 8080, filer 8888/18888), Valkey 9.0.8 `:6379`. Services are private ClusterIP. Sync migrations run before wave-2 Deployments. The PostSync storage check creates and verifies public/private buckets.
- **Network boundary:** default-deny. Only Traefik reaches edge, edge reaches web/backend/S3, web reaches backend, and backend-family pods reach datastores plus public IPv4 HTTPS/SMTP. Node IP, private and reserved ranges are excluded from internet egress.
- **Secrets:** ksops emits `recruitment-backend`, `recruitment-seaweedfs-s3` and `ghcr-recruitment` from `k8s/apps/recruitment-2026-dev/secrets.sops.yaml`. The pull secret reuses the existing `upayanmazumder` registry credential under the approved member fallback. Rotate it with shared `argocd/ghcr-creds`. ArgoCD reads the private chart with `argocd/repo-gdgvit-recruitment-2026`. Both repository credentials share noodle's registered SSH key.
- **Google OAuth:** dedicated project `gdgvit-recruitment-2026-dev` (number `577944270553`) under Upayan's institutional organization, with Internal audience and web client `Recruitment 2026 Dev Web`. Only accounts in that organization can authorize it. Personal Gmail accounts are excluded. Google Calendar API is enabled. Consent scopes are OpenID, email, profile and `calendar.events`. There is no full-calendar grant and no domain-wide delegation grant. The client allows frontend origin `https://pord.upayan.dev` and redirects `https://api-pord.upayan.dev/auth/accounts/google/login/callback/` and `https://pord.upayan.dev/api/admin/calendar-connection/callback`. The client ID and secret live only in the encrypted backend Secret. Rotate them and restart consumers as described in [secrets.md](secrets.md#recruitment-google-oauth).
- **Resources:** the dev overlay keeps the chart minimums, but node memory limits autoscaling. Backend and edge stay at 2 replicas, the calendar worker stays at 1, and only web scales by HPA from 2 to 3. The chart's 2 to 4 and 1 to 2 ranges do not apply on this node. Backend/web/edge PDB `minAvailable: 1`. All pods are pinned to `vps`, low-priority, non-root, read-only root, RuntimeDefault seccomp and no service-account token. Containers drop all capabilities. Only edge adds `NET_BIND_SERVICE` because the pinned Caddy binary otherwise fails to execute under that bounding set. Steady requests total **500m CPU / 1344 MiB RAM** at minimum replicas and **550m / 1504 MiB** at maximum, excluding hooks and CronJobs. Against 7741.5 MiB of allocatable memory and 5966 MiB of other requests, maximum replicas leave 271.5 MiB free. That fits one 128 MiB hook plus one 128 MiB reminder Job, or one 256 MiB backend rolling surge. Concurrent wave-2 surges are scheduled one after another as old pods terminate. The Valkey cache is ephemeral. If it is lost, the throttle windows reset.
- **Storage/cost:** static Retain PVs bind `recruitment-postgres-data` (2Gi) and `recruitment-seaweedfs-data` (5Gi). Daily best-effort class C targets cover the logical Postgres dump and SeaweedFS tree. No new volume, server or IP is needed. See [storage.md](storage.md#recruitment-2026-dev-datasets).
- **Activation:** merge the application PR first and verify GHCR dev tags. Then merge cluster registration and run `ansible-playbook site.yml --tags data_volume` from `ansible` before first sync. After `recruitment-postgres` is Running and healthy, run `--tags backup`. The role publishes the new class C targets only after a real logical dump and the SeaweedFS path check succeed. Otherwise it fails and keeps the active registry. Do not run a full `site.yml` before then: the backup role runs before `data_volume`, so its refusal also stops `data_volume`. See [storage.md](storage.md#recruitment-2026-dev-datasets). A GitOps revert rolls back manifests, not migrations or retained data.

Changes require protected pull requests. ArgoCD applies Kubernetes state.
Rollback uses a reviewed GitOps revert. Retained data is not erased automatically.

## Contacts

This page lists roles because the cluster's access model is built on roles. **Names and addresses are held
privately** in Upayan's password manager, with a mirror in the repository's private notes. This keeps personal
data out of this published page. Delete the private copy once it is in the password manager.

| Role | Access |
|---|---|
| Owner / admin | Tailnet (SSH, kubectl), Cloudflare Access allow-list, only tailnet identity in the target design |
| VCAP v1 tenant | None. vcap v1 was retired on 2026-10-27. No public database access exists. |

## Related

- [`architecture.md`](architecture.md): how these pieces fit together, current and target
- [`storage.md`](storage.md): what is on the data volume, the local-path PVs, and the root disk
- [`ports.md`](ports.md): what's reachable on this machine and from where
