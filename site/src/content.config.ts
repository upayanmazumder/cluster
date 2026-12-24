import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";

// The ID is the path in docs/, for example "adr/README.md".
const docs = defineCollection({
  loader: glob({ base: "../docs", pattern: "**/*.md", generateId: ({ entry }) => entry }),
});

export const collections = { docs };
