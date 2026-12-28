<p align="center">
  <img src="docs/assets/noodle/noodle-pfp.png" alt="Noodle, the cluster mascot: a round dough character in a blue cap" width="112">
</p>

<h1 align="center">cluster</h1>

<p align="center">
  The GitOps source of truth for a single-node k3s cluster on Hetzner Cloud in Germany.
</p>

<p align="center">
  <a href="https://cluster.upayan.dev">Docs site</a> |
  <a href="https://cluster.upayan.dev/onboarding/">Host your app</a> |
  <a href="docs/README.md">Operations docs</a> |
  <a href="docs/disaster-recovery.md">Disaster recovery</a>
</p>

## About

This repository describes the whole cluster: the server, the network edge, the platform services, and every hosted app.
All Kubernetes manifests are in `k8s/`.
Argo CD reads the `main` branch and applies each change to the cluster within three minutes.
A change reaches `main` only through a pull request with passing checks.

## How it fits together

![Overview of the cluster: visitors reach Cloudflare, the Hetzner Cloud Firewall admits only Cloudflare, and Traefik routes to the tenant apps in k3s. Argo CD pulls from GitHub. Admins use Tailscale. Backups go to Cloudflare R2.](docs/assets/diagrams/overview.svg)

- **Cloudflare** is the DNS and HTTPS proxy for every `*.upayan.dev` address. Cloudflare Access protects Argo CD and Grafana.
- **The Hetzner Cloud Firewall** lets only Cloudflare reach ports 80 and 443. Terraform manages it.
- **Traefik** receives the traffic with a Cloudflare Origin CA certificate and routes it to the apps.
- **Argo CD** applies the repository with the app-of-apps pattern.
- **Secrets** in git use SOPS and age encryption. The `ksops` plugin decrypts them in the cluster.
- **Backups** run on the host with restic. An hourly copy goes to Cloudflare R2.
- **Admin access** uses Tailscale only. No SSH port or Kubernetes API port is public.

## How a deploy works

![Deploy flow in five steps: you push, Noodle notices the new image, Noodle commits the digest, Argo CD syncs, and the pods roll out.](docs/assets/diagrams/deploy-flow.svg)

Noodle is the bot name of Argo CD Image Updater.
It commits image digest updates directly to `main`.
Do not revert these commits.

## Stack

| Layer | Tools |
|---|---|
| Host | Hetzner Cloud, Ubuntu 24.04, k3s, Ansible |
| Edge | Cloudflare, Traefik |
| GitOps | Argo CD, Argo CD Image Updater, KEDA |
| Secrets | SOPS, age, ksops |
| Image policy | Sigstore policy-controller |
| Monitoring | Prometheus, Grafana, Loki, Promtail |
| Backups | restic, Cloudflare R2 |
| Infrastructure | Terraform |
| Admin access | Tailscale |

## Repository layout

```text
k8s/
  bootstrap/       Root application manifest
  argocd/          AppProjects and Application definitions
  apps/            Application workloads
  platform/        Cluster platform components
  monitoring/      Prometheus, Grafana, and Loki manifests
ansible/           Host configuration playbooks
docs/              Operational documentation and runbooks
site/              Astro project for the docs site, cluster.upayan.dev
scripts/           Validation and operational scripts
terraform/         Hetzner and Cloudflare resources
.claude/           Agent specifications and operational skills
```

## Make a change

1. Create a branch from `main`.
2. Edit the manifests under `k8s/`.
3. Add an entry to `changelog/YYYY-MM.md` in the same commit.
4. Push the branch and open a pull request.
5. Wait for all CI checks to pass.
6. Merge the pull request into `main`.

Argo CD then syncs the cluster. A direct push to `main` fails because branch protection requires the CI checks.

## Host your app

Tenants start on the docs site.
The [prompt builder](https://cluster.upayan.dev/onboarding/builder.html) asks a few questions about your app.
It gives you a prompt for your coding agent, which prepares the pull requests.
The [tenant guide](https://cluster.upayan.dev/onboarding/) explains the rules and the size limits.

## Documentation

- [Getting started](k8s/bootstrap/README.md)
- [Operations docs](docs/README.md)
- [Architecture](docs/architecture.md)
- [Networking](docs/networking.md)
- [Disaster recovery](docs/disaster-recovery.md)
- [VM recovery runbook](docs/runbooks/recover-vm.md)
- [Cluster recovery runbook](docs/runbooks/recover-k3s.md)
- [Repository guidelines](AGENTS.md)

## Security

Report a vulnerability through GitHub private vulnerability reporting.
Do not open a public issue. Read [SECURITY.md](SECURITY.md) for the details.

## License

[MIT](LICENSE)
