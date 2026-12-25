// Subdomains that were intentionally taken down. Shown by src/pages/unavailable.astro
// when Traefik redirects ?name=<subdomain> here.
//
// Add an entry keyed by the single-level subdomain only (for example "ks", not "ks.upayan.dev").
// Every link URL must start with https://. The build stops if a key or URL is invalid.
export interface RetiredLink {
  label: string;
  url: string;
}

export interface RetiredSite {
  /** Display name of the project or app. */
  project: string;
  /** Short sentence explaining why the domain is no longer online. */
  reason: string;
  /** Optional date when it was taken down (shown as-is). */
  retiredOn?: string;
  /** Optional repository or reference links to show as buttons. */
  links?: RetiredLink[];
}

export const retiredSites: Record<string, RetiredSite> = {
  ks: {
    project: "KodeSphere",
    reason: "This project has been taken down because its scope is complete.",
    retiredOn: "2026-12-24",
    links: [
      {
        label: "upayanmazumder/kodesphere",
        url: "https://github.com/upayanmazumder/kodesphere",
      },
    ],
  },
  kargo: {
    project: "Kargo",
    reason: "This project is complete and is no longer hosted here.",
    links: [
      {
        label: "gdgvit/kargo-backend",
        url: "https://github.com/gdgvit/kargo-backend",
      },
      {
        label: "gdgvit/kargo-frontend",
        url: "https://github.com/gdgvit/kargo-frontend",
      },
    ],
  },
  "status-page": {
    project: "Status Page",
    reason: "This app has been removed from the cluster and is no longer hosted here.",
    retiredOn: "2026-12-24",
  },
  "api-status-page": {
    project: "Status Page API",
    reason: "This API has been removed from the cluster and is no longer hosted here.",
    retiredOn: "2026-12-24",
  },
  prism: {
    project: "PRISM Streaming RAG",
    reason: "This demo has been removed from the cluster and is no longer hosted here.",
    retiredOn: "2026-12-24",
  },
  "batch-autopsy": {
    project: "Batch Autopsy",
    reason: "This app has been removed from the cluster and is no longer hosted here.",
    retiredOn: "2026-12-24",
  },
  "api-batch-autopsy": {
    project: "Batch Autopsy API",
    reason: "This API has been removed from the cluster and is no longer hosted here.",
    retiredOn: "2026-12-24",
  },
  "api-cas": {
    project: "CAS API",
    reason: "This API is no longer hosted on this cluster.",
    retiredOn: "2026-12-24",
  },
  "html-nodejs-web-dj": {
    project: "HTML / Node.js Demo",
    reason: "This learning project is no longer hosted on this cluster.",
    retiredOn: "2026-12-24",
  },
  bots: {
    project: "Learning Docker",
    reason: "This project is no longer hosted on this cluster.",
    retiredOn: "2026-12-24",
  },
  "api-smart-home-system": {
    project: "Smart Home System API",
    reason: "This API is no longer hosted on this cluster.",
    retiredOn: "2026-12-24",
  },
  bandit: {
    project: "Bandit",
    reason: "This app has been decommissioned and is no longer hosted here.",
    retiredOn: "2026-10-23",
  },
  "api-bandit": {
    project: "Bandit API",
    reason: "This API has been decommissioned and is no longer hosted here.",
    retiredOn: "2026-10-23",
  },
  "api-bitvault": {
    project: "BitVault API",
    reason: "This API has been decommissioned and is no longer hosted here.",
    retiredOn: "2026-10-23",
  },
  "api-kirro": {
    project: "Kirro API",
    reason: "This API has been decommissioned and is no longer hosted here.",
    retiredOn: "2026-10-23",
    links: [
      {
        label: "Cheetos-gif/kirro",
        url: "https://github.com/Cheetos-gif/kirro",
      },
    ],
  },
  "api-rankstack": {
    project: "RankStack API",
    reason: "This API has been decommissioned and the repository is archived.",
    retiredOn: "2026-10-23",
    links: [
      {
        label: "upayanmazumder/rankstack",
        url: "https://github.com/upayanmazumder/rankstack",
      },
    ],
  },
  "upayan-v5": {
    project: "upayan.dev v5",
    reason: "This older deployment has been retired and replaced by upayan.dev.",
    retiredOn: "2026-10-14",
    links: [
      {
        label: "Open upayan.dev",
        url: "https://upayan.dev",
      },
    ],
  },
  "api-upayan-v5": {
    project: "upayan.dev v5 API",
    reason: "This older API host has been retired and replaced by api.upayan.dev.",
    retiredOn: "2026-10-14",
    links: [
      {
        label: "Open upayan.dev",
        url: "https://upayan.dev",
      },
    ],
  },
  fihh: {
    project: "VCAP v2 (dev)",
    reason: "This development environment has been decommissioned and is no longer hosted here.",
    retiredOn: "2026-10-23",
  },
  vcap: {
    project: "VCAP",
    reason: "VCAP v1 and v2 have been retired from this cluster.",
    retiredOn: "2026-10-27",
  },
  "api-vcap": {
    project: "VCAP API",
    reason: "VCAP v1 and v2 have been retired from this cluster.",
    retiredOn: "2026-10-27",
  },
  keel: {
    project: "Keel",
    reason: "This updater service has been retired and replaced by Argo CD and Image Updater.",
    retiredOn: "2026-09-28",
  },
};
