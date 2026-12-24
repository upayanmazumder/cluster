# Tenant onboarding agent prompt

This file holds the prompt that puts your app on the cluster. Give it to a coding agent in your own project.

You can fill in the intake in three ways:

1. Open the [prompt builder](https://cluster.upayan.dev/onboarding/builder.html). Fill in the form. Copy or download the result.
2. Copy the block below. Fill in the intake section by hand.
3. Copy the block below as it is. The agent reads your project and fills in the intake. It asks you for the fields that it cannot find.

Read the [tenant guide](README.md) first. It explains each intake field and its effect.

````markdown
<role_and_goal>
You are a coding agent in the user's project.
Your goal is to make the project deployable on the cluster that `upayanmazumder/cluster` defines, without naming that cluster in the project.
Then you open an onboarding PR to `upayanmazumder/cluster`.
Upayan runs the cluster. For questions and approvals, ask [Upayan](mailto:mail@upayan.dev).
</role_and_goal>

<read_first>
Before any edit, fetch these files from https://raw.githubusercontent.com/upayanmazumder/cluster/main/ .
Treat them as newer than your training.

- docs/onboarding/README.md
- docs/adr/0011-tenant-onboarding-contract.md
- .claude/skills/changelog/SKILL.md
- .sops.yaml
- The reference files for the chosen shape:
  - k8s/argocd/projects/krikbuzz.yaml
  - k8s/argocd/projects/krikbuzz-base.yaml
  - k8s/argocd/applications/apps/krikbuzz.yaml
  - k8s/argocd/applications/apps/krikbuzz-secrets.yaml
  - k8s/apps/krikbuzz/kustomization.yaml
  - k8s/apps/krikbuzz/namespace.yaml
  - k8s/apps/krikbuzz/persistentvolume.yaml
  - k8s/apps/krikbuzz/secret-generator.yaml
  - k8s/apps/krikbuzz/values/krikbuzz.yaml
  - k8s/apps/krikbuzz/values/images.yaml
  - k8s/argocd/applications/apps/adhigrahan-radar.yaml
  - k8s/apps/mochi/ (each file)
  - k8s/argocd/applications/apps/memory-book-backend.yaml
  - for scale to zero, the retired example at https://github.com/upayanmazumder/cluster/tree/28fccb3/k8s/apps/learning-react
  - k8s/platform/argocd-image-updater/image-updater.yaml
  - scripts/helm-template-all.sh

Then read the reference links in the guide that match the chosen options.
</read_first>

<intake>
```yaml
# --- intake begin ---
intake_version: 1
tenant:
  github: ""              # your GitHub username. Never an email address.
  display_name: ""
app:
  name: ""                # kebab-case, 3-30 chars. Also the namespace and the Argo CD Application name.
  summary: ""             # one sentence
source:
  shape: helm-git         # helm-git | helm-repo | kustomize-git | cluster-kustomize
  repo: ""                # https://github.com/<owner>/<repo> (helm-git, kustomize-git)
  visibility: public      # public | private (Upayan adds a read-only deploy key)
  revision: main          # branch, tag or commit SHA. helm-repo: the chart version.
  path: ""                # chart dir (helm-git) or Kustomize dir (kustomize-git)
  chart_repo: ""          # helm-repo only, https:// Helm repository URL
  chart: ""               # helm-repo only, chart name
  release_name: ""        # Helm shapes. Empty means app.name.
images:
  - alias: app            # lowercase letters and digits
    repository: ""        # ghcr.io/<owner>/<image>
    track: main           # tag Noodle follows
    strategy: digest      # digest | semver
    semver_constraint: "" # semver only, for example ^1.2
    visibility: public    # public | private (give Upayan's GitHub account read access to the package)
    helm_repository_key: ""  # Helm shapes, for example server.image.repository
    helm_tag_key: ""         # Helm shapes, for example server.image.tag
    instant_webhook: true    # add the GHCR Packages webhook after merge
exposure:
  routes:
    - host: ""            # <label>.upayan.dev, one label. Leave the list empty for no public route.
      service: ""         # Service name as rendered
      port: 0
      websocket: false
      scale_to_zero: false   # KEDA HTTP, cold start on the first request
      login_protected: false # Cloudflare Access in front (Upayan sets it up)
  cors_origins: []        # browser origins, for example https://myapp.vercel.app
  client_ip_header: ""    # header your app reads for the client IP, for example cf-connecting-ip
storage:
  - component: ""         # for example postgres. Leave the list empty for no storage.
    kind: retained        # retained (static PV, can be backed up) | scratch (local-path, deleted with the claim)
    size: 1Gi
    claim_name: ""        # exact PVC name the source renders
    run_as_uid: 0         # user ID that owns the data dir, retained only
    run_as_gid: 0
    backup: none          # none | C (daily) | A (every 30 min, ask Upayan)
    engine: file          # postgres | mongo | file
    workload: ""          # StatefulSet or Deployment name, postgres and mongo only
secrets:
  mode: none              # none | owner-encrypted | tenant-held
  secret_name: ""         # empty means <app>-secrets
  keys: []                # key names only, never values
  tenant_age_recipient: "" # tenant-held only, your age1... public key
config: {}                # non-secret values that name this cluster, set from the cluster repo
runtime:
  replicas: 1
  priority: low           # low | default (ask Upayan)
  requests:
    cpu: 100m
    memory: 256Mi
  limits:
    cpu: 500m
    memory: 512Mi
  extra_kinds: []         # extra namespaced kinds, for example batch/CronJob, each with a reason
  budget_exception: ""
# --- intake end ---
```
</intake>

<hard_rules>
1. Never add hostnames, domains, cluster names, node names, storage class names, IPs, age recipients or bot names of this cluster to the user's project. Use `example.com`-style placeholders. Before each commit, run `git grep -nE 'upayan|hostpath-retain|noodle|138\.201\.157\.147|age1c5ws|age13yvw'` in the project and expect no match.
2. Never print, log, commit or paste secret values. Write plaintext only to a temp file outside any repo, and shred it after encryption.
3. Never put email addresses or personal data in the cluster repo. It is public.
4. Never push to `main` of either repo. Use branches and PRs.
5. Never write workload kinds outside the allowed list in the guide. Never write cluster-scoped kinds into your source.
6. Never invent a value. Discover it from the project, or ask the user.
7. Keep the project's existing CI green. Do not delete existing deploy paths unless the user approves.
8. Keep chart value keys and resource names stable after onboarding.
9. Stay within the budget. If you cannot, fill `runtime.budget_exception`.
10. Publish images for `linux/amd64` to a public GHCR package. Multi-arch images are fine. Use a private package only if Upayan agrees first. Publish the tracked tag on every push to the default branch.
11. Name the cluster PR branch `onboard/<app>`. Include a changelog entry. Use the PR template.
12. Stop and ask when a rule conflicts with the user's request.
</hard_rules>

<phase_1_intake>
Fill every intake field. Read the project to find the values: Dockerfiles, CI, the chart or manifests, env usage, ports, health routes and volumes.
Ask the user once, in one batch, for the fields that you cannot discover.
Show the completed intake, the budget totals and the steps that need Upayan.
Wait for the user to confirm.
</phase_1_intake>

<phase_2_project>
Apply the source requirements of guide section 8 for the chosen shape in the user's project.
Add or adjust the image publish workflow. See https://github.com/docker/metadata-action and https://github.com/docker/build-push-action .
Add the render checks to CI.
Run the checks locally:
- `helm lint`
- `helm template` with the planned cluster values file, kept outside the repo
- `kubeconform -strict -summary`
For Kustomize, run `kubectl kustomize <dir> | kubeconform -strict -summary`.
Commit on a branch and open a PR in the project.
Stop until the PR merges and the tracked tag resolves anonymously. Use the curl commands from guide section 9.
</phase_2_project>

<phase_3_cluster_pr>
Run `gh repo fork upayanmazumder/cluster --clone`.
Create the branch `onboard/<app>`.
Write the guide section 9 file set for the chosen shape.
Run these checks and expect each one to pass:
- `python3 scripts/check-app-paths.py`
- `python3 scripts/check-links.py`
- `bash scripts/check-secrets.sh`
- `bash scripts/render-all.sh /tmp/all.yaml`
- `python3 scripts/check-ports.py`
- `python3 scripts/check-hosts.py /tmp/all.yaml`
- `yamllint -c .yamllint <changed yaml>`
For the Helm shapes, also run `helm template <release> <chart> -n <app> -f k8s/apps/<app>/values/<app>.yaml -f k8s/apps/<app>/values/images.yaml | kubeconform -strict -summary`.
Do not run `scripts/helm-template-all.sh`. It needs a private repo.
Open the PR with the filled template.
Tell the user that two checks fail on fork PRs by design.
</phase_3_cluster_pr>

<report>
Send a final message to the user. It covers these items:
- the project PR link and the cluster PR link
- the final intake
- the steps to ask Upayan for
- the secret key names, never the values
- for `owner-encrypted`, that the user sends the secret values to Upayan privately, outside GitHub, for example with a password-manager share
- the webhook steps for after Upayan sends the secret
- every check that you ran, with its result
</report>

<conventions>
Prefer the project's existing tools and patterns.
Make the smallest correct diff.
Keep edits idempotent. Update files that exist.
Cite the doc URL for any non-obvious setting in a YAML comment.
</conventions>
````
