// Form controls of the site. Each [data-control] keeps its value in one named input, so a form reads
// every control in the same way. The markup is in _includes/control-*.html.
(function () {
  "use strict";
  var count = 0;

  function changed(el) {
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function tidy(n) {
    return String(Number(n.toFixed(4)));
  }

  function step(input, buttons, label, size) {
    buttons.forEach(function (button) {
      var up = button.getAttribute("data-step") === "1";
      button.setAttribute("aria-label", (up ? "Increase " : "Decrease ") + label);
      button.addEventListener("click", function () {
        var by = size();
        var now = Number(input.value) || 0;
        var next = up ? Math.floor(now / by + 1e-9) * by + by : Math.ceil(now / by - 1e-9) * by - by;
        input.value = tidy(Math.max(0, next));
        changed(input);
      });
    });
  }

  function radios(box, group, set) {
    var all = box.querySelectorAll("input[type=radio]");
    all.forEach(function (radio) {
      radio.name = group;
      radio.addEventListener("change", function () { set(radio); });
    });
    return all;
  }

  var setup = {
    choice: function (root, store, id) {
      radios(root, id + "-choice", function (radio) { store.value = radio.value; });
    },

    stepper: function (root, store, id, label) {
      step(store, root.querySelectorAll("[data-step]"), label, function () { return 1; });
    },

    quantity: function (root, store, id, label) {
      var input = root.querySelector(".stepper input");
      var units = root.querySelectorAll("input[type=radio]");
      var parts = /^([0-9.]*)(.*)$/.exec(store.value);
      var unit;
      function save() { store.value = input.value === "" ? "" : input.value + unit.value; }
      units.forEach(function (u) { if (u.value === parts[2]) { unit = u; } });
      unit.checked = true;
      input.value = parts[1];
      radios(root, id + "-unit", function (next) {
        if (input.value !== "") {
          input.value = tidy(Number(input.value) * unit.dataset.size / next.dataset.size);
        }
        unit = next;
        save();
      });
      input.addEventListener("input", save);
      step(input, root.querySelectorAll("button"), label, function () { return Number(unit.dataset.step); });
    },

    affix: function (root, store) {
      var input = root.querySelector(".affix input");
      var prefix = store.dataset.prefix;
      var suffix = store.dataset.suffix;
      input.addEventListener("input", function () {
        var text = input.value.trim();
        // A pasted full value must not get the fixed part twice.
        if (prefix && text.indexOf(prefix) === 0) { input.value = text = text.slice(prefix.length); }
        if (suffix && text.length > suffix.length && text.slice(-suffix.length) === suffix) {
          input.value = text = text.slice(0, -suffix.length);
        }
        store.value = text === "" ? "" : prefix + text + suffix;
      });
      root.querySelector(".affix").addEventListener("click", function () { input.focus(); });
    },

    list: function (root, store, id, label) { entries(root, store, label); },
    pairs: function (root, store, id, label) { entries(root, store, label); }
  };

  function entries(root, store, label) {
    var box = root.querySelector(".entries");
    var ul = box.querySelector("ul");
    var add = box.querySelector("[data-add-entry]");
    var item = box.dataset.item;

    function save() {
      store.value = Array.prototype.map.call(ul.children, function (li) {
        var parts = Array.prototype.map.call(li.querySelectorAll("input"), function (i) { return i.value.trim(); });
        return parts.join("") === "" ? "" : parts.join("=");
      }).filter(function (line) { return line !== ""; }).join("\n");
    }

    function name() {
      Array.prototype.forEach.call(ul.children, function (li, i) {
        var which = item + " " + (i + 1);
        li.querySelectorAll("input").forEach(function (input) {
          var part = input.dataset.part;
          input.setAttribute("aria-label", label + ", " + which + (part ? ", " + part : ""));
        });
        li.querySelector("button").setAttribute("aria-label", "Remove " + which);
      });
    }

    function append(after) {
      var li = box.querySelector("template").content.firstElementChild.cloneNode(true);
      ul.insertBefore(li, after ? after.nextSibling : null);
      name();
      return li;
    }

    add.addEventListener("click", function () { append().querySelector("input").focus(); });

    ul.addEventListener("click", function (ev) {
      if (!ev.target.closest("[data-remove-entry]")) { return; }
      var li = ev.target.closest("li");
      var next = li.nextElementSibling || li.previousElementSibling;
      li.remove();
      name();
      save();
      changed(store);
      (next ? next.querySelector("input") : add).focus();
    });

    ul.addEventListener("keydown", function (ev) {
      if (ev.key !== "Enter" || ev.target.tagName !== "INPUT" || ev.isComposing) { return; }
      ev.preventDefault();
      append(ev.target.closest("li")).querySelector("input").focus();
    });

    // Typed or pasted KEY=value goes into both parts.
    ul.addEventListener("input", function (ev) {
      var at = ev.target.value.indexOf("=");
      if (ev.target.dataset.part === "name" && at !== -1) {
        var value = ev.target.closest("li").querySelector("[data-part=value]");
        value.value = ev.target.value.slice(at + 1) + value.value;
        ev.target.value = ev.target.value.slice(0, at);
        value.focus();
      }
      save();
    });

    // Pasted lines become one entry each.
    ul.addEventListener("paste", function (ev) {
      var lines = ev.clipboardData.getData("text").split(/\r?\n/).filter(function (l) { return l.trim() !== ""; });
      if (lines.length < 2) { return; }
      ev.preventDefault();
      var li = ev.target.closest("li");
      lines.forEach(function (line, i) {
        if (i > 0 || ev.target.value !== "") { li = append(li); }
        var inputs = li.querySelectorAll("input");
        var at = line.indexOf("=");
        if (inputs.length === 2 && at !== -1) {
          inputs[0].value = line.slice(0, at).trim();
          inputs[1].value = line.slice(at + 1).trim();
        } else {
          inputs[0].value = line.trim();
        }
      });
      save();
      changed(store);
    });

    append();
  }

  function store(root) {
    return root.querySelector("[name]:not([type=radio])");
  }

  // The part of a control that takes the focus.
  function target(named) {
    var root = named.closest("[data-control]");
    return root.querySelector("input[type=radio]:checked, input:not([type=radio]):not([type=hidden]), textarea") ||
      root.querySelector("button");
  }

  function connect(scope) {
    scope.querySelectorAll("[data-control]").forEach(function (root) {
      var id = "control-" + (++count);
      var kind = root.dataset.control;
      var label = root.querySelector(".field-label");
      var hint = root.querySelector(".field-hint");
      var named = store(root);
      label.id = id + "-label";
      hint.id = id + "-hint";
      if (setup[kind]) { setup[kind](root, named, id, label.textContent); }
      var main = target(named);
      main.id = id;
      if (kind === "choice" || kind === "list" || kind === "pairs") {
        var group = root.querySelector(".choice, .entries");
        group.setAttribute("role", kind === "choice" ? "radiogroup" : "group");
        group.setAttribute("aria-labelledby", label.id);
        group.setAttribute("aria-describedby", hint.id);
      } else {
        main.setAttribute("aria-describedby", hint.id);
      }
      label.htmlFor = id;
      var options = root.querySelector("datalist");
      if (options) {
        options.id = id + "-options";
        main.setAttribute("list", options.id);
      }
    });
  }

  window.controls = { connect: connect, target: function (named) {
    var el = target(named);
    if (!el.id) { el.id = "control-" + (++count); }
    return el;
  } };
})();
