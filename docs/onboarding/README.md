# Host your app on the cluster

This guide is for tenants and their coding agents. A tenant hosts an app on this cluster but does not own the cluster.

You do most of the work yourself. Your agent prepares your project and opens one onboarding PR in this repo. Upayan runs this cluster. He reviews the PR, merges it and does the steps on the server. If you have a question, ask [Upayan](mailto:mail@upayan.dev).

The contract behind this guide is [ADR 0011](../adr/0011-tenant-onboarding-contract.md). Upayan's steps are in the [onboarding runbook](../runbooks/onboard-tenant.md).

To start now, open the [prompt builder](https://cluster.upayan.dev/onboarding/builder.html) or read the [agent prompt](agent-prompt.md).

## 1. What you get

- One `amd64` k3s node behind Cloudflare.
- HTTPS on a `<label>.upayan.dev` host.
- GitOps deploys from your GHCR images.
- Automatic image updates.
- Optional retained storage with backups.
- Optional scale-to-zero.

## 2. How a deploy works

```text
your CI
  -> GHCR (public package)
  -> Noodle sees the new digest (GHCR webhook, or a poll every 2 min)
  -> Noodle commits the pin to upayanmazumder/cluster, branch main
  -> Argo CD syncs (3 min or less)
  -> your pods roll
```

Noodle is the Argo CD Image Updater of this cluster. Its commit author is `noodle` and its commit message is `build: automatic update of <app>`. The file that it writes depends on the shape:

- `helm-git` and `helm-repo`: Noodle writes `k8s/apps/<app>/values/images.yaml` in this repo. The tag has the form `<track>@sha256:<digest>`. By default, `<track>` is `main`.
- `cluster-kustomize`: Noodle writes `k8s/apps/<app>/.argocd-source-<app>.yaml` in this repo.
- `kustomize-git`: Noodle writes an override on the Argo CD Application object. It makes no Git commit.

Nothing ever writes to your repo.

## 3. The contract

| Your repo | The cluster repo | Upayan only |
|---|---|---|
| The Helm chart or Kustomize directory | The two AppProjects `<app>-base` and `<app>` | Host data directories |
| The Dockerfile and the CI that publishes images | The base Application `<app>-secrets` | Backup registration |
| Generic defaults and `example.com` placeholders | The workload Application `<app>` | Private repo and image credentials |
| | The cluster values and the digest pins | Cloudflare Access |
| | The encrypted secrets | The GHCR webhook secret |
| | The changelog entry | Decrypting owner-encrypted secrets |
| | | Merging |

## 4. Hard rules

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

## 5. Options

Each table below matches one section of the intake block in the [agent prompt](agent-prompt.md). The [prompt builder](https://cluster.upayan.dev/onboarding/builder.html) uses the same fields.

### Shapes

| `source.shape` | When | Workload source | Pins live in | Write-back |
|---|---|---|---|---|
| `helm-git` (default, krikbuzz) | You have a Helm chart in your Git repo | your repo `path` at `revision` + `$values` from the cluster repo | `k8s/apps/<app>/values/images.yaml` | git, helmvalues |
| `helm-repo` | You publish the chart to an HTTPS Helm repo | `chart` at version `revision` + `$values` | same | git, helmvalues |
| `kustomize-git` | You have plain manifests or a Kustomize dir | your repo `path`, cluster-only values as inline `kustomize.patches` in the Application | the Application object | `argocd` |
| `cluster-kustomize` | You ship only an image | manifests written in `k8s/apps/<app>/` of the cluster repo | `.argocd-source-<app>.yaml` | git |

The cluster does not support OCI chart repos. CI renders charts with `helm template --repo`, which reads only HTTPS Helm repos.

### `tenant`

| Field | Choices | Default | Effect | Needs Upayan |
|---|---|---|---|---|
| `github` | your GitHub username | none, required | Names you in the PR and the changelog Actor | No |
| `display_name` | free text | empty | Names you in the PR summary | No |

### `app`

| Field | Choices | Default | Effect | Needs Upayan |
|---|---|---|---|---|
| `name` | 3 to 30 lowercase letters, digits and hyphens, starting with a letter | none, required | Sets the namespace, the Argo CD Application name and the project names | No |
| `summary` | one sentence | empty | Goes into the PR summary | No |

### `source`

| Field | Choices | Default | Effect | Needs Upayan |
|---|---|---|---|---|
| `shape` | `helm-git`, `helm-repo`, `kustomize-git`, `cluster-kustomize` | `helm-git` | Selects the file set in section 9 | No |
| `repo` | `https://github.com/<owner>/<repo>` | empty | The workload source for `helm-git` and `kustomize-git` | No |
| `visibility` | `public`, `private` | `public` | A private repo needs a read-only deploy key | Yes, for `private` |
| `revision` | branch, tag or commit SHA. For `helm-repo`, the chart version | `main` | Argo CD follows this revision | No |
| `path` | chart dir or Kustomize dir | empty | The directory that Argo CD renders | No |
| `chart_repo` | `https://` Helm repo URL | empty | `helm-repo` only | No |
| `chart` | chart name | empty | `helm-repo` only | No |
| `release_name` | Helm release name | empty, which means `app.name` | Sets the resource name prefix of most charts | No |

### `images`

One row per image.

| Field | Choices | Default | Effect | Needs Upayan |
|---|---|---|---|---|
| `alias` | lowercase letters and digits, unique | `app` | Names the image in the Image Updater annotations | No |
| `repository` | `ghcr.io/<owner>/<image>` | empty | The image that Noodle watches | No |
| `track` | a tag | `main` | Noodle follows the digest of this tag | No |
| `strategy` | `digest`, `semver` | `digest` | `digest` follows one tag. `semver` picks the newest tag in a range | No |
| `semver_constraint` | for example `^1.2` | empty | The range for `semver` | No |
| `visibility` | `public`, `private` | `public` | A private package needs a pull Secret | Yes, for `private` |
| `helm_repository_key` | chart value key | empty | Helm shapes. For example `server.image.repository` | No |
| `helm_tag_key` | chart value key | empty | Helm shapes. For example `server.image.tag` | No |
| `instant_webhook` | `true`, `false` | `true` | You add the GHCR Packages webhook after merge. Without it, Noodle polls every 2 min | Yes, he sends the secret |

### `exposure`

| Field | Choices | Default | Effect | Needs Upayan |
|---|---|---|---|---|
| `routes[].host` | `<label>.upayan.dev`, one label | empty | The public HTTPS host. Leave the list empty for no route | No |
| `routes[].service` | Service name as rendered | empty | The Service behind the host | No |
| `routes[].port` | port number | `0` | The Service port | No |
| `routes[].websocket` | `true`, `false` | `false` | Records that the app uses WebSockets. Traefik passes them through | No |
| `routes[].scale_to_zero` | `true`, `false` | `false` | The KEDA HTTP add-on scales the workload to zero when it is idle. The next request waits until the app starts again. The add-on is not installed now | Yes, he installs the add-on first |
| `routes[].login_protected` | `true`, `false` | `false` | Cloudflare Access asks for a login before the request reaches the app | Yes |
| `cors_origins` | list of browser origins | `[]` | Goes into the cluster values, if your app reads a CORS allowlist from env | No |
| `client_ip_header` | header name, for example `cf-connecting-ip` | empty | Goes into the cluster values, if your app has an opt-in client IP header setting | No |

### `storage`

One row per volume. Leave the list empty for no storage.

| Field | Choices | Default | Effect | Needs Upayan |
|---|---|---|---|---|
| `component` | for example `postgres` | empty | Names the PV `<app>-<component>-vps` and the host dir `/srv/data/<app>-<component>` | No |
| `kind` | `retained`, `scratch` | `retained` | `retained` is a static PV that survives deletion and can be backed up. `scratch` uses `local-path` and is deleted with the claim | Yes, for `retained` |
| `size` | for example `1Gi` | `1Gi` | The PV and claim size | No |
| `claim_name` | exact PVC name | empty | The PV `claimRef`. It must match what your source renders | No |
| `run_as_uid` | number | `0` | The user ID that owns the host dir, `retained` only | Yes |
| `run_as_gid` | number | `0` | The group ID that owns the host dir, `retained` only | Yes |
| `backup` | `none`, `C`, `A` | `none` | `C` is daily. `A` is every 30 min. Upayan registers every backup on the server. `A` also needs his approval first, so ask [Upayan](mailto:mail@upayan.dev) before you choose it | Yes, for `C` and `A` |
| `engine` | `postgres`, `mongo`, `file` | `file` | How the host backup reads the data | Yes, if backed up |
| `workload` | StatefulSet or Deployment name | empty | `postgres` and `mongo` only. The backup runs its dump in this workload | Yes, if backed up |

### `secrets`

| Field | Choices | Default | Effect | Needs Upayan |
|---|---|---|---|---|
| `mode` | `none`, `owner-encrypted`, `tenant-held` | `none` | `owner-encrypted`: you send the values privately and Upayan encrypts them. `tenant-held`: you encrypt them yourself with your own age key. Upayan's key cannot read them | Yes, for `owner-encrypted` |
| `secret_name` | Secret name | empty, which means `<app>-secrets` | The Secret that your source references through `existingSecret` | No |
| `keys` | key names | `[]` | The keys of that Secret. Never put values here | No |
| `tenant_age_recipient` | `age1...` public key | empty | `tenant-held` only. Your key and the cluster key are the only recipients of this one file | Yes, he reviews the `.sops.yaml` rule |

### `config`

| Field | Choices | Default | Effect | Needs Upayan |
|---|---|---|---|---|
| `config` | map of `KEY: value` | `{}` | Non-secret values that name this cluster. They go into the cluster values, never into your repo | No |

### `runtime`

| Field | Choices | Default | Effect | Needs Upayan |
|---|---|---|---|---|
| `replicas` | number | `1` | The workload replica count | No |
| `priority` | `low`, `default` | `low` | `low` maps to `low-priority`. Ask [Upayan](mailto:mail@upayan.dev) before you choose `default` | Yes, for `default` |
| `requests.cpu` | for example `100m` | `100m` | Total CPU requests of all containers | Yes, above the budget |
| `requests.memory` | for example `256Mi` | `256Mi` | Total memory requests of all containers | Yes, above the budget |
| `limits.cpu` | for example `500m` | `500m` | Total CPU limits of all containers | Yes, above the budget |
| `limits.memory` | for example `512Mi` | `512Mi` | Total memory limits of all containers | Yes, above the budget |
| `extra_kinds` | namespaced kinds, for example `batch/CronJob` | `[]` | Adds kinds to the workload project. Give a reason for each | Yes |
| `budget_exception` | free text | empty | The reason to exceed the budget | Yes |

## 6. Budget

The default budget is the total per app, for all containers:

| Item | Requests | Limits |
|---|---|---|
| CPU | 100m | 500m |
| Memory | 256Mi | 512Mi |
| Storage | 5Gi in total | |

To use more, give a reason in `runtime.budget_exception` and ask [Upayan](mailto:mail@upayan.dev) for approval. On 2026-12-24, pods had requested about 97% of the node's memory. Upayan can ask you to use `scale_to_zero`. The default priority is `low-priority`. These numbers are limits that this guide sets. No quota enforces them.

## 7. Not available

- TCP or UDP ports, NodePort, LoadBalancer and hostPort.
- `hostPath` volumes in pods.
- Cluster-scoped kinds.
- Hostnames outside `*.upayan.dev`, or hostnames with two labels below `upayan.dev`.
- GPUs and non-`amd64` images.
- High availability. The cluster has one node.
- Managed databases. Bundle your own database in your source.
- `kubectl` or Argo CD UI access. Ask [Upayan](mailto:mail@upayan.dev) for the status and the logs.

## 8. Source requirements

These requirements come from the krikbuzz onboarding. They keep your source generic and let the cluster set its own values.

### All shapes

- Read config from environment variables. See [12-factor config](https://12factor.net/config).
- Listen on `0.0.0.0`.
- Expose a health endpoint.
- Shut down cleanly on SIGTERM.
- Log to stdout.
- Run as non-root, with `allowPrivilegeEscalation: false`, `capabilities.drop: [ALL]` and `seccompProfile: RuntimeDefault`. See [Pod Security Standards](https://kubernetes.io/docs/concepts/security/pod-security-standards/).
- Build for `linux/amd64`.
- Publish a public GHCR package with the tracked tag on every push to the default branch. Use a private package only if Upayan agrees first.
- If your app runs behind a proxy, add an opt-in client IP header setting (for example `CLIENT_IP_HEADER`). Read a CORS allowlist from env.

### Helm shapes

- Do not use Helm `lookup` or random generated secrets on the render path. Argo CD runs `helm template`. Give every secret an `existingSecret` value and a `keys` value.
- Keep the image `repository` and `tag` as separate values. The tag must accept `<tag>@sha256:<digest>`.
- Give the Ingress the values `enabled`, `className`, `host`, `annotations` (null-able) and optional TLS.
- Give persistence the values `size` and `storageClassName`. Render each only when it is not empty. Keep claim names stable.
- Make `networkPolicy.enabled` and the ingress-controller namespace labels into chart values.
- Make `resources`, `nodeSelector`, `affinity`, `tolerations`, `priorityClassName`, `imagePullSecrets` and the security contexts into chart values.
- Ship a `values.schema.json`.
- Keep resource names stable for a given release name.
- Render only the allowed kinds in section 9.
- Run `helm lint`, `helm template` plus `kubeconform -strict` in CI. An install test on a [kind](https://kind.sigs.k8s.io/) cluster is optional.

See the [Helm chart best practices](https://helm.sh/docs/chart_best_practices/).

### `kustomize-git`

- Do not add `Namespace` objects. Do not hard-code `namespace:`.
- Use generic placeholder hosts, for example `app.example.com`. The cluster patches them.
- Image references must match `<alias>.kustomize.image-name`.
- Run `kubectl kustomize` plus `kubeconform` in CI.

## 9. Cluster PR file set

Copy each reference file from this repo. Replace `krikbuzz` with your `<app>`. Templates use `<placeholder>` names only.

### Files for every shape except `cluster-kustomize`

**Base project** `k8s/argocd/projects/<app>-base.yaml`:

```yaml
apiVersion: argoproj.io/v1alpha1
kind: AppProject
metadata:
  name: <app>-base
  namespace: argocd
  annotations:
    argocd.argoproj.io/sync-options: Delete=false,Prune=false
    argocd.argoproj.io/sync-wave: '-2'
spec:
  description: Cluster-owned base of the <app> tenant. Namespace, PersistentVolume, Secret and
    routing objects, sourced only from this repository.
  sourceRepos:
  - https://github.com/upayanmazumder/cluster
  destinations:
  - server: https://kubernetes.default.svc
    namespace: <app>
  clusterResourceWhitelist:
  - group: ''
    kind: Namespace
  - group: ''
    kind: PersistentVolume
  namespaceResourceWhitelist:
  - group: ''
    kind: Secret
  - group: networking.k8s.io
    kind: NetworkPolicy
  - group: http.keda.sh
    kind: HTTPScaledObject
  orphanedResources:
    warn: true
```

**Workload project** `k8s/argocd/projects/<app>.yaml`: copy `k8s/argocd/projects/krikbuzz.yaml`.

- Set `sourceRepos` to your repo. For `helm-repo`, set it to the Helm repo URL.
- The Helm shapes also list `https://github.com/upayanmazumder/cluster` in `sourceRepos`. It is the `$values` source.
- Set `clusterResourceWhitelist: []`.
- The namespaced kinds are ConfigMap, Service, ServiceAccount, PersistentVolumeClaim, Pod, Deployment, StatefulSet, ReplicaSet, ControllerRevision, Ingress and NetworkPolicy. Add the kinds of `runtime.extra_kinds`.
- Never add Secret. The base project holds it.

**Base Application** `k8s/argocd/applications/apps/<app>-secrets.yaml`: copy `k8s/argocd/applications/apps/krikbuzz-secrets.yaml`. Set `spec.project` to `<app>-base`. Keep the name `<app>-secrets` even when you have no secrets. That name is the repo convention for the tenant base.

**Base directory** `k8s/apps/<app>/`:

- `kustomization.yaml`: copy the krikbuzz file. Set `namespace: <app>`. Keep the component `../../components/namespace-baseline` and the `namespace.yaml` patch.
- `namespace.yaml`: copy the krikbuzz file as it is. It adds sync wave `-2` to the namespace.
- `persistentvolume.yaml`, for `retained` storage only: copy the krikbuzz file. Set the name to `<app>-<component>-vps`. Keep `storageClassName: hostpath-retain`. Set `claimRef` to `<app>/<claim_name>`. Set the hostPath to `/srv/data/<app>-<component>`. Keep `Retain` and node `vps`.
- `secret-generator.yaml` and `secrets.sops.yaml`, when `secrets.mode` is not `none`. See the secrets subsection below.
- `httpscaledobject.yaml` and `networkpolicy-keda.yaml`, when a route has `scale_to_zero`. See the scale-to-zero subsection below.

### `helm-git` and `helm-repo`

**Cluster values** `k8s/apps/<app>/values/<app>.yaml`. This file holds only cluster values. Use the value keys of your chart. Start from the krikbuzz file:

- the host, `className: traefik` and the annotation `traefik.ingress.kubernetes.io/router.entrypoints: websecure`
- no TLS block. Traefik serves the `*.upayan.dev` default certificate.
- `storageClassName: hostpath-retain` for `retained` storage
- the `existingSecret` values
- `ingressControllerNamespaceLabels` set to `kubernetes.io/metadata.name: kube-system`
- `config`, `cors_origins` and `client_ip_header` from the intake

**Image pins** `k8s/apps/<app>/values/images.yaml`: the repository and the tag `<track>@sha256:<current digest>`. Look up the current digest anonymously:

```bash
t=$(curl -s "https://ghcr.io/token?scope=repository:<owner>/<image>:pull" | jq -r .token)
curl -sI -H "Authorization: Bearer $t" -H "Accept: application/vnd.oci.image.index.v1+json, application/vnd.docker.distribution.manifest.list.v2+json, application/vnd.oci.image.manifest.v1+json, application/vnd.docker.distribution.manifest.v2+json" https://ghcr.io/v2/<owner>/<image>/manifests/<track> | grep -i docker-content-digest
```

**Workload Application** `k8s/argocd/applications/apps/<app>.yaml`, for `helm-git`:

```yaml
apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: <app>
  namespace: argocd
  annotations:
    argocd.argoproj.io/sync-options: Delete=false,Prune=false
    argocd-image-updater.argoproj.io/image-list: "<alias>=<repository>:<track>"
    argocd-image-updater.argoproj.io/<alias>.update-strategy: digest
    argocd-image-updater.argoproj.io/<alias>.helm.image-name: <helm_repository_key>
    argocd-image-updater.argoproj.io/<alias>.helm.image-tag: <helm_tag_key>
    argocd-image-updater.argoproj.io/write-back-method: "git:secret:argocd/git-creds-updater"
    argocd-image-updater.argoproj.io/write-back-target: "helmvalues:/k8s/apps/<app>/values/images.yaml"
    argocd-image-updater.argoproj.io/git-repository: git@github.com:upayanmazumder/cluster.git
    argocd-image-updater.argoproj.io/git-branch: main
spec:
  project: <app>
  sources:
    - repoURL: <repo>
      targetRevision: <revision>
      path: <path>
      helm:
        releaseName: <release_name>
        valueFiles:
          - $values/k8s/apps/<app>/values/<app>.yaml
          - $values/k8s/apps/<app>/values/images.yaml
    - repoURL: https://github.com/upayanmazumder/cluster
      targetRevision: main
      ref: values
  destination:
    server: https://kubernetes.default.svc
    namespace: <app>
  syncPolicy:
    automated: {prune: true, selfHeal: true}
    syncOptions: [ServerSideApply=true]
```

- Add one `<alias>.update-strategy`, one `<alias>.helm.image-name` and one `<alias>.helm.image-tag` per image. `image-list` is a comma-joined list of `<alias>=<repository>:<track>`.
- For the `semver` strategy, use `<alias>=<repository>:<semver_constraint>` in `image-list` and `update-strategy: semver`. See the [update strategies](https://argocd-image-updater.readthedocs.io/en/stable/basics/update-strategies/).
- If your source has a StatefulSet with `volumeClaimTemplates`, copy the `ignoreDifferences` block of `k8s/argocd/applications/apps/krikbuzz.yaml`. Rename it to your StatefulSet. Leave the block out otherwise.
- With `scale_to_zero`, add an `ignoreDifferences` entry on `/spec/replicas` for that Deployment. Add `RespectIgnoreDifferences=true` to `syncOptions`.

For `helm-repo`, use the same Application. In the first source, set `repoURL: <chart_repo>`, `chart: <chart>` and `targetRevision: <revision>`. Remove `path`.

### `kustomize-git`

You need no values files. The cluster values go into inline patches in the Application. Noodle writes the pins on the Application object.

**Workload Application** `k8s/argocd/applications/apps/<app>.yaml`:

```yaml
apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: <app>
  namespace: argocd
  annotations:
    argocd.argoproj.io/sync-options: Delete=false,Prune=false
    argocd-image-updater.argoproj.io/image-list: "<alias>=<repository>:<track>"
    argocd-image-updater.argoproj.io/<alias>.update-strategy: digest
    argocd-image-updater.argoproj.io/<alias>.kustomize.image-name: <repository>
    argocd-image-updater.argoproj.io/write-back-method: argocd
spec:
  project: <app>
  source:
    repoURL: <repo>
    targetRevision: <revision>
    path: <path>
    kustomize:
      patches:
      - target:
          kind: Ingress
          name: <ingress-name>
        patch: |-
          - op: replace
            path: /spec/rules/0/host
            value: <host>
  destination:
    server: https://kubernetes.default.svc
    namespace: <app>
  syncPolicy:
    automated:
      prune: true
      selfHeal: true
    syncOptions:
    - ServerSideApply=true
```

See `k8s/argocd/applications/apps/adhigrahan-radar.yaml` for a live example of the `argocd` write-back.

### `cluster-kustomize`

You write the manifests in `k8s/apps/<app>/` of this repo. This shape has no `<app>-base` or `<app>` projects. It uses the shared `apps` project.

- Copy `k8s/apps/mochi/` for a simple app. For an app with KEDA, no app in this repo has this shape now. The retired app `learning-react` is the example, at commit `28fccb3`: [`learning-react/`](https://github.com/upayanmazumder/cluster/tree/28fccb3/k8s/apps/learning-react).
- With one image, copy `k8s/argocd/applications/apps/memory-book-backend.yaml` (project `apps`). Add a destination for `<app>` to `k8s/argocd/projects/apps.yaml`.
- With several images, write an explicit Application in `k8s/argocd/applications/apps/` (project `apps`). Add the project destination. No app in this repo has this shape now. The retired app `batch-autopsy` is the example, at commit `fb868cc`: [`batch-autopsy.yaml`](https://github.com/upayanmazumder/cluster/blob/fb868cc/k8s/argocd/applications/apps/batch-autopsy.yaml). It uses one `image-list` entry per image, with an `update-strategy` and a `kustomize.image-name` annotation for each alias.

### Every shape

Add an entry to `spec.applicationRefs` in `k8s/platform/argocd-image-updater/image-updater.yaml`. Noodle never updates an Application that is not on this list.

```yaml
    # <app>: digest of <track>, <write-back method>.
    - namePattern: <app>
      useAnnotations: true
```

### `helm-git` with a public repo

Append `| https://github.com/<owner>/<repo>` to the `case "$repo"` allowlist in `scripts/helm-template-all.sh`. CI then renders your chart with the cluster values.

### Scale to zero

The KEDA HTTP add-on is not installed now, because no app used it. Ask [Upayan](mailto:mail@upayan.dev) to install it again before you use this option. Its files are at commit `28fccb3`: [the Application](https://github.com/upayanmazumder/cluster/blob/28fccb3/k8s/argocd/applications/platform/keda-add-ons-http.yaml) and [the values](https://github.com/upayanmazumder/cluster/blob/28fccb3/k8s/platform/keda-add-ons-http/values.yaml).

- Add a host rule to the shared KEDA route Ingress. No app uses it now, so it is not on `main`. Restore [`k8s/platform/keda-add-ons-http-routes/`](https://github.com/upayanmazumder/cluster/tree/28fccb3/k8s/platform/keda-add-ons-http-routes) and [its Application](https://github.com/upayanmazumder/cluster/blob/28fccb3/k8s/argocd/applications/platform/keda-add-ons-http-routes.yaml) from commit `28fccb3`. Keep only your host rule.
- Disable the Ingress of your source for that host.
- `k8s/apps/<app>/httpscaledobject.yaml`: copy [`httpscaledobject.yaml`](https://github.com/upayanmazumder/cluster/blob/28fccb3/k8s/apps/learning-react/httpscaledobject.yaml). Set the host, the Deployment, the Service and the port.
- `k8s/apps/<app>/networkpolicy-keda.yaml`: allow traffic on the Service port from pods with the label `app.kubernetes.io/component: interceptor` in namespace `keda`. Copy that rule from [`networkpolicy.yaml`](https://github.com/upayanmazumder/cluster/blob/28fccb3/k8s/apps/learning-react/networkpolicy.yaml).

See the [KEDA HTTP add-on](https://github.com/kedacore/http-add-on).

### Retained storage

- Add an entry to the `data_volume_tenant_dirs` list in `ansible/roles/data_volume/defaults/main.yml`. Give `path`, `owner` (`run_as_uid`), `group` (`run_as_gid`) and mode `"0700"`.
- If `backup` is not `none`, add an entry to `ansible/files/backup-targets.yaml`. Give `namespace`, `workload`, `engine` and `class`. For `engine: file`, also give `path`.

### Secrets, `tenant-held`

Insert a rule in `.sops.yaml` **above** the generic rule `k8s/.*secrets\.sops\.ya?ml$`. SOPS uses the first rule that matches.

```yaml
  - path_regex: k8s/apps/<app>/secrets\.sops\.ya?ml$
    encrypted_regex: ^(data|stringData)$
    age: >-
      age13yvwrz6cvg8cwq78m6jvy9mndjdyuv0k3kh0du72v28puqcuafms8p28gr,
      <tenant_age_recipient>
```

Do not add Upayan's key. CI fails when the recipients of a file differ from its rule.

**Your age key.** Generate a key once with this command:

```bash
mkdir -p ~/.config/sops/age && age-keygen -pq=false >> ~/.config/sops/age/keys.txt && chmod 600 ~/.config/sops/age/keys.txt
```

The flag `-pq=false` makes a classic X25519 key. Its public key starts with `age1` and has 62 characters. If your age version rejects `-pq=false`, remove the flag. That version already makes this key type. On macOS, the default path is `~/Library/Application Support/sops/age/keys.txt`. You can also set `SOPS_AGE_KEY_FILE`. Print the public key with `age-keygen -y <key file>`. Keep a copy of the key file in a password manager. If Upayan generated the key for you, save the file he sent at that path.

Encrypt with no plaintext in the repo:

1. Write the Secret manifest to a temp file outside the repo, for example `/tmp/<file>`.
2. Run `sops --encrypt --filename-override k8s/apps/<app>/secrets.sops.yaml /tmp/<file> > k8s/apps/<app>/secrets.sops.yaml`.
3. Run `shred -u /tmp/<file>`.

You need SOPS 3.9 or later for `--filename-override`. The cluster uses SOPS 3.13.3. Copy `secret-generator.yaml` from krikbuzz and add it to `generators:` in `kustomization.yaml`.

### Secrets, `owner-encrypted`

- Add `secret-generator.yaml` and the `generators:` entry. Do not add `secrets.sops.yaml`. Upayan adds it.
- List the key names in the PR.
- Send the values to Upayan privately, for example with a password-manager share. Never send them through GitHub.

### Changelog

Add an entry to `changelog/YYYY-MM.md` in the same commit. Use the Actor `tenant agent (<github>)`. Follow the [changelog format](https://github.com/upayanmazumder/cluster/blob/main/.claude/skills/changelog/SKILL.md).

## 10. Open the PR

1. Fork `upayanmazumder/cluster`.
2. Use the branch `onboard/<app>`.
3. Fill in the [PR template](https://github.com/upayanmazumder/cluster/blob/main/.github/PULL_REQUEST_TEMPLATE/tenant-onboarding.md) and save it as a file.
4. Run this command:

```bash
gh pr create --repo upayanmazumder/cluster --head <github>:onboard/<app> --title "feat(<app>): onboarded <app>" --body-file <filled template>
```

Two checks fail on fork PRs by design: `kustomize-and-schema` and `redaction`. They need repository secrets, and GitHub gives no secrets to a fork PR. Upayan pushes your branch to the base repo and continues the PR from there.

## 11. After merge

Upayan does the steps on the server and sends you the webhook secret. Then add the GHCR webhook in your repo, at Settings > Webhooks:

- Payload URL: `https://argocd.upayan.dev/image-updater/webhook?type=ghcr.io`
- Content type: `application/json`
- Secret: the value from Upayan
- Events: the **Packages** event only
- SSL verification: on

A ping returns 400 by design. Check that the first `package` delivery returns 200.

## 12. Day 2

- New images deploy automatically.
- Chart or manifest changes in your repo deploy on the next Argo CD poll.
- A values change is a cluster PR on `k8s/apps/<app>/values/<app>.yaml`.
- To change a tenant-held secret, follow "Update your tenant-held secrets" below. To rotate an owner-encrypted secret, send the new values to Upayan. In both cases, he restarts the workload, because a Secret change does not restart the pods.
- Never rename chart value keys or resource names that the cluster values or the PV `claimRef` use.
- To remove your app from the cluster, ask [Upayan](mailto:mail@upayan.dev). He keeps the Namespace and the PV data.

### Update your tenant-held secrets

1. Sync your fork:

   ```bash
   gh repo sync <github>/cluster --source upayanmazumder/cluster
   ```

2. Create the branch `secrets/<app>-<topic>` from `main`.
3. Edit the file. SOPS needs your key at the default path or in `SOPS_AGE_KEY_FILE`:

   ```bash
   sops edit k8s/apps/<app>/secrets.sops.yaml
   ```

   SOPS keeps the recipients. Never run `sops updatekeys` or `sops --encrypt` with other recipients on this file.
4. A new key also needs the matching `existingSecret` key value in your chart or in `k8s/apps/<app>/values/<app>.yaml`. Removing a key that the workload reads breaks the pod start.
5. Check the key names only, never the values, and run the secrets check. Expect it to pass:

   ```bash
   sops -d k8s/apps/<app>/secrets.sops.yaml | yq '.stringData | keys'
   bash scripts/check-secrets.sh
   ```

6. Add a changelog entry with the Actor `tenant (<github>)` in the same commit.
7. Open the PR:

   ```bash
   gh pr create --repo upayanmazumder/cluster --head <github>:secrets/<app>-<topic> \
     --title "chore(<app>): updated the <app> secrets"
   ```

   The body lists the changed key names (never values), the checks you ran, and whether a restart is needed.
8. Two checks fail on fork PRs by design. Upayan re-pushes, merges and restarts the workload.

If you lose your key, tell Upayan. He re-encrypts the file to your new public key. If your key leaks, tell Upayan at once and send him a new public key. He replaces the leaked key in the rule and in the file first. Then you rotate every value in the file. New values alone do not help, because the leaked key can still decrypt them.

### Keep the secrets in your own repo (later)

The cluster reads only `k8s/apps/<app>/secrets.sops.yaml` in this repo. You may keep your own copy in your repo, encrypted to your key only. The cluster does not read that copy. To move the source of the Secret into your repo, you need three things. Your repo's `.sops.yaml` must name the cluster key. A base Application must read your repo. A new ADR must allow it, because ADR 0011 forbids cluster age recipients in tenant repos. Ask Upayan first.

## 13. Build your prompt

- Open the [prompt builder](https://cluster.upayan.dev/onboarding/builder.html). Its address is `https://cluster.upayan.dev/onboarding/builder.html`.
- Or copy the [agent prompt](agent-prompt.md) and fill in the intake by hand.

## 14. References

The cluster runs k3s v1.34.4+k3s1, Argo CD v3.5.5, Argo CD Image Updater v1.3.1 (chart 1.3.2), Traefik 3.6.7 and KEDA 2.21.0. Use the docs for these versions.

- Argo CD:
  [multiple sources](https://argo-cd.readthedocs.io/en/stable/user-guide/multiple_sources/),
  [Helm](https://argo-cd.readthedocs.io/en/stable/user-guide/helm/),
  [Kustomize](https://argo-cd.readthedocs.io/en/stable/user-guide/kustomize/),
  [sync waves](https://argo-cd.readthedocs.io/en/stable/user-guide/sync-waves/),
  [diffing](https://argo-cd.readthedocs.io/en/stable/user-guide/diffing/),
  [sync options](https://argo-cd.readthedocs.io/en/stable/user-guide/sync-options/).
- Argo CD Image Updater:
  [update strategies](https://argocd-image-updater.readthedocs.io/en/stable/basics/update-strategies/),
  [update methods](https://argocd-image-updater.readthedocs.io/en/stable/basics/update-methods/),
  [webhook](https://argocd-image-updater.readthedocs.io/en/stable/configuration/webhook/),
  [images](https://argocd-image-updater.readthedocs.io/en/stable/configuration/images/).
- Helm:
  [chart best practices](https://helm.sh/docs/chart_best_practices/),
  [charts](https://helm.sh/docs/topics/charts/).
- Kubernetes:
  [Pod Security Standards](https://kubernetes.io/docs/concepts/security/pod-security-standards/),
  [network policies](https://kubernetes.io/docs/concepts/services-networking/network-policies/),
  [resource management](https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/).
- Traefik: [Kubernetes Ingress](https://doc.traefik.io/traefik/routing/providers/kubernetes-ingress/).
- KEDA: [HTTP add-on](https://github.com/kedacore/http-add-on).
- Secrets: [SOPS](https://getsops.io/docs/), [age](https://github.com/FiloSottile/age).
- GitHub:
  [container registry](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry),
  [package visibility](https://docs.github.com/en/packages/learn-github-packages/configuring-a-packages-access-control-and-visibility),
  [webhook events](https://docs.github.com/en/webhooks/webhook-events-and-payloads#package),
  [PR from a fork](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/proposing-changes-to-your-work-with-pull-requests/creating-a-pull-request-from-a-fork).
- Image builds:
  [docker/build-push-action](https://github.com/docker/build-push-action),
  [docker/metadata-action](https://github.com/docker/metadata-action),
  [Docker build best practices](https://docs.docker.com/build/building/best-practices/).
- Cloudflare: [HTTP headers](https://developers.cloudflare.com/fundamentals/reference/http-headers/).
- Testing:
  [kubeconform](https://github.com/yannh/kubeconform),
  [chart-testing](https://github.com/helm/chart-testing),
  [kind](https://kind.sigs.k8s.io/).
- App design: [12-factor config](https://12factor.net/config).
