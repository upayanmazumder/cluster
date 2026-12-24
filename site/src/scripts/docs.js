// Table of contents, wide tables and copy buttons on the documentation pages. lib/rehype-docs.mjs writes
// the boxes and buttons.
const toc = document.getElementById("toc");
if (toc) {
  const wide = matchMedia("(min-width: 1240px)");
  const fit = () => { toc.open = wide.matches; };
  wide.addEventListener("change", fit);
  fit();

  const links = new Map([...toc.querySelectorAll("a")].map((a) => [decodeURIComponent(a.hash.slice(1)), a]));
  const seen = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      links.forEach((a) => a.removeAttribute("aria-current"));
      links.get(entry.target.id).setAttribute("aria-current", "true");
    }
  }, { rootMargin: "0px 0px -70% 0px" });
  links.forEach((_, id) => seen.observe(document.getElementById(id)));
}

// A table that scrolls sideways must take the keyboard focus.
const sizes = new ResizeObserver((entries) => {
  for (const { target: box } of entries) {
    if (box.scrollWidth > box.clientWidth) {
      box.tabIndex = 0;
      box.setAttribute("role", "region");
      box.setAttribute("aria-label", "Table, scrolls sideways");
    } else {
      ["tabindex", "role", "aria-label"].forEach((name) => box.removeAttribute(name));
    }
  }
});
document.querySelectorAll(".prose .scroll").forEach((box) => sizes.observe(box));

document.querySelectorAll("[data-copy]").forEach((button) => {
  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(button.previousElementSibling.textContent.trimEnd() + "\n");
      button.textContent = "Copied";
    } catch {
      button.textContent = "Copy failed";
    }
    setTimeout(() => { button.textContent = "Copy"; }, 2000);
  });
});

const current = document.querySelector(".side [aria-current]");
if (current) {
  const side = current.closest(".side");
  side.scrollTop = current.offsetTop - side.clientHeight / 3;
}
