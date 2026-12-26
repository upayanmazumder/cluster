# Runbook: onboard a tenant PR

Use this runbook when a tenant opens an onboarding PR from a fork. The tenant side is in the [tenant guide](../onboarding/README.md). The contract is [ADR 0011](../adr/0011-tenant-onboarding-contract.md).

## 1. Triage

Read the intake in the PR. Check these items:

- The budget and any `runtime.budget_exception`.
- The shape and the kinds.
- The host has one label and is unused. Run `git grep -n '<host>' k8s`.
- `<app>` is unused under `k8s/apps` and `k8s/argocd`.
- The tenant project PR is merged. The image is `amd64`, and it is public unless Upayan agreed to a private one.

## 2. Re-push

A fork PR gets no repository secrets, so two gated checks fail. Push the branch to this repo so that the gated checks run with secrets:

```bash
gh pr checkout <N> --repo upayanmazumder/cluster -b onboard/<app>
git push origin onboard/<app>
gh pr create --repo upayanmazumder/cluster --base main --head onboard/<app> \
  --title "<same title>" --body "Continues #<N> by @<github> so the gated checks run with repository secrets."
gh pr close <N> --repo upayanmazumder/cluster --comment "Continued in #<M>."
```

The commit authorship stays. A squash merge keeps the history linear.

## 3. Secrets

- **Owner-encrypted:** on `onboard/<app>`, run `sops k8s/apps/<app>/secrets.sops.yaml`. Enter the values that the tenant sent privately. Never paste them into GitHub.
- **Tenant-held:** check that the new `.sops.yaml` rule sits above the generic rule. It names exactly the cluster key and `tenant_age_recipient`.
  - Run `grep -c 'recipient:' k8s/apps/<app>/secrets.sops.yaml` and expect 2 per document.
  - Run `bash scripts/check-secrets.sh` and expect it to pass.
  - `age-ops` cannot decrypt the file, by design.
  - After the base Application syncs, run `kubectl -n <app> get secret <secret_name> -o json | jq -r '.data | keys[]'`. Compare the keys with the intake.
  - If the tenant asks you to generate the key, run `age-keygen -pq=false -o <path>` to a path outside every repo. Send the file privately, then run `shred -u <path>`.

## 4. Security review checklist

- The workload project has `clusterResourceWhitelist: []` and no Secret.
- The base project sources only this repo.
- `destinations` names exactly `<app>`.
- No NodePort, LoadBalancer or hostPort. Run `python3 scripts/check-ports.py`.
- The PV `claimRef` matches the claim of the chart. Its hostPath sits under `/srv/data/<app>-`.
- Render the tenant chart locally with both values files. Pipe it to `kubeconform -strict`. Then run the kind grep below and expect no output.
- The `applicationRefs` entry is present. The allowlist entry in `scripts/helm-template-all.sh` exists only for a public repo.

```bash
helm template <release> <chart> -n <app> \
  -f k8s/apps/<app>/values/<app>.yaml -f k8s/apps/<app>/values/images.yaml \
  | grep -E '^kind: (Namespace|PersistentVolume|Secret|Cluster[A-Za-z]*|CustomResourceDefinition|[A-Za-z]*WebhookConfiguration|StorageClass|PriorityClass)$'
```

## 5. Merge

Squash-merge when all seven required checks pass.

## 6. Host steps

1. From `ansible/`, run `ansible-playbook site.yml --tags data_volume --check --diff` as a dry run.
2. Run `ansible-playbook site.yml --tags data_volume`.
3. Wait until the database pod is Ready.
4. Run `ansible-playbook site.yml --tags backup`.

The backup role refuses targets that are not ready, and it runs before `data_volume` in the play. That is why the two tags run separately. Log both runs in the changelog through a PR.

## 7. Webhook secret

Run this command in a private terminal. Send the value to the tenant privately.

```bash
sops -d --extract '["stringData"]["webhook.ghcr-secret"]' k8s/platform/argocd-image-updater/webhook-secrets.sops.yaml
```

## 8. Private repo

1. Generate a read-only deploy key.
2. The tenant adds the public half of the key to their repo.
3. Add an Argo CD repository Secret. Copy `k8s/platform/argocd/secret/repo-devlabs-secrets.sops.yaml`. Keep the label `argocd.argoproj.io/secret-type: repository`. List the file in `secret-generator.yaml`.

CI does not render that chart, and its log says so.

## 9. Private image

1. The tenant grants Upayan's GitHub account read access to the package.
2. Add a `dockerconfigjson` pull Secret to the base. Copy the `ghcr-memory-book` pattern in `k8s/apps/memory-book-backend/`.
3. Set `imagePullSecrets` through the values.

## 10. Login-protected host

Add a Cloudflare Access application in `terraform/access.tf`. Copy an existing application block. Apply it with `scripts/tf.sh`.

## 11. Verify

- `kubectl -n argocd get app <app> <app>-secrets` shows Synced and Healthy.
- `curl -s https://<host>/<health>` answers.
- After the next image push, `git log origin/main --format='%an %s' -1 -- <pin file>` shows `noodle build: automatic update of <app>`.

## 12. Offboard

Remove the Applications, the two projects and the `applicationRefs` entry in one PR. Keep the Namespace, the PV and the data in `/srv/data`. See "Never delete casually" in [`../README.md`](../README.md).

## 13. Tenant secret update PR

A tenant changes a tenant-held file in a fork PR from the branch `secrets/<app>-<topic>`.

1. Re-push the branch as in section 2, with the branch name `secrets/<app>-<topic>`.
2. Check that the `kustomize-and-schema` check passes. Its step "SOPS-encrypted secrets have valid sops+age metadata" runs `scripts/check-secrets.sh`.
3. Check that the diff touches only `k8s/apps/<app>/secrets.sops.yaml`, the changelog and, if needed, the app values.
4. Squash-merge the PR.
5. Wait for `<app>-secrets` to sync.
6. Restart the workload and log the restart. For krikbuzz, run:

   ```bash
   kubectl rollout restart deploy/krikbuzz-server -n krikbuzz
   ```

If the tenant loses her key, get the cluster key from `argocd/sops-age` in a private terminal. Write it to a file outside every repo. Name her new public key in the `.sops.yaml` rule. Then re-key the file and remove the key copy:

```bash
SOPS_AGE_KEY_FILE=<that file> sops updatekeys -y k8s/apps/<app>/secrets.sops.yaml
shred -u <that file>
```

If the tenant's key leaked, do the same steps. Before the `shred` command, also run `SOPS_AGE_KEY_FILE=<that file> sops rotate -i k8s/apps/<app>/secrets.sops.yaml`. It replaces the data key, which the leaked key can read from old revisions. Merge this change first. Then the tenant rotates every value in a new PR.
