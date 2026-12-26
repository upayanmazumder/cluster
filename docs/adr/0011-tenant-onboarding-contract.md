# 0011. Tenant onboarding contract: tenant repos stay cluster-agnostic, the cluster repo owns registration, values, pins and secrets

- **Status:** Accepted. Amended by [0012](0012-tenant-held-secrets-exclude-owner-key.md).
- **Date:** 2026-12-24

## Context

Other users want to host their apps on the cluster. Each user should do the work alone, with a coding agent. The owner should only review, merge and run the host steps.

[ADR 0003](0003-tenant-model.md) put the tenant values and secrets in the tenant repo. That model names this cluster in a repo that the owner does not control. It also needs the cluster's age recipients and a cluster write credential in the tenant repo.

The krikbuzz onboarding on 2026-12-23 used a different split. The Cheetos-gif repo holds only the chart and the CI that publishes images. This repo holds the registration, the values, the digest pins and the secrets. Noodle (Argo CD Image Updater) writes pins only to this repo. That onboarding worked without any change to her repo.

The same onboarding showed a privilege gap. The `krikbuzz` AppProject allowed `Namespace` and `PersistentVolume`, and it also rendered her chart. A chart in that project could relabel its namespace to PSA `privileged`. It could also bind a `hostPath: /` PV.

## Decision

1. The tenant repo holds only the deployable source (a Helm chart or a Kustomize directory) and the CI that publishes images. It holds no hostnames, domains, cluster names, storage classes, IPs or age recipients of this cluster.
2. The cluster repo holds the two AppProjects, the base Application `<app>-secrets`, the workload Application `<app>`, the values, the digest pins and the encrypted secrets.
3. Each tenant gets two projects:
   - `<app>-base` sources only this repo. It may create the Namespace and the PV.
   - `<app>` renders the tenant source. It has no cluster-scoped kinds and no Secret.
4. Noodle writes only to this repo, or to the Application object (the `argocd` method). The cluster holds no write credential to a tenant repo.
5. Secrets have two modes. In owner-encrypted mode, the owner encrypts values that the tenant sends privately. In tenant-held mode, the tenant adds one extra age recipient on one path. The owner never shares a private key.
6. Onboarding starts as a fork PR. The owner pushes the fork branch to `onboard/<app>` in this repo. The gated checks then run with repository secrets.

## Alternatives rejected

- **The tenant values and secrets of ADR 0003.** They name the cluster in the tenant repo.
- **One project per tenant.** That shape keeps the privilege gap. The chart can create cluster kinds.
- **A CI mode for fork PRs.** It skips the redaction gate before merge.

## Consequences

- A values change needs a PR to this repo. The tenant cannot change values alone.
- The owner does a re-push step for every tenant PR.
- A Kustomize tenant keeps its pins only on the Application object. Git has no record of them.

## Evidence

- `k8s/argocd/projects/krikbuzz-base.yaml` and `k8s/argocd/projects/krikbuzz.yaml`.
- `k8s/argocd/applications/apps/krikbuzz.yaml` and `k8s/argocd/applications/apps/krikbuzz-secrets.yaml`.
- `k8s/apps/krikbuzz/`.
- [`../onboarding/README.md`](../onboarding/README.md), the tenant guide.
- [`../runbooks/onboard-tenant.md`](../runbooks/onboard-tenant.md), the owner steps.
