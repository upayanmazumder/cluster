import path from "node:path";
import { fileURLToPath } from "node:url";
import { visit } from "unist-util-visit";
import { address } from "./paths.mjs";
import { SITE } from "./site.ts";

const repo = fileURLToPath(new URL("../../../", import.meta.url));

// The Markdown links work on GitHub. Here a link to another page in docs/ gets its site address, and a
// link to any other file in the repository opens on GitHub.
function siteLink(href, from) {
  if (/^([a-z]+:|\/|#)/i.test(href)) return href;
  const [target, hash] = href.split("#");
  const relative = path.relative(repo, path.resolve(path.dirname(from), target)).split(path.sep).join("/");
  const file = relative + (target.endsWith("/") ? "/" : "");
  const end = hash ? `#${hash}` : "";
  if (file === "docs/runbooks/") return "/#runbooks";
  if (file.startsWith("docs/") && file.endsWith(".md")) return address(file.slice("docs/".length)) + end;
  return `${SITE.repo}/blob/main/${file}${end}`;
}

const box = (className, ...children) => ({ type: "element", tagName: "div", properties: { className }, children });

const copyButton = () => ({
  type: "element",
  tagName: "button",
  properties: { type: "button", className: ["btn", "btn-ghost", "btn-xs", "bg-base-100/80"], dataCopy: true },
  children: [{ type: "text", value: "Copy" }],
});

/** Changes the links, and puts tables and code blocks in the boxes that site.css and docs.js use. */
export function rehypeDocs() {
  return (tree, file) => {
    visit(tree, "element", (node, index, parent) => {
      if (node.tagName === "a" && typeof node.properties.href === "string") {
        node.properties.href = siteLink(node.properties.href, file.path);
      }
      if (parent?.properties?.className === "scroll" || parent?.properties?.className === "code") return;
      if (node.tagName === "table") parent.children[index] = box("scroll", node);
      if (node.tagName === "pre") parent.children[index] = box("code", node, copyButton());
    });
  };
}
