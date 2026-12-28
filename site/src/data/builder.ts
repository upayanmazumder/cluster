// Fields of the prompt builder. Each name matches the intake block in docs/onboarding/agent-prompt.md.
interface Common {
  name: string;
  label: string;
  hint?: string;
  /** The answer that shows this field. scripts/builder.js reads it. */
  show?: "repo" | "helm" | "helm-repo" | "tenant-held";
}
export interface Option {
  value: string;
  label: string;
}
/** `size` is the unit in millicores or MiB, so a change of unit keeps the amount. */
export interface Unit {
  unit: string;
  label: string;
  step: number;
  size: number;
}
/** `control` names the component in components/controls/. */
export type Field = Common &
  (
    | { control: "text"; value?: string; required?: boolean }
    | { control: "textarea" }
    | { control: "suggest"; value?: string; suggest: string[] }
    | { control: "number"; value: string; suggest?: string[] }
    | { control: "stepper"; value: string }
    | { control: "quantity"; value: string; units: Unit[] }
    | { control: "switch"; on?: boolean }
    | { control: "choice"; options: Option[]; stack?: boolean }
    | { control: "affix"; prefix?: string; suffix?: string; placeholder: string; required?: boolean }
    | { control: "list"; item: string; placeholder: string }
    | { control: "pairs"; item: string }
  );
export type FieldOf<C extends Field["control"]> = Extract<Field, { control: C }>;
export interface Section {
  /** The anchor of the section in the page */
  id: string;
  legend: string;
  /** One or two short sentences under the section title */
  intro: string;
  fields?: Field[];
  /** Fields that the user can add more than once */
  rows?: { kind: string; title: string; add: string; fields: Field[] };
}

const CPU: Unit[] = [
  { unit: "m", label: "m", step: 50, size: 1 },
  { unit: "", label: "cores", step: 0.5, size: 1000 },
];
const MEMORY: Unit[] = [
  { unit: "Mi", label: "Mi", step: 64, size: 1 },
  { unit: "Gi", label: "Gi", step: 1, size: 1024 },
];

