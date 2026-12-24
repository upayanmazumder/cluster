import { getCollection, type CollectionEntry } from "astro:content";
import { pages } from "../data/pages";
import { address } from "./paths.mjs";

export type Group = "onboarding" | "runbooks" | "adr" | "reference" | "assets";

export interface Doc {
  entry: CollectionEntry<"docs">;
  /** Path in docs/ */
  file: string;
  href: string;
  title: string;
  /** Short name for the page lists */
  label: string;
  description: string;
  group: Group;
}

function heading(entry: CollectionEntry<"docs">) {
  const text = entry.body?.match(/^# (.+)$/m)?.[1];
  if (!text) throw new Error(`docs/${entry.id} has no first heading.`);
  return text.replaceAll("`", "").replaceAll("'", "\u2019");
}

// A decision keeps its number and loses the text after the first colon or comma.
function shortName(title: string, group: Group) {
  let name = title.replace(/^Runbook: /, "");
  if (group === "adr") {
    const [, number, rest] = name.match(/^(\d{4})[. \u2014]+(.*)$/) ?? [, "", name];
    name = `${number} ${rest!.split(": ")[0]!.split(", ")[0]}`.trim();
  }
  return name.charAt(0).toUpperCase() + name.slice(1);
}

function toDoc(entry: CollectionEntry<"docs">): Doc {
  const file = entry.id;
  const text = pages[file];
  if (!text) throw new Error(`Add docs/${file} to site/src/data/pages.ts. Each page needs its own description.`);
  const group = (file.includes("/") ? file.split("/")[0] : "reference") as Group;
  const title = text.title ?? heading(entry);
  return { entry, file, href: address(file), title, label: shortName(title, group), description: text.description, group };
}

export async function getDocs() {
  const docs = (await getCollection("docs")).map(toDoc).sort((a, b) => (a.file < b.file ? -1 : 1));
  const old = Object.keys(pages).filter((file) => !docs.some((doc) => doc.file === file));
  if (old.length) throw new Error(`site/src/data/pages.ts names files that do not exist: ${old.join(", ")}`);
  return docs;
}
