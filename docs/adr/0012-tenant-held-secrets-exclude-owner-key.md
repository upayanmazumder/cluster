# 0012. Tenant-held secrets are encrypted to the tenant key and the cluster key only

- **Status:** Accepted
- **Date:** 2026-12-26

## Context

[ADR 0011](0011-tenant-onboarding-contract.md) decision 5 gave a tenant-held file three age recipients: the owner key `age-ops`, the cluster key `age-cluster` and the tenant key. The owner wants his key only on his own projects. Cheetos-gif maintains krikbuzz and its secrets, so she should hold them.

Argo CD decrypts every secret with `age-cluster`. That key must stay a recipient of every file that the cluster applies.

## Decision

1. A tenant-held file has two recipients: the tenant key and `age-cluster`. `age-ops` is not a recipient.
2. Each tenant-held file gets its own rule in `.sops.yaml`. The rule names the exact file path and sits above the generic rule. Owner files keep `age-ops` and `age-cluster`.
3. Normally the tenant generates the key and sends only the public key. On request, the owner may generate the key, send the private key privately and delete his copy. This replaces the sentence "The owner never shares a private key" in ADR 0011 decision 5.
4. `scripts/check-secrets.sh` fails when the recipients of a file differ from the recipients of its rule.
5. The tenant changes the file in a fork PR. The owner re-pushes the branch, merges and restarts the workload.
6. Keeping the secrets in the tenant repo needs a later ADR. ADR 0011 decision 1 forbids cluster age recipients in a tenant repo.

## Alternatives rejected

- **Three recipients.** The owner key keeps access that the owner does not want.
- **Write access for the tenant.** The ruleset needs no review. She could merge her own PRs and read CI secrets from a branch workflow.
- **Moving the file to the tenant repo now.** That conflicts with ADR 0011 decision 1.

## Consequences

- This is an ownership boundary. It is not a secrecy boundary against the owner. He can still decrypt with the cluster key from `argocd/sops-age`. Old git revisions stay readable with `age-ops`.
- The owner cannot check key names before the merge with his own key. He checks the recipients through CI and the key names on the live Secret after the sync.
- A krikbuzz Postgres password rotation needs the tenant for the `sops decrypt` and `sops edit` steps.
- If the tenant loses her key, the owner re-keys the file to her new public key with the cluster key.
- Existing values stay readable to the owner through old revisions. A clean cut needs the tenant to rotate the values.

## Evidence

- [`.sops.yaml`](../../.sops.yaml).
- `k8s/apps/krikbuzz/secrets.sops.yaml`.
- `scripts/check-secrets.sh`.
- [`../onboarding/README.md`](../onboarding/README.md), the tenant guide.
- [`../runbooks/onboard-tenant.md`](../runbooks/onboard-tenant.md), the owner steps.
