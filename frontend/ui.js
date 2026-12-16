/* ============================================================
   ChimCode UI helpers: toasts, modals, formatting, avatars,
   rank chips and small building blocks shared by every view.
   ============================================================ */
(function () {
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const ic = (name, size) => window.icon(name, size);

  const PFP_ICONS = {
    "chim-01": "robot", "ava-astro": "rocket", "ava-neon": "gem", "ava-flame": "flame",
    "ava-void": "globe", "ava-dragon": "sparkle", "ava-crown": "crown", "ava-prism": "palette",
  };

  const ACCENTS = {
    blue: { a: "#2f7bff", b: "#4fd8ff" },
    cyan: { a: "#12b8d8", b: "#7af3ff" },
    violet: { a: "#7c5cff", b: "#c4b5fd" },
    emerald: { a: "#17b978", b: "#8ff0c4" },
    amber: { a: "#e8a317", b: "#ffd166" },
    rose: { a: "#e8507a", b: "#ff9fc0" },
  };

  function hydrateIcons(root) {
    $$("[data-icon]", root || document).forEach((el) => {
      if (el.dataset.iconDone) return;
      const size = el.dataset.size ? Number(el.dataset.size) : undefined;
      el.innerHTML = ic(el.dataset.icon, size);
      el.dataset.iconDone = "1";
    });
  }

  function toast(iconName, title, sub, kind) {
    const wrap = $("#toasts");
    if (!wrap) return;
    const t = document.createElement("div");
    t.className = "toast glass " + (kind || "");
    t.innerHTML =
      '<span class="toast-ic">' + (window.ChimIcons && window.ChimIcons.has(iconName) ? ic(iconName, 20) : ic("sparkle", 20)) + "</span>" +
      '<span class="toast-body"><strong>' + escapeHtml(title) + "</strong>" +
      (sub ? "<span>" + escapeHtml(sub) + "</span>" : "") + "</span>";
    wrap.appendChild(t);
    setTimeout(() => { t.classList.add("out"); setTimeout(() => t.remove(), 420); }, 4600);
  }

  function celebrate(achievements) {
    (achievements || []).forEach((a, i) => {
      setTimeout(() => toast(a.icon || "trophy", "Achievement unlocked", a.name, "ach"), i * 700);
    });
  }

  let modalClose = null;
  function modal(title, build, opts) {
    closeModal();
    const root = $("#modal-root") || document.body;
    const backdrop = document.createElement("div");
    backdrop.className = "modal-backdrop";
    const card = document.createElement("section");
    card.className = "modal glass " + ((opts && opts.size) || "");
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-modal", "true");
    const head = document.createElement("header");
    head.className = "modal-head";
    head.innerHTML = "<h2>" + escapeHtml(title) + "</h2>";
    const close = document.createElement("button");
    close.className = "icon-btn modal-x";
    close.setAttribute("aria-label", "Close");
    close.innerHTML = ic("x", 18);
    head.appendChild(close);
    const body = document.createElement("div");
    body.className = "modal-body";
    card.appendChild(head);
    card.appendChild(body);
    backdrop.appendChild(card);
    root.appendChild(backdrop);
    document.body.classList.add("modal-open");

    const closeFn = () => {
      backdrop.classList.add("out");
      setTimeout(() => {
        backdrop.remove();
        document.body.classList.remove("modal-open");
        modalClose = null;
      }, 180);
    };
    modalClose = closeFn;
    close.addEventListener("click", closeFn);
    backdrop.addEventListener("click", (e) => { if (e.target === backdrop) closeFn(); });
    const onKey = (e) => { if (e.key === "Escape") { closeFn(); document.removeEventListener("keydown", onKey); } };
    document.addEventListener("keydown", onKey);
    if (build) build(body, closeFn);
    hydrateIcons(card);
    return closeFn;
  }

  function closeModal() {
    if (modalClose) modalClose();
  }

  function confirmAction(title, message, okLabel, onOk) {
    modal(title, (body, close) => {
      const p = document.createElement("p");
      p.className = "muted";
      p.textContent = message;
      body.appendChild(p);
      const row = document.createElement("div");
      row.className = "modal-actions";
      const cancel = document.createElement("button");
      cancel.className = "btn btn-ghost";
      cancel.textContent = "Cancel";
      cancel.addEventListener("click", close);
      const ok = document.createElement("button");
      ok.className = "btn btn-primary";
      ok.textContent = okLabel || "Continue";
      ok.addEventListener("click", async () => { close(); await onOk(); });
      row.appendChild(cancel);
      row.appendChild(ok);
      body.appendChild(row);
    }, { size: "sm" });
  }

  function fmt(n) {
    n = Number(n) || 0;
    return n >= 1000 ? (n / 1000).toFixed(n >= 10000 ? 0 : 1) + "k" : String(n);
  }

  function pct(value, target) {
    if (!target) return 0;
    return Math.max(0, Math.min(100, Math.round((value / target) * 100)));
  }

  function timeAgo(ts) {
    const seconds = Math.max(1, Math.floor(Date.now() / 1000) - Number(ts || 0));
    if (seconds < 60) return seconds + "s ago";
    if (seconds < 3600) return Math.floor(seconds / 60) + "m ago";
    if (seconds < 86400) return Math.floor(seconds / 3600) + "h ago";
    return Math.floor(seconds / 86400) + "d ago";
  }

  function avatar(me, size) {
    const pfp = (me && me.pfp) || "chim-01";
    const color = (me && (me.pfpColor || me.profile && me.profile.pfpColor)) || "#2f7bff";
    const s = size || 40;
    return '<span class="avatar" style="--av:' + escapeHtml(color) + ";width:" + s + "px;height:" + s + "px\">" +
      ic(PFP_ICONS[pfp] || "robot", Math.round(s * 0.52)) + "</span>";
  }

  function rankChip(rank, small) {
    if (!rank) return "";
    return '<span class="rank-chip' + (small ? " sm" : "") + '" style="--rank:' + (rank.color || "#2f7bff") + '">' +
      ic(rank.icon || "compass", small ? 12 : 14) + "<b>" + escapeHtml(rank.name) + "</b></span>";
  }

  function bar(value, target, color) {
    const p = pct(value, target);
    return '<span class="bar" style="--bar:' + (color || "var(--blue)") + '"><i style="width:' + p + '%"></i></span>';
  }

  function pageHead(kicker, title, sub, actions) {
    const head = document.createElement("div");
    head.className = "page-head";
    head.innerHTML = "<div><p class=\"eyebrow\">" + escapeHtml(kicker || "") + "</p><h1>" + escapeHtml(title || "") + "</h1>" +
      (sub ? "<p class=\"page-sub\">" + escapeHtml(sub) + "</p>" : "") + "</div>";
    if (actions) {
      const box = document.createElement("div");
      box.className = "page-actions";
      actions.forEach((a) => box.appendChild(a));
      head.appendChild(box);
    }
    return head;
  }

  function empty(iconName, title, sub) {
    const box = document.createElement("div");
    box.className = "empty glass";
    box.innerHTML = '<span class="empty-ic">' + ic(iconName || "compass", 40) + "</span><h3>" +
      escapeHtml(title || "Nothing here yet") + "</h3><p>" + escapeHtml(sub || "") + "</p>";
    return box;
  }

  function spinner(label) {
    const box = document.createElement("div");
    box.className = "loading";
    box.innerHTML = '<span class="spinner"></span><p>' + escapeHtml(label || "Loading…") + "</p>";
    return box;
  }

  function applyAccent(name) {
    const accent = ACCENTS[name] || ACCENTS.blue;
    document.documentElement.style.setProperty("--accent", accent.a);
    document.documentElement.style.setProperty("--accent-2", accent.b);
    document.documentElement.dataset.accent = name || "blue";
  }

  function rarity(r) {
    return "rarity-" + (r || "common");
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      toast("check", "Copied", "Code is on your clipboard.", "good");
    } catch (e) {
      toast("alert", "Copy failed", "Select the code and copy it manually.", "bad");
    }
  }

  function levelChip(level) {
    return '<span class="chip level-' + escapeHtml(level || "beginner") + '">' + escapeHtml(level || "beginner") + "</span>";
  }

  window.ChimUI = {
    $, $$, ic, hydrateIcons, toast, celebrate, modal, closeModal, confirmAction,
    fmt, pct, timeAgo, avatar, rankChip, bar, pageHead, empty, spinner,
    applyAccent, rarity, copyText, levelChip, ACCENTS, PFP_ICONS,
  };
})();
