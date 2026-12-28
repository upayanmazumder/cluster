import { unified } from "@astrojs/markdown-remark";
import { defineConfig } from "astro/config";
import tailwindcss from "@tailwindcss/vite";
import { rehypeDocs } from "./src/lib/rehype-docs.mjs";

export default defineConfig({
  site: "https://cluster.upayan.dev",
  // Pages keep the addresses that they had before Astro: /storage.html and /adr/.
  build: { format: "preserve" },
  markdown: {
    processor: unified({ rehypePlugins: [rehypeDocs] }),
    // The colors are the --astro-code-* variables in src/styles/site.css.
    shikiConfig: { theme: "css-variables" },
  },
  // The Markdown and the Noodle images are in ../docs.
  vite: { plugins: [tailwindcss()], server: { fs: { allow: [".."] } } },
});
