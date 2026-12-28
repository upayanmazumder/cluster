# Docs site

This folder builds https://cluster.upayan.dev with Astro. The text of the documentation pages is the Markdown in [`../docs/`](../docs/README.md), which also reads well on GitHub. The site uses Tailwind CSS 4 with daisyUI 5 and Lucide icons. It adds no browser JavaScript beyond `src/scripts/`.

Read the [astro-best-practices skill](../.claude/skills/astro-best-practices/SKILL.md) before you change the site.

## Commands

Run these in `site/`. They need Node 22.23.4 or later.

| Command | Result |
|---|---|
| `npm ci` | Installs the packages |
| `npm run dev` | Starts a local site that updates while you edit |
| `npm run build` | Checks the types and builds the site into `dist/` |
| `npm run preview` | Shows the built site |

A push to `main` publishes the site through `.github/workflows/pages.yml`. A pull request only builds it.

The `overrides` in `package.json` replace old packages below `svgo` that have security advisories. Remove them when a new version of Astro no longer needs them. To test this, remove the `overrides` in a copy, then run `npm install` and `npm audit` there. An audit with the `overrides` in place does not show this.

## Where things are

| Path | Content |
|---|---|
| `src/pages/` | The home page, the prompt builder, the page for unused subdomains (`unavailable.astro`), the page for wrong addresses in the docs (`404.astro`), the sitemap, and the routes for the Markdown files |
| `src/layouts/` | `Base.astro` for every page, and `Doc.astro` for the documentation pages |
| `src/components/` | One component for each shared part. The reusable UI parts (button, callout, diagram, tabs, link list) are in `ui/`. The form controls are in `controls/` |
| `src/data/pages.ts` | The search and link-preview text of each Markdown file |
| `src/data/builder.ts` | The fields of the prompt builder |
| `../docs/assets/diagrams/` | The SVG diagrams of the README, the docs pages and the home page. Each file has its own light and dark colors |
| `src/data/retired.ts` | Retired `*.upayan.dev` subdomains, takedown reasons and reference links for `unavailable.astro` |
| `src/lib/` | Page addresses, link changes and the page list |
| `src/scripts/` | The browser code of the documentation pages and the prompt builder |
| `src/styles/site.css` | Tailwind and daisyUI setup, the `noodle` and `noodle-dark` themes, and the layout rules that utilities do not cover |

## Common changes

- **Add a documentation page.** Add the Markdown file in `docs/`. Then add its description to `src/data/pages.ts`. The build stops if the description is missing. The page lists update by themselves.
- **Change a field of the prompt builder.** Edit `src/data/builder.ts` and the intake block in [`../docs/onboarding/agent-prompt.md`](../docs/onboarding/agent-prompt.md) together. The order of the fields in the prompt is in `src/scripts/builder.js`.
- **Link between Markdown files.** Use normal relative links. The build changes them to site addresses. A link to a file outside `docs/` opens on GitHub.
- **Mark a retired subdomain.** Add an entry to `src/data/retired.ts` keyed by the single-level subdomain (without `.upayan.dev`), with a `project`, `reason`, optional `retiredOn` date and optional `links`. The build checks that every key is a valid subdomain and every link uses `https://`.
- **Move or rename a page.** Its address changes with the file name. GitHub Pages has no redirects, so old links stop working.
