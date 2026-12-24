// The site address of a file in docs/: storage.md is /storage.html, and adr/README.md is /adr/.
// The README in docs/ itself is /README.html, because / is the home page.
export function address(file) {
  return "/" + file.replace(/(?<=\/)README\.md$/, "").replace(/\.md$/, ".html");
}
