/* ============================================================
   ChimCode live preview.

   HTML/CSS and JavaScript run inside a sandboxed iframe. Python runs
   through ChimPy, the safe subset interpreter. Console output is
   captured and shown under the frame so mistakes are visible, not
   just described.
   ============================================================ */
(function () {
  const CAPTURE = `
<script>
(function () {
  function send(level, args) {
    var text = Array.prototype.map.call(args, function (v) {
      if (typeof v === "object") { try { return JSON.stringify(v); } catch (e) { return String(v); } }
      return String(v);
    }).join(" ");
    try { parent.postMessage({ source: "chim-preview", type: "console", level: level, text: text }, "*"); } catch (e) {}
  }
  ["log", "info", "warn", "error"].forEach(function (key) {
    var original = console[key];
    console[key] = function () { send(key, arguments); if (original) original.apply(console, arguments); };
  });
  window.addEventListener("error", function (event) {
    send("error", [event.message + (event.lineno ? " (line " + event.lineno + ")" : "")]);
  });
  window.addEventListener("unhandledrejection", function (event) {
    send("error", ["Unhandled promise: " + String(event.reason)]);
  });
  parent.postMessage({ source: "chim-preview", type: "ready" }, "*");
})();
</script>`;

  const BASE_CSS = `
    :root { color-scheme: dark; }
    * { box-sizing: border-box; }
    body { margin: 0; padding: 22px; background: #05070d; color: #eaf2ff; font-family: system-ui, -apple-system, sans-serif; }
    a { color: #4fd8ff; }
    button, input { font: inherit; }
    ::selection { background: rgba(47, 123, 255, .45); }
  `;

  function escapeScript(code) {
    return String(code).replace(/<\/script/gi, "<\\/script");
  }

  function fullHtml(code) {
    const text = String(code || "");
    const base = "<style>html,body{background:#05070d;color:#eaf2ff}</style>";
    if (/<html[\s>]/i.test(text) || /<!doctype/i.test(text)) {
      return text.replace(/<head([^>]*)>/i, "<head$1>" + base);
    }
    return "<!DOCTYPE html><html><head><meta charset=\"utf-8\"><style>" + BASE_CSS +
      "</style></head><body>" + text + "</body></html>";
  }

  function buildHtml(language, code, scaffold) {
    if (language === "htmlcss") {
      const html = fullHtml(code);
      return html.replace(/<head([^>]*)>/i, "<head$1>" + CAPTURE);
    }
    const base = scaffold || "<!DOCTYPE html><html><head><meta charset=\"utf-8\"><style>" + BASE_CSS + "</style></head><body><div id=\"app\"></div><script><!--USER_CODE--><\\/script></body></html>";
    return base
      .replace("<!--USER_CODE-->", escapeScript(code))
      .replace(/<head([^>]*)>/i, "<head$1>" + CAPTURE);
  }

  function deviceWidth(device) {
    if (device === "phone") return 390;
    if (device === "tablet") return 834;
    return 0;
  }

  function mount(host, opts) {
    const options = opts || {};
    const language = options.language || "htmlcss";
    let device = options.device || "tablet";
    let timer = null;
    let currentCode = "";
    let rendered = 0;
    let destroyed = false;

    host.innerHTML = "";
    host.classList.add("preview-host");

    const toolbar = document.createElement("div");
    toolbar.className = "preview-toolbar";
    toolbar.innerHTML =
      '<div class="preview-label"><span class="live-dot"></span>Live preview</div>' +
      '<div class="preview-devices" role="group" aria-label="Preview size">' +
      '<button type="button" class="pv-device" data-device="phone" title="Phone">' + window.icon("phone", 15) + "</button>" +
      '<button type="button" class="pv-device active" data-device="tablet" title="Tablet">' + window.icon("tablet", 15) + "</button>" +
      '<button type="button" class="pv-device" data-device="full" title="Full width">' + window.icon("monitor", 15) + "</button>" +
      "</div>" +
      '<button type="button" class="pv-refresh" title="Run again">' + window.icon("refresh", 15) + "</button>";
    host.appendChild(toolbar);

    const stage = document.createElement("div");
    stage.className = "preview-stage";
    host.appendChild(stage);

    const consoleBox = document.createElement("div");
    consoleBox.className = "preview-console";
    consoleBox.setAttribute("aria-live", "polite");
    consoleBox.innerHTML = '<div class="console-head">' + window.icon("terminal", 14) + "<span>Console</span></div><div class=\"console-lines\"></div>";
    const consoleLines = consoleBox.querySelector(".console-lines");
    host.appendChild(consoleBox);

    let iframe = null;
    let pythonOut = null;

    function setDevice(next) {
      device = next;
      toolbar.querySelectorAll(".pv-device").forEach((b) => b.classList.toggle("active", b.dataset.device === next));
      if (iframe) {
        const width = deviceWidth(next);
        iframe.parentElement.style.width = width ? width + "px" : "100%";
        iframe.parentElement.classList.toggle("fixed-width", !!width);
      }
    }

    function addConsole(level, text) {
      const row = document.createElement("div");
      row.className = "console-line " + level;
      row.textContent = (level === "error" ? "! " : level === "warn" ? "~ " : "› ") + text;
      consoleLines.appendChild(row);
      while (consoleLines.children.length > 80) consoleLines.removeChild(consoleLines.firstChild);
      consoleBox.classList.add("has-output");
    }

    function clearConsole() {
      consoleLines.innerHTML = "";
      consoleBox.classList.remove("has-output");
    }

    function renderHtml(code) {
      clearConsole();
      if (!iframe) {
        iframe = document.createElement("iframe");
        iframe.className = "preview-iframe";
        iframe.setAttribute("sandbox", "allow-scripts allow-forms allow-modals");
        iframe.setAttribute("title", "Live preview");
        stage.innerHTML = "";
        const bezel = document.createElement("div");
        bezel.className = "preview-bezel";
        bezel.appendChild(iframe);
        stage.appendChild(bezel);
        setDevice(device);
      }
      iframe.srcdoc = buildHtml(language, code, options.previewHtml);
      rendered += 1;
      if (options.onRun) options.onRun(rendered);
    }

    function renderPython(code) {
      clearConsole();
      if (!pythonOut) {
        stage.innerHTML = '<div class="console-app"><div class="console-app-bar"><span></span><span></span><span></span><em>python</em></div><pre class="console-app-body"></pre></div>';
        pythonOut = stage.querySelector(".console-app-body");
      }
      const out = window.ChimPy ? window.ChimPy.run(code) : "Console unavailable";
      pythonOut.textContent = out || "(no output)";
      if (out && /Traceback/.test(out)) addConsole("error", out.split("\n")[0]);
      rendered += 1;
      if (options.onRun) options.onRun(rendered);
    }

    function render(code) {
      if (destroyed) return;
      currentCode = code;
      if (language === "console") renderPython(code);
      else renderHtml(code);
    }

    function schedule(code) {
      if (destroyed) return;
      clearTimeout(timer);
      timer = setTimeout(() => render(code), 420);
    }

    function onMessage(event) {
      if (!iframe || event.source !== iframe.contentWindow) return;
      const data = event.data || {};
      if (data.source !== "chim-preview") return;
      if (data.type === "console") addConsole(data.level || "log", data.text || "");
    }
    window.addEventListener("message", onMessage);

    toolbar.querySelectorAll(".pv-device").forEach((b) => {
      b.addEventListener("click", () => setDevice(b.dataset.device));
    });
    toolbar.querySelector(".pv-refresh").addEventListener("click", () => render(currentCode));

    if (language === "console") {
      toolbar.querySelector(".preview-devices").classList.add("hidden");
    }

    return {
      update: schedule,
      render,
      get rendered() { return rendered; },
      destroy() {
        destroyed = true;
        clearTimeout(timer);
        window.removeEventListener("message", onMessage);
        host.innerHTML = "";
      },
    };
  }

  window.ChimPreview = { mount };
})();
