// Prompt builder: checks the form, then puts the intake into the published agent prompt.
(function () {
  "use strict";

  var RAW_URL = "https://raw.githubusercontent.com/upayanmazumder/cluster/main/docs/onboarding/agent-prompt.md";
  var BEGIN = "# --- intake begin ---";
  var END = "# --- intake end ---";
  var form = document.getElementById("intake");
  var alertBox = document.getElementById("alert");
  var budgetBox = document.getElementById("budget");
  var output = document.getElementById("output");
  var copyButton = document.getElementById("copy");
  var downloadButton = document.getElementById("download");

  // Field order and types of each section, in the order of the template intake block.
  var IMAGE_FIELDS = [
    ["alias", "s"], ["repository", "s"], ["track", "s"], ["strategy", "s"],
    ["semver_constraint", "s"], ["visibility", "s"], ["helm_repository_key", "s"],
    ["helm_tag_key", "s"], ["instant_webhook", "b"]
  ];
  var ROUTE_FIELDS = [
    ["host", "s"], ["service", "s"], ["port", "n"], ["websocket", "b"],
    ["scale_to_zero", "b"], ["login_protected", "b"]
  ];
  var STORAGE_FIELDS = [
    ["component", "s"], ["kind", "s"], ["size", "s"], ["claim_name", "s"],
    ["run_as_uid", "n"], ["run_as_gid", "n"], ["backup", "s"], ["engine", "s"],
    ["workload", "s"]
  ];
  var ROWS = { images: "images", routes: "exposure.routes", storage: "storage" };

  function field(name) {
    return form.querySelector("[name='" + name + "']");
  }

  function val(name) {
    var el = field(name);
    return el ? el.value.trim() : "";
  }

  function lines(name) {
    return val(name).split("\n").map(function (s) { return s.trim(); }).filter(function (s) { return s !== ""; });
  }

  function addRow(kind) {
    var tpl = document.getElementById("tpl-" + kind);
    var node = tpl.content.firstElementChild.cloneNode(true);
    document.getElementById(kind + "-rows").appendChild(node);
    window.controls.connect(node);
    applyVisibility();
    updateBudget();
    return node;
  }

  function rowValues(kind, fields) {
    var prefix = ROWS[kind] + ".";
    var rows = document.querySelectorAll("#" + kind + "-rows .row");
    return Array.prototype.map.call(rows, function (row) {
      var item = [];
      fields.forEach(function (f) {
        var el = row.querySelector("[name='" + prefix + f[0] + "']");
        var v;
        if (f[1] === "b") {
          v = el.checked;
        } else if (f[1] === "n") {
          v = el.value.trim() === "" ? 0 : Number(el.value);
        } else {
          v = el.value.trim();
        }
        item.push([f[0], v]);
      });
      return item;
    });
  }

  function shape() {
    return val("source.shape");
  }

  function isHelm() {
    var s = shape();
    return s === "helm-git" || s === "helm-repo";
  }

  function applyVisibility() {
    var s = shape();
    var mode = val("secrets.mode");
    document.querySelectorAll("[data-show]").forEach(function (el) {
      var rule = el.getAttribute("data-show");
      var show = true;
      if (rule === "repo") { show = s !== "cluster-kustomize"; }
      if (rule === "helm-repo") { show = s === "helm-repo"; }
      if (rule === "helm") { show = isHelm(); }
      if (rule === "tenant-held") { show = mode === "tenant-held"; }
      el.hidden = !show;
    });
  }

  // Quantities: CPU in millicores, memory and storage in MiB.
  function cpuMilli(text) {
    var t = text.trim();
    if (t === "") { return 0; }
    if (/^[0-9.]+m$/.test(t)) { return parseFloat(t); }
    if (/^[0-9.]+$/.test(t)) { return parseFloat(t) * 1000; }
    return NaN;
  }

  function memMi(text) {
    var t = text.trim();
    var m = /^([0-9.]+)(Ki|Mi|Gi|Ti|K|M|G|T)?$/.exec(t);
    if (t === "") { return 0; }
    if (!m) { return NaN; }
    var n = parseFloat(m[1]);
    var unit = m[2] || "";
    var factor = { "": 1 / 1048576, Ki: 1 / 1024, Mi: 1, Gi: 1024, Ti: 1048576, K: 1000 / 1048576, M: 1000000 / 1048576, G: 1e9 / 1048576, T: 1e12 / 1048576 };
    return n * factor[unit];
  }

  function updateBudget() {
    var warnings = [];
    var rc = cpuMilli(val("runtime.requests.cpu"));
    var rm = memMi(val("runtime.requests.memory"));
    var lc = cpuMilli(val("runtime.limits.cpu"));
    var lm = memMi(val("runtime.limits.memory"));
    var storage = 0;
    rowValues("storage", STORAGE_FIELDS).forEach(function (item) {
      item.forEach(function (kv) {
        if (kv[0] === "size") { storage += memMi(kv[1]); }
      });
    });
    if (rc > 100) { warnings.push("Reserved CPU is above 100m."); }
    if (rm > 256) { warnings.push("Reserved memory is above 256Mi."); }
    if (lc > 500) { warnings.push("Maximum CPU is above 500m."); }
    if (lm > 512) { warnings.push("Maximum memory is above 512Mi."); }
    if (storage > 5120) { warnings.push("Storage is above 5Gi in total."); }
    budgetBox.textContent = "";
    if (warnings.length > 0 && val("runtime.budget_exception") === "") {
      var p = document.createElement("strong");
      p.textContent = "This app is larger than the default size. Give a reason, or ask ";
      p.appendChild(document.getElementById("contact").content.cloneNode(true));
      p.appendChild(document.createTextNode(" what fits."));
      var ul = document.createElement("ul");
      warnings.forEach(function (w) {
        var li = document.createElement("li");
        li.textContent = w;
        ul.appendChild(li);
      });
      budgetBox.appendChild(p);
      budgetBox.appendChild(ul);
    }
  }

  function validate() {
    var errors = [];
    function fail(message, el) { errors.push({ message: message, el: el }); }
    function inRow(kind, i, name) {
      return document.querySelectorAll("#" + kind + "-rows .row")[i].querySelector("[name='" + name + "']");
    }
    var s = shape();
    if (val("tenant.github") === "") { fail("Enter your GitHub username.", field("tenant.github")); }
    if (!/^[a-z][a-z0-9-]{1,28}[a-z0-9]$/.test(val("app.name"))) {
      fail("App name: use 3 to 30 lowercase letters, digits and hyphens. Start with a letter.", field("app.name"));
    }
    if (s !== "cluster-kustomize") {
      var repo = val("source.repo");
      var needed = s === "helm-git" || s === "kustomize-git";
      if ((needed || repo !== "") && !/^https:\/\/github\.com\/[^/]+\/[^/]+$/.test(repo)) {
        fail("Git repository: use the form https://github.com/<owner>/<repo>.", field("source.repo"));
      }
    }
    var aliases = [];
    rowValues("images", IMAGE_FIELDS).forEach(function (item, i) {
      var n = i + 1;
      var alias = item[0][1];
      var repository = item[1][1];
      if (!/^[a-z0-9]+$/.test(alias)) {
        fail("Image " + n + ": the short name can have only lowercase letters and digits.", inRow("images", i, "images.alias"));
      } else if (aliases.indexOf(alias) !== -1) {
        fail("Image " + n + ": another image already has the short name " + alias + ".", inRow("images", i, "images.alias"));
      }
      aliases.push(alias);
      if (!/^ghcr\.io\/[a-z0-9._-]+\/[a-z0-9._\/-]+$/.test(repository)) {
        fail("Image " + n + ": use the form ghcr.io/<owner>/<image>, in lowercase.", inRow("images", i, "images.repository"));
      }
    });
    rowValues("routes", ROUTE_FIELDS).forEach(function (item, i) {
      if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?\.upayan\.dev$/.test(item[0][1])) {
        fail("Address " + (i + 1) + ": use one name below upayan.dev, for example myapp.upayan.dev.", inRow("routes", i, "exposure.routes.host"));
      }
    });
    var mode = val("secrets.mode");
    if (mode === "tenant-held" && !/^age1[0-9a-z]{58}$/.test(val("secrets.tenant_age_recipient"))) {
      fail("Your age public key: it starts with age1 and has 62 characters.", field("secrets.tenant_age_recipient"));
    }
    if (mode !== "none" && lines("secrets.keys").length === 0) {
      fail("Secret keys: enter at least one key name.", field("secrets.keys"));
    }
    lines("config").forEach(function (line, i) {
      if (line.indexOf("=") < 1) {
        fail("Settings, line " + (i + 1) + ": use the form KEY=value.", field("config"));
      }
    });
    return errors;
  }

  function showErrors(errors, keepFocus) {
    alertBox.textContent = "";
    form.querySelectorAll("[aria-invalid]").forEach(function (el) { el.removeAttribute("aria-invalid"); });
    if (errors.length === 0) { return; }
    var p = document.createElement("strong");
    p.textContent = "Fix these fields, then build the prompt again.";
    var ul = document.createElement("ul");
    errors.forEach(function (e) {
      var li = document.createElement("li");
      var a = document.createElement("a");
      var target = window.controls.target(e.el);
      target.setAttribute("aria-invalid", "true");
      a.href = "#" + target.id;
      a.textContent = e.message;
      a.addEventListener("click", function (ev) {
        ev.preventDefault();
        target.focus();
      });
      li.appendChild(a);
      ul.appendChild(li);
    });
    alertBox.appendChild(p);
    alertBox.appendChild(ul);
    if (!keepFocus) { alertBox.focus(); }
  }

  // Removed rows and hidden fields must not keep an error link.
  function refreshErrors() {
    if (alertBox.querySelector("li")) { showErrors(validate(), true); }
  }

  // YAML emitter for the fixed intake structure only.
  function scalar(v) {
    if (typeof v === "boolean") { return v ? "true" : "false"; }
    if (typeof v === "number") { return String(v); }
    return JSON.stringify(v);
  }

  function key(k) {
    return /^[A-Za-z_][A-Za-z0-9_.-]*$/.test(k) ? k : JSON.stringify(k);
  }

  function emitMap(pairs, indent, out) {
    var pad = "  ".repeat(indent);
    pairs.forEach(function (kv) {
      var k = kv[0];
      var v = kv[1];
      if (Array.isArray(v) && v.length > 0 && Array.isArray(v[0]) && v.kind === "map") {
        out.push(pad + key(k) + ":");
        emitMap(v, indent + 1, out);
      } else if (Array.isArray(v) && v.kind === "map") {
        out.push(pad + key(k) + ": {}");
      } else if (Array.isArray(v) && v.kind === "list") {
        if (v.length === 0) {
          out.push(pad + key(k) + ": []");
        } else {
          out.push(pad + key(k) + ":");
          v.forEach(function (item) {
            if (Array.isArray(item)) {
              var inner = [];
              emitMap(item, 0, inner);
              inner.forEach(function (line, j) {
                out.push(pad + (j === 0 ? "  - " : "    ") + line);
              });
            } else {
              out.push(pad + "  - " + scalar(item));
            }
          });
        }
      } else {
        out.push(pad + key(k) + ": " + scalar(v));
      }
    });
  }

  function map(pairs) {
    pairs.kind = "map";
    return pairs;
  }

  function list(items) {
    items.kind = "list";
    return items;
  }

  function intake() {
    var config = lines("config").map(function (line) {
      var i = line.indexOf("=");
      return [line.slice(0, i).trim(), line.slice(i + 1).trim()];
    });
    return map([
      ["intake_version", 1],
      ["tenant", map([["github", val("tenant.github")], ["display_name", val("tenant.display_name")]])],
      ["app", map([["name", val("app.name")], ["summary", val("app.summary")]])],
      ["source", map([
        ["shape", val("source.shape")],
        ["repo", val("source.repo")],
        ["visibility", val("source.visibility")],
        ["revision", val("source.revision")],
        ["path", val("source.path")],
        ["chart_repo", val("source.chart_repo")],
        ["chart", val("source.chart")],
        ["release_name", val("source.release_name")]
      ])],
      ["images", list(rowValues("images", IMAGE_FIELDS))],
      ["exposure", map([
        ["routes", list(rowValues("routes", ROUTE_FIELDS))],
        ["cors_origins", list(lines("exposure.cors_origins"))],
        ["client_ip_header", val("exposure.client_ip_header")]
      ])],
      ["storage", list(rowValues("storage", STORAGE_FIELDS))],
      ["secrets", map([
        ["mode", val("secrets.mode")],
        ["secret_name", val("secrets.secret_name")],
        ["keys", list(lines("secrets.keys"))],
        ["tenant_age_recipient", val("secrets.tenant_age_recipient")]
      ])],
      ["config", map(config)],
      ["runtime", map([
        ["replicas", Number(val("runtime.replicas") || "0")],
        ["priority", val("runtime.priority")],
        ["requests", map([["cpu", val("runtime.requests.cpu")], ["memory", val("runtime.requests.memory")]])],
        ["limits", map([["cpu", val("runtime.limits.cpu")], ["memory", val("runtime.limits.memory")]])],
        ["extra_kinds", list(lines("runtime.extra_kinds"))],
        ["budget_exception", val("runtime.budget_exception")]
      ])]
    ]);
  }

  function emitIntake() {
    var out = [BEGIN, "# generated by builder.html"];
    emitMap(intake(), 0, out);
    out.push(END);
    return out.join("\n");
  }

  // Returns the text inside the first markdown fence, or null.
  function extractPrompt(text) {
    var all = text.split("\n");
    var start = -1;
    var fence = "";
    for (var i = 0; i < all.length; i++) {
      var m = /^(`{3,})markdown\s*$/.exec(all[i]);
      if (m) { start = i; fence = m[1]; break; }
    }
    if (start === -1) { return null; }
    for (var j = start + 1; j < all.length; j++) {
      if (all[j].replace(/\s+$/, "") === fence) {
        return all.slice(start + 1, j).join("\n");
      }
    }
    return null;
  }

  function templateUrl() {
    var t = new URLSearchParams(location.search).get("template");
    return t ? new URL(t, location.href).href : RAW_URL;
  }

  function fetchError(message, url) {
    alertBox.textContent = "";
    var p = document.createElement("div");
    p.textContent = message + " ";
    var a = document.createElement("a");
    a.href = url;
    a.textContent = url;
    p.appendChild(a);
    alertBox.appendChild(p);
    if (url !== RAW_URL) {
      var q = document.createElement("div");
      q.textContent = "The published template is at ";
      var b = document.createElement("a");
      b.href = RAW_URL;
      b.textContent = RAW_URL;
      q.appendChild(b);
      alertBox.appendChild(q);
    }
  }

  function generate() {
    updateBudget();
    var errors = validate();
    showErrors(errors);
    if (errors.length > 0) { return Promise.resolve(false); }
    var url = templateUrl();
    return fetch(url, { cache: "no-store" }).then(function (res) {
      if (!res.ok) {
        fetchError("The template fetch failed with HTTP " + res.status + ".", url);
        return false;
      }
      return res.text().then(function (text) {
        var prompt = extractPrompt(text);
        var b = prompt === null ? -1 : prompt.indexOf(BEGIN);
        var e = prompt === null ? -1 : prompt.indexOf(END);
        if (b === -1 || e === -1 || e < b) {
          fetchError("The template has no prompt block with intake markers.", url);
          return false;
        }
        output.value = prompt.slice(0, b) + emitIntake() + prompt.slice(e + END.length);
        copyButton.disabled = false;
        downloadButton.disabled = false;
        document.getElementById("result").hidden = false;
        output.scrollIntoView({ block: "center" });
        return true;
      });
    }).catch(function (err) {
      fetchError("The template fetch failed: " + err.message + ".", url);
      return false;
    });
  }

  document.getElementById("generate").addEventListener("click", generate);

  copyButton.addEventListener("click", function () {
    navigator.clipboard.writeText(output.value).then(function () {
      copyButton.textContent = "Copied";
    }, function () {
      copyButton.textContent = "Copy failed";
    }).then(function () {
      setTimeout(function () { copyButton.textContent = "Copy"; }, 2000);
    });
  });

  downloadButton.addEventListener("click", function () {
    var blob = new Blob([output.value], { type: "text/markdown" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "onboard-" + (val("app.name") || "app") + "-prompt.md";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(a.href);
  });

  document.querySelectorAll("[data-add]").forEach(function (btn) {
    btn.addEventListener("click", function () { addRow(btn.getAttribute("data-add")); });
  });

  form.addEventListener("click", function (ev) {
    if (ev.target.hasAttribute("data-remove")) {
      ev.target.closest(".row").remove();
      updateBudget();
      refreshErrors();
    }
  });

  form.addEventListener("input", updateBudget);
  form.addEventListener("change", function (ev) {
    var control = ev.target.closest("[data-control]");
    var name = control ? control.querySelector("[name]:not([type=radio])").name : "";
    applyVisibility();
    updateBudget();
    if (name === "source.shape" || name === "secrets.mode") { refreshErrors(); }
  });

  window.controls.connect(form);
  addRow("images");
  applyVisibility();
  updateBudget();

  window.builder = { generate: generate, addRow: addRow, validate: validate };
})();
