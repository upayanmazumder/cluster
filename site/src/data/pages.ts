// Search and link-preview text for each file in docs/. It is here and not in the Markdown files, because
// GitHub shows front matter as a table. The build stops if a file has no entry here.
export const pages: Record<string, { description: string; title?: string }> = {
  "README.md": {
    title: "Documentation index",
    description:
      "Index of every page about the cluster: architecture, storage, backups, networking, runbooks and tenant onboarding.",
  },
  "onboarding/README.md": {
    description:
      "How to host your app on the cluster: what you get, the rules, every option, the size limits and the pull request to open.",
  },
  "onboarding/agent-prompt.md": {
    description:
      "The full prompt that a coding agent follows to put your app on the cluster, with the intake form to fill in.",
  },
  "architecture.md": {
    description:
      "How the cluster is built: Cloudflare, the Hetzner server, k3s, Argo CD, storage and backups, and what is still planned.",
  },
  "backups.md": {
    description:
      "What the cluster backs up, how often, where the copies are, and how the restore drill checks them.",
  },
  "certificates.md": {
    description:
      "How TLS works on the cluster: the Cloudflare Origin CA wildcard, the k3s certificate, and how to rotate them.",
  },
  "disaster-recovery.md": {
    description:
      "What can fail on the cluster, how much data each failure can lose, and the way to recover from it.",
  },
  "inventory.md": {
    description:
      "Reference sheet for the vps server: hardware, IP address, volumes, versions and Cloudflare settings.",
  },
  "maintenance.md": {
    description: "Routine work on the cluster: patching, disk space, certificates and who owns which part.",
  },
  "monitoring.md": {
    description:
      "Prometheus, Grafana, Loki and Alertmanager on the cluster: dashboards, alert rules and access.",
  },
  "networking.md": {
    description:
      "How traffic reaches the cluster: firewall, Tailscale, Cloudflare, ingress routes and network policies.",
  },
  "ports.md": {
    description: "Every port that the vps server opens, what uses it and who can reach it.",
  },
  "secrets.md": {
    description:
      "How the cluster encrypts secrets with SOPS and age, where each Secret is, and which exist only on the server.",
  },
  "storage.md": {
    description: "Every dataset on the cluster: its volume, size, reclaim policy and backup.",
  },
  "upgrade-policy.md": {
    description:
      "When and how the cluster upgrades the operating system, k3s, Argo CD, Helm charts and images.",
  },
  "adr/README.md": {
    description:
      "Why the cluster is built this way: every decision, its status and the options that were rejected.",
  },
  "adr/0001-gitops-argocd.md": {
    description:
      "Why Argo CD deploys everything on the cluster from one Git repository, with the app-of-apps pattern.",
  },
  "adr/0002-sops-age-ksops.md": {
    description:
      "Why secrets are in Git, encrypted with SOPS and age, and how Argo CD decrypts them with ksops.",
  },
  "adr/0003-tenant-model.md": {
    description:
      "How the first tenant shares the cluster, and which repository owns which part of the deployment.",
  },
  "adr/0004-origin-ca-tlsstore.md": {
    description:
      "Why one Cloudflare Origin CA certificate in a Traefik TLSStore serves every host, without cert-manager.",
  },
  "adr/0005-static-pv-srv-data.md": {
    description:
      "Why important data has its own disk at /srv/data and static volumes that Kubernetes never deletes.",
  },
  "adr/0006-host-restic-backups.md": {
    description: "Why restic runs on the server itself and not as a job in the cluster.",
  },
  "adr/0007-keda-scale-to-zero.md": {
    description: "Why quiet apps stop when nobody uses them, and how KEDA starts them on the first request.",
  },
  "adr/0008-traefik-k3s-bundled.md": {
    description: "Why the cluster keeps the Traefik that comes with k3s, and how it is configured.",
  },
  "adr/0009-vcap-postgres-public-ports.md": {
    description:
      "The decision about public access to the VCAP Postgres databases, with the controls that it required.",
  },
  "adr/0010-gitorgasm-image-signatures.md": {
    description:
      "How the cluster checks that gitorgasm images come from the correct build, with a Sigstore controller.",
  },
  "adr/0011-tenant-onboarding-contract.md": {
    description:
      "The agreement for hosted apps: what is in your repository, what is in the cluster repository, and who does what.",
  },
  "adr/0012-tenant-held-secrets-exclude-owner-key.md": {
    description:
      "Why a tenant-held secret file is encrypted to the tenant key and the cluster key, and not to Upayan's key.",
  },
  "runbooks/add-port.md": {
    description: "Steps to open a new public port on the cluster: registry, firewall, Traefik and checks.",
  },
  "runbooks/ingest-corpus.md": {
    description:
      "What the deleted job for the ICAR-CRIDA contingency plans did, and how to load the documents again.",
  },
  "runbooks/onboard-tenant.md": {
    description: "Steps to review, merge and finish a pull request that adds a hosted app to the cluster.",
  },
  "runbooks/recover-k3s.md": {
    description:
      "Steps to restore the k3s control plane from an etcd snapshot when the server itself still works.",
  },
  "runbooks/recover-vm.md": {
    description: "Steps to rebuild the cluster on a new Hetzner server after the old one is lost.",
  },
  "runbooks/restore-minio.md": {
    description:
      "Steps to get files back from the retired MinIO storage of vcap-dev, vcap-staging and bitvault.",
  },
  "runbooks/restore-mongo.md": {
    description: "Steps to get the retired rankstack MongoDB data back from a backup.",
  },
  "runbooks/restore-postgres.md": {
    description: "Steps to restore a Postgres database from a dump or from a copy of its data directory.",
  },
  "runbooks/rotate-certificates.md": {
    description: "Steps to replace the wildcard certificate of upayan.dev or the k3s certificate.",
  },
  "runbooks/rotate-postgres-passwords.md": {
    description:
      "Steps to change the password of a live Postgres database, keep the apps working, check it and go back.",
  },
  "runbooks/rotate-secrets.md": {
    description:
      "Steps to replace each kind of secret on the cluster, and to check that the old one no longer works.",
  },
  "runbooks/vcap-postgres-access.md": {
    description: "Notice: outside access to the VCAP v2 Postgres databases ended on 2026-10-23.",
  },
  "runbooks/vcap-v1-postgres-access.md": {
    description: "Notice: outside access to the VCAP v1 Postgres database ended on 2026-10-27.",
  },
  "assets/noodle/README.md": {
    description: "The ten poses of Noodle, the deploy bot of the cluster, and when to use each one.",
  },
};
