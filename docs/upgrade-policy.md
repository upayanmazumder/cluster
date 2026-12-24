# Upgrade policy

**Partly implemented (updated 2026-09-28).** Helm charts are pinned (verified live). Container
images are pinned only for the apps that have `argocd-image-updater` digest tracking. OS patching
still uses `unattended-upgrades`, with no automatic reboot. See §2.3 and §17 S11 of the architecture
review (kept private, not published).

## Target cadence

| Component | Cadence | Mechanism |
|---|---|---|
| OS security patches | Automatic, no auto-reboot | `unattended-upgrades` (already on). Upayan schedules a monthly reboot window. No alert rule reports a pending reboot |
| k3s minor version | Quarterly | Ansible, with a Hetzner snapshot + etcd snapshot taken first; rollback = restore the previous `/etc/rancher/k3s/config.yaml` + restart, or full snapshot restore |
| Helm charts / container images | Pinned, bumped by PR | No floating tags (`:latest`, `7.*`, `v1.*`) reach prod outside an explicit version bump — see the known gap in the current state below |
| ArgoCD | v2.14 → v3.x is its own tracked change | Snapshot first, treated as a standalone migration, not bundled with routine maintenance |

## Current state (verified live 2026-09-28)

**Charts: done.** Every chart from a Helm repository is pinned to an explicit version. The
`targetRevision` in each Application file holds the version. cert-manager was removed on
2026-09-28, so it is no longer one of them:

| Application | Chart | Application file |
|---|---|---|
| `argocd` | `argo-cd` | `k8s/argocd/applications/platform/argocd.yaml` |
| `argocd-image-updater` | `argocd-image-updater` | `k8s/argocd/applications/platform/argocd-image-updater.yaml` |
| `keda` | `keda` | `k8s/argocd/applications/platform/keda.yaml` |
| `keda-add-ons-http` | `keda-add-ons-http` | `k8s/argocd/applications/platform/keda-add-ons-http.yaml` |
| `policy-controller` | `policy-controller` | `k8s/argocd/applications/platform/policy-controller.yaml`. The controller image is digest-pinned separately for cryptographic attestation bundles (not image-signature bundles). See [ADR 0010](adr/0010-gitorgasm-image-signatures.md) |
| `seaweedfs-it` | `seaweedfs` | `k8s/argocd/applications/apps/seaweedfs-it.yaml` |

**Images: done, Blocker 1 resolved.**

- `argocd-image-updater` tracks the apps in the `applicationRefs` list of
  `k8s/platform/argocd-image-updater/image-updater.yaml` by digest. Retired apps are no longer
  tracked.
- **Blocker 1 (resolved 2026-09-28): the updater is running again.** Before the fix, it failed
  every cycle with `Could not get tags from registry: … denied`, because its `registries.conf`
  pointed at `pullsecret:argocd/ghcr-creds`, and the PAT in that Secret was dead. Upayan refreshed the `gh`
  token and added `write:packages`. The token now backs the pull-secrets and `argocd/ghcr-creds`,
  and image-updater is back at `errors=0`. To rotate this token again, update the CLI's token,
  apply the four Secrets again, and delete the `argocd-image-updater` pod.
- **Blocker 2: the remaining apps are on floating tags.** Every app in
  `k8s/argocd/applicationsets/apps.yaml` still uses `newTag: latest` in its `kustomization.yaml`.
  Git directory generators in an `ApplicationSet` generated these apps. The templates of those
  generators cannot carry a per-app `image-list` annotation. That is why `mochi` and
  `adhigrahan-radar` each have an explicit Application. The annotation part of this is now
  addressed: the `de`/`sg` split became one `apps` ApplicationSet with a **list generator**. Its
  elements carry the image list of each app (`imageList`/`alias0`/`kustomize0`).
  Pin the remaining apps to explicit versions the next time someone changes them.

A floating tag already broke once: MinIO's `:latest` tag stopped being pullable upstream. See
[`storage.md`](storage.md) and [`disaster-recovery.md`](disaster-recovery.md).

## Related

- [`maintenance.md`](maintenance.md): ownership model and routine host maintenance
- §17 S11 of the architecture review (kept private, not published): the hardening stage that includes this policy