export const sections: Section[] = [
  {
    id: "you",
    legend: "You",
    intro: "The GitHub account that owns the app.",
    fields: [
      {
        name: "tenant.github",
        label: "GitHub username",
        control: "text",
        hint: "Your username, not your email address.",
        required: true,
      },
      {
        name: "tenant.display_name",
        label: "Your name",
        control: "text",
      },
    ],
  },
  {
    id: "app",
    legend: "Your app",
    intro: "The name identifies the app in the cluster.",
    fields: [
      {
        name: "app.name",
        label: "App name",
        control: "text",
        hint: "3 to 30 lowercase letters, digits and hyphens. Start with a letter.",
        required: true,
      },
      {
        name: "app.summary",
        label: "What it does",
        control: "text",
        hint: "One sentence.",
      },
    ],
  },
  {
    id: "source",
    legend: "Where the app comes from",
    intro: "The files that ArgoCD uses to deploy your app.",
    fields: [
      {
        name: "source.shape",
        label: "How you deploy it",
        control: "choice",
        options: [
          {
            value: "helm-git",
            label: "Helm chart in my Git repository",
          },
          {
            value: "helm-repo",
            label: "Helm chart in a Helm repository",
          },
          {
            value: "kustomize-git",
            label: "Plain manifests or Kustomize",
          },
          {
            value: "cluster-kustomize",
            label: "I only have an image",
          },
        ],
        stack: true,
      },
      {
        name: "source.repo",
        label: "Git repository",
        control: "affix",
        hint: "Required for a chart, manifests or Kustomize in Git.",
        show: "repo",
        prefix: "https://github.com/",
        placeholder: "owner/repo",
      },
      {
        name: "source.visibility",
        label: "Repository access",
        control: "choice",
        options: [
          {
            value: "public",
            label: "Public",
          },
          {
            value: "private",
            label: "Private",
          },
        ],
        hint: "For a private repository, Upayan adds a read-only deploy key.",
      },
      {
        name: "source.revision",
        label: "Branch, tag or version",
        control: "suggest",
        hint: "For a Helm repository, enter the chart version.",
        value: "main",
        suggest: ["main", "master"],
      },
      {
        name: "source.path",
        label: "Folder in the repository",
        control: "text",
        hint: "The chart or Kustomize folder.",
        show: "repo",
      },
      {
        name: "source.chart_repo",
        label: "Helm repository",
        control: "affix",
        show: "helm-repo",
        prefix: "https://",
        placeholder: "",
      },
      {
        name: "source.chart",
        label: "Chart name",
        control: "text",
        show: "helm-repo",
      },
      {
        name: "source.release_name",
        label: "Helm release name",
        control: "text",
        hint: "Leave it empty to use the app name.",
        show: "helm",
      },
    ],
  },
  {
    id: "images",
    legend: "Container images",
    intro: "The images that your app runs. Noodle watches each image for new versions.",
    rows: {
      kind: "images",
      title: "Image",
      add: "Add another image",
      fields: [
        {
          name: "images.alias",
          label: "Short name",
          control: "text",
          hint: "Lowercase letters and digits.",
          value: "app",
        },
        {
          name: "images.repository",
          label: "Image",
          control: "affix",
          hint: "Use lowercase letters.",
          required: true,
          prefix: "ghcr.io/",
          placeholder: "owner/image",
        },
        {
          name: "images.track",
          label: "Tag to follow",
          control: "suggest",
          hint: "Noodle watches this tag for new images.",
          value: "main",
          suggest: ["main", "latest"],
        },
        {
          name: "images.strategy",
          label: "Update rule",
          control: "choice",
          options: [
            {
              value: "digest",
              label: "Every new image",
            },
            {
              value: "semver",
              label: "A version range",
            },
          ],
        },
        {
          name: "images.semver_constraint",
          label: "Version range",
          control: "text",
          hint: "Only with the version range rule. For example ^1.2.",
        },
        {
          name: "images.visibility",
          label: "Image access",
          control: "choice",
          options: [
            {
              value: "public",
              label: "Public",
            },
            {
              value: "private",
              label: "Private",
            },
          ],
          hint: "Ask Upayan before you use a private image, then give him read access.",
        },
        {
          name: "images.helm_repository_key",
          label: "Chart value for the image",
          control: "text",
          hint: "For example server.image.repository.",
          show: "helm",
        },
        {
          name: "images.helm_tag_key",
          label: "Chart value for the tag",
          control: "text",
          hint: "For example server.image.tag.",
          show: "helm",
        },
        {
          name: "images.instant_webhook",
          label: "Update at once with a GitHub webhook",
          control: "switch",
          on: true,
        },
      ],
    },
  },
  {
    id: "address",
    legend: "Public address",
    intro: "Addresses below upayan.dev that reach your app. Add none if the app has no public address.",
    rows: {
      kind: "routes",
      title: "Address",
      add: "Add an address",
      fields: [
        {
          name: "exposure.routes.host",
          label: "Address",
          control: "affix",
          hint: "One name, without dots.",
          suffix: ".upayan.dev",
          placeholder: "myapp",
        },
        {
          name: "exposure.routes.service",
          label: "Kubernetes Service",
          control: "text",
          hint: "The Service name that your chart or manifests create.",
        },
        {
          name: "exposure.routes.port",
          label: "Port",
          control: "number",
          value: "0",
          suggest: ["3000", "8000", "8080"],
        },
        {
          name: "exposure.routes.websocket",
          label: "Uses WebSockets",
          control: "switch",
        },
        {
          name: "exposure.routes.scale_to_zero",
          label: "Stop when idle",
          control: "switch",
          hint: "Not available now. Ask Upayan first. The first request after a stop is slow.",
        },
        {
          name: "exposure.routes.login_protected",
          label: "Require a Cloudflare login",
          control: "switch",
        },
      ],
    },
    fields: [
      {
        name: "exposure.cors_origins",
        label: "Allowed browser origins",
        control: "list",
        hint: "Sites that may call your app from a browser.",
        item: "origin",
        placeholder: "https://myapp.vercel.app",
      },
      {
        name: "exposure.client_ip_header",
        label: "Visitor IP header",
        control: "suggest",
        hint: "The header that your app reads to get the visitor's IP address.",
        suggest: ["cf-connecting-ip", "x-forwarded-for", "x-real-ip"],
      },
    ],
  },
  {
    id: "storage",
    legend: "Storage",
    intro: "Volumes that keep data when the app restarts. Add none if the app keeps no data.",
    rows: {
      kind: "storage",
      title: "Storage",
      add: "Add storage",
      fields: [
        {
          name: "storage.component",
          label: "What it stores",
          control: "text",
          hint: "For example postgres.",
        },
        {
          name: "storage.kind",
          label: "When you remove the app",
          control: "choice",
          options: [
            {
              value: "retained",
              label: "Keep it",
            },
            {
              value: "scratch",
              label: "Delete it with the app",
            },
          ],
        },
        {
          name: "storage.size",
          label: "Size",
          control: "quantity",
          value: "1Gi",
          units: MEMORY,
        },
        {
          name: "storage.claim_name",
          label: "Volume claim name",
          control: "text",
          hint: "The exact PVC name that your chart or manifests create.",
        },
        {
          name: "storage.run_as_uid",
          label: "User ID that owns the data",
          control: "number",
          value: "0",
        },
        {
          name: "storage.run_as_gid",
          label: "Group ID that owns the data",
          control: "number",
          value: "0",
        },
        {
          name: "storage.backup",
          label: "Backup",
          control: "choice",
          options: [
            {
              value: "none",
              label: "None",
            },
            {
              value: "C",
              label: "Daily",
            },
            {
              value: "A",
              label: "Every 30 min",
            },
          ],
          hint: "Upayan registers every backup on the server. Every 30 minutes also needs his approval first.",
        },
        {
          name: "storage.engine",
          label: "Type of data",
          control: "choice",
          options: [
            {
              value: "file",
              label: "Files",
            },
            {
              value: "postgres",
              label: "Postgres",
            },
            {
              value: "mongo",
              label: "MongoDB",
            },
          ],
        },
        {
          name: "storage.workload",
          label: "Workload name",
          control: "text",
          hint: "Postgres and MongoDB only.",
        },
      ],
    },
  },
  {
    id: "secrets",
    legend: "Secrets",
    intro: "Enter the key names only. Never enter a secret value in this form.",
    fields: [
      {
        name: "secrets.mode",
        label: "Who encrypts the secrets",
        control: "choice",
        options: [
          {
            value: "none",
            label: "The app has no secrets",
          },
          {
            value: "owner-encrypted",
            label: "Upayan encrypts them",
          },
          {
            value: "tenant-held",
            label: "I encrypt them with my key",
          },
        ],
        stack: true,
      },
      {
        name: "secrets.secret_name",
        label: "Name of the Secret",
        control: "text",
        hint: "Leave it empty to use <app>-secrets.",
      },
      {
        name: "secrets.keys",
        label: "Secret keys",
        control: "list",
        hint: "Enter the key names only, never the values.",
        item: "key",
        placeholder: "DATABASE_URL",
      },
      {
        name: "secrets.tenant_age_recipient",
        label: "Your age public key",
        control: "text",
        hint: "It starts with age1.",
        show: "tenant-held",
      },
    ],
  },
  {
    id: "settings",
    legend: "Settings",
    intro: "Values that your app reads and that are not secret.",
    fields: [
      {
        name: "config",
        label: "Settings for this cluster",
        control: "pairs",
        hint: "Do not put secrets here.",
        item: "setting",
      },
    ],
  },
  {
    id: "size",
    legend: "Size",
    intro: "The default size reserves 100m CPU and 256Mi memory, with a maximum of 500m CPU and 512Mi memory.",
    fields: [
      {
        name: "runtime.replicas",
        label: "Copies of the app",
        control: "stepper",
        value: "1",
      },
      {
        name: "runtime.priority",
        label: "Priority",
        control: "choice",
        options: [
          {
            value: "low",
            label: "Low",
          },
          {
            value: "default",
            label: "Normal",
          },
        ],
        hint: "Normal needs approval from Upayan.",
      },
      {
        name: "runtime.requests.cpu",
        label: "CPU reserved",
        control: "quantity",
        value: "100m",
        units: CPU,
      },
      {
        name: "runtime.requests.memory",
        label: "Memory reserved",
        control: "quantity",
        value: "256Mi",
        units: MEMORY,
      },
      {
        name: "runtime.limits.cpu",
        label: "CPU maximum",
        control: "quantity",
        value: "500m",
        units: CPU,
      },
      {
        name: "runtime.limits.memory",
        label: "Memory maximum",
        control: "quantity",
        value: "512Mi",
        units: MEMORY,
      },
      {
        name: "runtime.extra_kinds",
        label: "Extra Kubernetes kinds",
        control: "list",
        hint: "Kinds that the guide does not list.",
        item: "kind",
        placeholder: "batch/CronJob",
      },
      {
        name: "runtime.budget_exception",
        label: "Reason for a larger size",
        control: "textarea",
        hint: "Why the app needs more than the default size.",
      },
    ],
  },
];
