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

export const RETIRED_NOTE =
  "I take down inactive apps to save server resources and keep hosting bills low. If you'd like to help keep projects like this running, you can sponsor me on GitHub.";

export const retiredSites: Record<string, RetiredSite> = {
  ks: {
    project: "KodeSphere",
    reason: "It's no longer in active development or use, so I took it down. You can still browse the code on GitHub.",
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
    reason: "It's no longer in active development or use, so I took it down. Both the backend and frontend repos are still on GitHub.",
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
    reason: "It's no longer in active use, so I took it down.",
    retiredOn: "2026-12-24",
  },
  "api-status-page": {
    project: "Status Page API",
    reason: "This backend is no longer in active use, so I took it down.",
    retiredOn: "2026-12-24",
  },
  prism: {
    project: "PRISM Streaming RAG",
    reason: "This demo is no longer in active use, so I took it down.",
    retiredOn: "2026-12-24",
  },
  "batch-autopsy": {
    project: "Batch Autopsy",
    reason: "It's no longer in active development or use, so I took it down.",
    retiredOn: "2026-12-24",
  },
  "api-batch-autopsy": {
    project: "Batch Autopsy API",
    reason: "This backend is no longer in active development or use, so I took it down.",
    retiredOn: "2026-12-24",
  },
  "api-cas": {
    project: "CAS API",
    reason: "This API is no longer in active use, so I took it down.",
    retiredOn: "2026-12-24",
  },
  "html-nodejs-web-dj": {
    project: "HTML / Node.js Demo",
    reason: "This learning project is no longer in active use, so I took it down.",
    retiredOn: "2026-12-24",
  },
  bots: {
    project: "Learning Docker",
    reason: "This project is no longer in active use, so I took it down.",
    retiredOn: "2026-12-24",
  },
  "api-smart-home-system": {
    project: "Smart Home System API",
    reason: "This API is no longer in active use, so I took it down.",
    retiredOn: "2026-12-24",
  },
  bandit: {
    project: "Bandit",
    reason: "It's no longer in active development or use, so I took it down.",
    retiredOn: "2026-10-23",
  },
  "api-bandit": {
    project: "Bandit API",
    reason: "This backend is no longer in active development or use, so I took it down.",
    retiredOn: "2026-10-23",
  },
  "api-bitvault": {
    project: "BitVault API",
    reason: "This API is no longer in active development or use, so I took it down.",
    retiredOn: "2026-10-23",
  },
  "api-kirro": {
    project: "Kirro API",
    reason: "This API is no longer in active use, so I took it down. You can still find the code on GitHub.",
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
    reason: "This API is no longer in active development or use, and the repository is archived on GitHub.",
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
    reason: "This older version is no longer used and has been replaced by upayan.dev.",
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
    reason: "This older API address is no longer used and has been replaced by api.upayan.dev.",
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
    reason: "This older dev environment is no longer in active use, so I took it down.",
    retiredOn: "2026-10-23",
  },
  vcap: {
    project: "VCAP",
    reason: "VCAP v1 and v2 are no longer in active use, so I took them down.",
    retiredOn: "2026-10-27",
  },
  "api-vcap": {
    project: "VCAP API",
    reason: "The VCAP v1 and v2 APIs are no longer in active use, so I took them down.",
    retiredOn: "2026-10-27",
  },
  keel: {
    project: "Keel",
    reason: "I retired this updater after switching to Argo CD and Image Updater.",
    retiredOn: "2026-09-28",
  },
};
