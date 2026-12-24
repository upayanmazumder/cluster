// Table of contents, scrollable tables and copy buttons for the documentation pages.
(function () {
  "use strict";
  var main = document.querySelector(".prose");
  if (!main) { return; }

  var toc = document.getElementById("toc");
  var heads = main.querySelectorAll("h2[id]");
  if (heads.length > 2) {
    var list = document.createElement("ul");
    var links = {};
    heads.forEach(function (h) {
      var a = document.createElement("a");
      a.href = "#" + h.id;
      a.textContent = h.textContent;
      links[h.id] = a;
      list.appendChild(document.createElement("li")).appendChild(a);
    });
    toc.appendChild(list);
    toc.hidden = false;
    var wide = matchMedia("(min-width: 1240px)");
    var fit = function () { toc.open = wide.matches; };
    wide.addEventListener("change", fit);
    fit();
    var seen = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) { return; }
        Object.keys(links).forEach(function (id) { links[id].removeAttribute("aria-current"); });
        links[e.target.id].setAttribute("aria-current", "true");
      });
    }, { rootMargin: "0px 0px -70% 0px" });
    heads.forEach(function (h) { seen.observe(h); });
  }

  main.querySelectorAll("table").forEach(function (table) {
    var box = document.createElement("div");
    box.className = "scroll";
    table.replaceWith(box);
    box.appendChild(table);
    new ResizeObserver(function () {
      if (box.scrollWidth > box.clientWidth) {
        box.tabIndex = 0;
        box.setAttribute("role", "region");
        box.setAttribute("aria-label", "Table, scrolls sideways");
      } else {
        box.removeAttribute("tabindex");
        box.removeAttribute("role");
        box.removeAttribute("aria-label");
      }
    }).observe(box);
  });

  main.querySelectorAll("pre").forEach(function (pre) {
    var text = pre.textContent;
    var holder = pre.closest(".highlighter-rouge") || pre;
    var box = document.createElement("div");
    box.className = "code";
    holder.replaceWith(box);
    box.appendChild(holder);
    pre.tabIndex = 0;
    var button = document.createElement("button");
    button.type = "button";
    button.className = "button button-quiet button-small";
    button.textContent = "Copy";
    button.addEventListener("click", function () {
      navigator.clipboard.writeText(text).then(function () {
        button.textContent = "Copied";
      }, function () {
        button.textContent = "Copy failed";
      }).then(function () {
        setTimeout(function () { button.textContent = "Copy"; }, 2000);
      });
    });
    box.appendChild(button);
  });

  var current = document.querySelector(".side [aria-current]");
  if (current) {
    var side = document.querySelector(".side");
    side.scrollTop = current.offsetTop - side.clientHeight / 3;
  }
})();
