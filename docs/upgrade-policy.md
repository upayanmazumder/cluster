# Upgrade policy

**Partly implemented (updated 2026-09-28).** Helm charts are pinned (verified live). Container
images are pinned only for the apps that have `argocd-image-updater` digest tracking. OS patching
still uses `unattended-upgrades`, with no automatic reboot. See §2.3 and §17 S11 of the architecture
review (kept private, not published).

## Target cadence

| Component | Cadence | Mechanism |
|---|---|---|
| OS security patches | Automatic, no auto-reboot | `unattended-upgrades` (already on). Upayan schedules a monthly reboot window, with an alert through `reboot-required` |
| k3s minor version | Quarterly | Ansible, with a Hetzner snapshot + etcd snapshot taken first; rollback = restore the previous `/etc/rancher/k3s/config.yaml` + restart, or full snapshot restore |
| Helm charts / container images | Pinned, bumped by PR | No floating tags (`:latest`, `7.*`, `v1.*`) reach prod outside an explicit version bump — see the known gap in the current state below |
| ArgoCD | v2.14 → v3.x is its own tracked change | Snapshot first, treated as a standalone migration, not bundled with routine maintenance |

## Current state (verified live 2026-09-28)

**Charts: done.** All four Helm chart sources are pinned to explicit versions. cert-manager was
removed on 2026-09-28, so it is no longer one of them:

| Application | Chart | Pinned |
|---|---|---|
| `argocd` | `argo-cd` | `7.9.1` (ArgoCD v2.14.x) |
| `argocd-image-updater` | `argocd-image-updater` | `0.14.0` |
| `keda` | `keda` | `2.21.0` |
| `keda-add-ons-http` | `keda-add-ons-http` | `0.16.0` |
| `policy-controller` | `policy-controller` | `0.10.8`; controller v0.15.1 separately digest-pinned for cryptographic attestation bundles (not image-signature bundles); [ADR 0010](adr/0010-gitorgasm-image-signatures.md) |

**Images: done, Blocker 1 resolved.**

- `argocd-image-updater` tracks these apps by digest: `meghmitra`, `mochi`, `adhigrahan-radar`,
  `batch-autopsy`, `memory-book-backend`, and the vcap v1 apps. Retired apps are no longer tracked.
- **Blocker 1 (resolved 2026-09-28): the updater is running again.** Before the fix, it failed
  every cycle with `Could not get tags from registry: … denied`, because its `registries.conf`
  pointed at `pullsecret:argocd/ghcr-creds`, and the PAT in that Secret was dead. Upayan refreshed the `gh`
  token and added `write:packages`. The token now backs the pull-secrets and `argocd/ghcr-creds`,
  and image-updater is back at `errors=0`. To rotate this token again, update the CLI's token,
  apply the four Secrets again, and delete the `argocd-image-updater` pod.
- **Blocker 2: the remaining apps are on floating tags.** `cas-api`,
  `dj-html-nodejs-web`, `learning-docker`, `learning-qwik`, `learning-react`, and
  `smart-home-system-api` still use `newTag: latest`.
  Git directory generators in an `ApplicationSet` generated these apps. The templates of those
  generators cannot carry a per-app `image-list` annotation. That is why `meghmitra`, `mochi`, and
  `adhigrahan-radar` each have an explicit Application. The annotation part of this is now
  addressed: the `de`/`sg` split became one `apps` ApplicationSet with a **list generator**. Its
  elements carry the image list of each app (`imageList`/`alias0`/`kustomize0`).
  Pin the remaining apps to explicit versions the next time someone changes them.

A floating tag already broke once: MinIO's `:latest` tag stopped being pullable upstream. See
[`storage.md`](storage.md) and [`disaster-recovery.md`](disaster-recovery.md).

## Related

- [`maintenance.md`](maintenance.md): ownership model and routine host maintenance
- §17 S11 of the architecture review (kept private, not published): the hardening stage that includes this policy
