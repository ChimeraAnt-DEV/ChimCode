/* ============================================================
   ChimCode application controller.

   Boot, auth, setup and placement, routing, HUD, Mochi's dock and
   the small actions that span views.
   ============================================================ */
(function () {
  const U = window.ChimUI;
  const $ = U.$;
  const $$ = U.$$;
  const ic = U.ic;
  const D = window.CHIMDATA;

  const state = {
    me: null,
    catalogue: null,
    progress: null,
    route: "home",
    lessonId: null,
    langId: null,
    editor: null,
    preview: null,
    bot: null,
    dockBot: null,
    pageBots: [],
    hintCount: 0,
    lastCode: "",
    seenMistakes: {},
    isChallenge: false,
    lastPreviewEvent: 0,
    achCategory: "all",
    achFilter: "all",
    achSearch: "",
    achLimit: 60,
    shopSlot: "avatar",
    viewUser: null,
    setup: { step: 0, answers: {}, calibration: [], calibrationPassed: 0 },
    voice: true,
  };

  const ROUTE_META = {
    home: ["Overview", "Dashboard"],
    learn: ["Curriculum", "Learn"],
    lesson: ["Studio", "Build"],
    missions: ["Goals", "Missions"],
    achievements: ["Trophy case", "Achievements"],
    shop: ["Cosmetics", "Shop"],
    community: ["People", "Community"],
    profile: ["You", "Profile"],
    cloud: ["Sync", "Cloud"],
  };

  const api = (path, opts) => window.ChimAPI.call(path, opts && opts.method || "GET", opts && opts.body);

  // ---------------------------------------------------------------- boot
  async function boot() {
    U.hydrateIcons(document);
    wireGlobal();
    wireAuth();
    wireSetup();

    let destination = "gate";
    await window.ChimIntro.run({
      work: async () => {
        try { await window.ChimAPI.boot(); } catch (e) { /* local always boots */ }
        try {
          state.me = await api("/me");
          destination = "app";
        } catch (e) {
          state.me = null;
          destination = "gate";
        }
      },
      destination: () => {
        if (destination === "app") enterApp(); else showGate();
      },
    });
  }

  function wireGlobal() {
    $$(".nav-link, .bottom-link").forEach((b) => {
      b.addEventListener("click", () => go(b.dataset.route));
    });
    const navToggle = $("#nav-toggle");
    if (navToggle) navToggle.addEventListener("click", () => $("#app").classList.toggle("nav-open"));
    const rank = $("#hud-rank");
    if (rank) rank.addEventListener("click", openRankModal);
    const mode = $("#mode-badge");
    if (mode) mode.addEventListener("click", () => go("cloud"));
    document.addEventListener("click", (e) => {
      const link = e.target.closest("[data-route]");
      if (link && !link.classList.contains("nav-link") && !link.classList.contains("bottom-link")) {
        go(link.dataset.route);
      }
    });
    window.addEventListener("hashchange", () => {
      const route = location.hash.replace("#", "");
      if (route === "lesson" && !state.lessonId) return;
      if (route && ROUTE_META[route] && route !== state.route) go(route);
    });
  }

  // ---------------------------------------------------------------- gate
  function wireAuth() {
    $$(".auth-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        $$(".auth-tab").forEach((t) => t.classList.toggle("active", t === tab));
        $("#form-register").classList.toggle("hidden", tab.dataset.tab !== "register");
        $("#form-login").classList.toggle("hidden", tab.dataset.tab !== "login");
        $("#gate-error").textContent = "";
        $("#gate-title").textContent = tab.dataset.tab === "register" ? "Create your account" : "Welcome back";
        $("#gate-sub").textContent = tab.dataset.tab === "register"
          ? "Local-first. Your account lives on this device unless you connect a cloud."
          : "Sign in with the password you set on this device.";
      });
    });

    $$("[data-toggle-password]").forEach((b) => {
      b.addEventListener("click", () => {
        const input = $("#" + b.dataset.togglePassword);
        input.type = input.type === "password" ? "text" : "password";
        b.innerHTML = ic(input.type === "password" ? "eye" : "eye-off", 17);
      });
    });

    const pw = $("#reg-password");
    if (pw) {
      pw.addEventListener("input", () => {
        const v = pw.value;
        let score = 0;
        if (v.length >= 8) score += 1;
        if (v.length >= 12) score += 1;
        if (/[A-Z]/.test(v) && /[a-z]/.test(v)) score += 1;
        if (/[0-9]/.test(v)) score += 1;
        if (/[^A-Za-z0-9]/.test(v)) score += 1;
        const meter = $("#pw-meter");
        meter.dataset.score = score;
        meter.querySelector("i").style.width = (score / 5) * 100 + "%";
        $("#pw-hint").textContent = ["Too short", "Weak", "Okay", "Good", "Strong", "Excellent"][score];
      });
    }

    $("#form-register").addEventListener("submit", async (e) => {
      e.preventDefault();
      const f = e.target;
      const err = $("#gate-error");
      err.textContent = "";
      const btn = f.querySelector("button[type=submit]");
      btn.disabled = true;
      btn.innerHTML = '<span class="spinner tiny"></span> Creating…';
      try {
        const r = await api("/auth/register", { method: "POST", body: {
          username: f.username.value.trim(), email: f.email.value.trim(), password: f.password.value,
        }});
        await afterAuth(r.me || await api("/me"));
      } catch (e2) {
        err.textContent = e2.message;
      } finally {
        btn.disabled = false;
        btn.innerHTML = "Start building";
      }
    });

    $("#form-login").addEventListener("submit", async (e) => {
      e.preventDefault();
      const f = e.target;
      const err = $("#gate-error");
      err.textContent = "";
      const btn = f.querySelector("button[type=submit]");
      btn.disabled = true;
      btn.innerHTML = '<span class="spinner tiny"></span> Signing in…';
      try {
        const r = await api("/auth/login", { method: "POST", body: {
          username: f.username.value.trim(), password: f.password.value,
        }});
        await afterAuth(r.me || await api("/me"));
      } catch (e2) {
        err.textContent = e2.message;
      } finally {
        btn.disabled = false;
        btn.innerHTML = "Enter ChimCode";
      }
    });

    $("#gate-cloud").addEventListener("click", () => window.ChimViews.openCloudModal());
  }

  async function afterAuth(me) {
    state.me = me;
    U.applyAccent(me.accent || "blue");
    if (!me.onboarded) {
      showSetup();
    } else {
      await enterApp();
    }
  }

  function ensureGateMochi() {
    if (state.gateBot) { state.gateBot.setState("wave"); return; }
    const host = $("#gate-mochi");
    if (host && window.Mochi) {
      state.gateBot = new window.Mochi(host, 140);
      state.gateBot.setState("wave");
    }
  }

  function ensureSetupMochi() {
    if (state.setupBot) { state.setupBot.setState("thinking"); return; }
    const host = $("#setup-mochi");
    if (host && window.Mochi) {
      state.setupBot = new window.Mochi(host, 200);
      state.setupBot.setState("thinking");
    }
  }

  function showGate() {
    $("#gate").classList.remove("hidden");
    $("#setup").classList.add("hidden");
    $("#app").classList.add("hidden");
    $("#bot-dock").classList.add("hidden");
    ensureGateMochi();
    renderAccounts();
    const health = api("/health").then((h) => {
      $("#stat-ach").textContent = h.achievements;
      $("#stat-langs").textContent = h.languages;
      $("#stat-lessons").textContent = h.lessons;
    }).catch(() => {});
    U.hydrateIcons($("#gate"));
  }

  function renderAccounts() {
    const wrap = $("#account-switcher");
    if (!wrap) return;
    const accounts = window.ChimLocal.accounts ? window.ChimLocal.accounts() : [];
    if (!accounts.length) { wrap.classList.add("hidden"); return; }
    wrap.classList.remove("hidden");
    wrap.innerHTML = '<p class="eyebrow">Profiles on this device</p>';
    const list = document.createElement("div");
    list.className = "account-chips";
    accounts.forEach((a) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "account-chip";
      b.innerHTML = U.avatar(a, 28) + "<span>" + escapeHtml(a.username) + "</span>" + (a.hasPassword ? ic("lock", 12) : ic("alert", 12));
      b.addEventListener("click", () => {
        $$(".auth-tab").forEach((t) => t.classList.toggle("active", t.dataset.tab === "login"));
        $("#form-register").classList.add("hidden");
        $("#form-login").classList.remove("hidden");
        $("#login-username").value = a.username;
        $("#gate-title").textContent = "Welcome back";
        $("#gate-sub").textContent = "Enter the password for " + a.username + ".";
        $("#login-password").focus();
      });
      list.appendChild(b);
    });
    wrap.appendChild(list);
  }

  // ---------------------------------------------------------------- setup
  const SETUP_STEPS = [
    {
      key: "goal", title: "What do you want to build?", sub: "Mochi will shape the path around it.",
      options: [
        { v: "Websites & interfaces", i: "monitor", d: "HTML, CSS, JavaScript" },
        { v: "Bots & automation", i: "robot", d: "Python scripts and APIs" },
        { v: "Games & graphics", i: "gamepad", d: "Canvas, C++, engines" },
        { v: "Data & analysis", i: "chart", d: "Python, SQL, R" },
        { v: "A career in tech", i: "bag", d: "Fundamentals that transfer" },
      ],
    },
    {
      key: "experience", title: "Where are you starting?", sub: "This sets your first rank. The calibration can refine it.",
      options: [
        { v: "beginner", label: "Beginner", i: "compass", d: "I have never written code" },
        { v: "some", label: "I know some code", i: "code", d: "I can follow examples" },
        { v: "professional", label: "I'm a professional", i: "crown", d: "I ship code for a living" },
      ],
    },
    {
      key: "languages", multi: true, title: "What interests you?", sub: "Pick at least one. You can change this later.",
      options: [
        { v: "htmlcss", label: "HTML & CSS", i: "palette" },
        { v: "javascript", label: "JavaScript", i: "bolt" },
        { v: "python", label: "Python", i: "code" },
        { v: "cpp", label: "C++", i: "settings" },
        { v: "sql", label: "SQL", i: "db" },
        { v: "bash", label: "Bash", i: "terminal" },
      ],
    },
    {
      key: "hours", title: "How much time per day?", sub: "A realistic plan beats an ambitious one you skip.",
      options: [
        { v: "15 minutes", i: "timer", d: "A short daily build" },
        { v: "30 minutes", i: "clock", d: "The sweet spot" },
        { v: "60 minutes", i: "rocket", d: "Serious pace" },
        { v: "As much as it takes", i: "flame", d: "Deep work" },
      ],
    },
    { key: "calibration", title: "Placement check", sub: "Three tiny tasks. Skip if you would rather start at your self-reported rank." },
  ];

  const CALIBRATION = [
    {
      lang: "Python", prompt: "Write one line that prints exactly: ChimCode",
      placeholder: 'print("ChimCode")', hint: 'Use print() and put ChimCode in quotes.',
      test: (code) => /print\s*\(\s*(['"])ChimCode\1\s*\)/.test(code),
    },
    {
      lang: "CSS", prompt: "Write one CSS declaration that rounds corners to 12px.",
      placeholder: "border-radius: 12px;", hint: "The property is border-radius.",
      test: (code) => /border-radius\s*:\s*12px\s*;?/.test(code),
    },
    {
      lang: "JavaScript", prompt: 'Write one line that logs exactly "ready" to the console.',
      placeholder: 'console.log("ready")', hint: "Use console.log with a string.",
      test: (code) => /console\.log\s*\(\s*(['"])ready\1\s*\)/.test(code),
    },
  ];

  function wireSetup() {
    $("#setup-back").addEventListener("click", () => {
      if (state.setup.step > 0) { state.setup.step -= 1; renderSetup(); }
    });
    $("#setup-next").addEventListener("click", async () => {
      const step = SETUP_STEPS[state.setup.step];
      if (step.key === "calibration") {
        await finishSetup();
      } else if (state.setup.step < SETUP_STEPS.length - 1) {
        state.setup.step += 1;
        renderSetup();
      }
    });
    $("#setup-skip").addEventListener("click", async () => {
      state.setup.calibration = [];
      await finishSetup();
    });
  }

  function showSetup() {
    $("#gate").classList.add("hidden");
    $("#app").classList.add("hidden");
    $("#setup").classList.remove("hidden");
    ensureSetupMochi();
    state.setup = { step: 0, answers: {}, calibration: [], calibrationPassed: 0 };
    renderSetup();
  }

  function renderSetup() {
    const step = SETUP_STEPS[state.setup.step];
    const total = SETUP_STEPS.length;
    $("#setup-progress").style.width = Math.round(((state.setup.step + 1) / total) * 100) + "%";
    $("#setup-kicker").textContent = "Step " + (state.setup.step + 1) + " of " + total;
    $("#setup-title").textContent = step.title;
    $("#setup-sub").textContent = step.sub;
    const box = $("#setup-content");
    box.innerHTML = "";
    const next = $("#setup-next");
    const back = $("#setup-back");
    const skip = $("#setup-skip");
    back.style.visibility = state.setup.step === 0 ? "hidden" : "visible";
    skip.classList.toggle("hidden", step.key !== "calibration");
    next.classList.toggle("hidden", step.key === "calibration" && state.setup.calibrationPassed < 3 && state.setup.calibration.length < 3);
    next.textContent = state.setup.step === total - 1 ? "Finish setup" : "Continue";

    if (step.key === "calibration") {
      renderCalibration(box, next);
      U.hydrateIcons($("#setup"));
      return;
    }

    const options = document.createElement("div");
    options.className = "setup-options" + (step.multi ? " multi" : "");
    step.options.forEach((opt) => {
      const b = document.createElement("button");
      b.type = "button";
      const selected = step.multi
        ? (state.setup.answers[step.key] || []).indexOf(opt.v) >= 0
        : state.setup.answers[step.key] === opt.v;
      b.className = "setup-option" + (selected ? " selected" : "");
      b.innerHTML = '<span class="so-ic">' + ic(opt.i, 22) + "</span><span class=\"so-body\"><b>" + escapeHtml(opt.label || opt.v) + "</b>" +
        (opt.d ? "<small>" + escapeHtml(opt.d) + "</small>" : "") + "</span>" +
        (selected ? '<span class="so-check">' + ic("check", 15) + "</span>" : "");
      b.addEventListener("click", () => {
        if (step.multi) {
          const arr = state.setup.answers[step.key] || [];
          const i = arr.indexOf(opt.v);
          if (i >= 0) arr.splice(i, 1); else arr.push(opt.v);
          state.setup.answers[step.key] = arr;
        } else {
          state.setup.answers[step.key] = opt.v;
        }
        renderSetup();
      });
      options.appendChild(b);
    });
    box.appendChild(options);
    next.disabled = !hasSetupAnswer(step);
    U.hydrateIcons($("#setup"));
  }

  function hasSetupAnswer(step) {
    const v = state.setup.answers[step.key];
    if (step.multi) return Array.isArray(v) && v.length > 0;
    return !!v;
  }

  function renderCalibration(box, next) {
    const index = state.setup.calibration.length;
    if (index >= CALIBRATION.length) {
      const done = document.createElement("div");
      done.className = "calibration-done";
      done.innerHTML = '<span class="cal-ic">' + ic("check-circle", 36) + "</span><h3>" + state.setup.calibrationPassed + " of " + CALIBRATION.length + " correct</h3>" +
        "<p>Your starting rank will be calibrated from this and your self-report. You can always move up by passing real work.</p>";
      box.appendChild(done);
      next.classList.remove("hidden");
      next.textContent = "Finish setup";
      next.disabled = false;
      return;
    }
    const task = CALIBRATION[index];
    const wrap = document.createElement("div");
    wrap.className = "calibration-card";
    wrap.innerHTML = '<div class="cal-head"><span class="chip chip-ic">' + ic("code", 13) + task.lang + '</span><span class="cal-progress">' + (index + 1) + " / " + CALIBRATION.length + "</span></div>" +
      '<p class="cal-prompt">' + escapeHtml(task.prompt) + "</p>" +
      '<textarea id="cal-code" class="cal-code" rows="2" spellcheck="false" placeholder="' + escapeHtml(task.placeholder) + '"></textarea>' +
      '<p class="cal-feedback" id="cal-feedback"></p>' +
      '<div class="cal-actions"><button class="btn btn-sm btn-ghost" id="cal-hint">' + ic("bulb", 13) + "Hint</button>" +
      '<button class="btn btn-sm btn-primary" id="cal-check">Check</button></div>';
    box.appendChild(wrap);
    next.classList.add("hidden");
    $("#cal-hint", wrap).addEventListener("click", () => {
      $("#cal-feedback", wrap).textContent = task.hint;
    });
    const check = () => {
      const code = $("#cal-code", wrap).value;
      const fb = $("#cal-feedback", wrap);
      if (task.test(code)) {
        state.setup.calibrationPassed += 1;
        state.setup.calibration.push({ lang: task.lang, code });
        fb.textContent = "Correct. Next one.";
        fb.className = "cal-feedback good";
        setTimeout(() => renderSetup(), 500);
      } else {
        fb.textContent = "Not quite. " + task.hint;
        fb.className = "cal-feedback bad";
      }
    };
    $("#cal-check", wrap).addEventListener("click", check);
    $("#cal-code", wrap).addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); check(); }
    });
    setTimeout(() => { const el = $("#cal-code", wrap); if (el) el.focus(); }, 60);
  }

  async function finishSetup() {
    const a = state.setup.answers;
    try {
      await api("/onboarding", { method: "POST", body: {
        goal: a.goal || "", experience: a.experience || "beginner",
        languages: a.languages || [], hours: a.hours || "", motivation: a.goal || "",
      }});
      if (state.setup.calibration.length) {
        await api("/rank/calibrate", { method: "POST", body: {
          passed: state.setup.calibrationPassed, total: CALIBRATION.length, experience: a.experience || "beginner",
        }});
      }
      state.me = await api("/me");
      U.applyAccent(state.me.accent || "blue");
      await enterApp();
      U.toast("sparkle", "You are in", "Your path starts at " + state.me.rank.rank.name + ".", "good");
    } catch (e) {
      U.toast("alert", "Could not finish setup", e.message, "bad");
    }
  }

  // ---------------------------------------------------------------- app
  async function enterApp() {
    $("#gate").classList.add("hidden");
    $("#setup").classList.add("hidden");
    $("#app").classList.remove("hidden");
    $("#bot-dock").classList.remove("hidden");
    U.applyAccent(state.me.accent || "blue");
    refreshHud();
    initBotDock();
    await go("home");
  }

  function go(route, param) {
    if (!ROUTE_META[route]) route = "home";
    if (route === "lesson" && !state.lessonId) route = "learn";
    state.route = route;
    if (route === "learn") state.langId = param || null;
    if (route === "profile") state.viewUser = param || null;
    else if (route !== "profile") state.viewUser = null;
    $$(".nav-link, .bottom-link").forEach((b) => b.classList.toggle("active", b.dataset.route === route || (route === "lesson" && b.dataset.route === "learn")));
    const meta = ROUTE_META[route];
    const kicker = $("#page-kicker");
    const title = $("#page-title");
    if (kicker) kicker.textContent = meta[0];
    if (title) title.textContent = meta[1];
    $("#app").classList.remove("nav-open");
    window.scrollTo({ top: 0, behavior: "smooth" });
    if (location.hash !== "#" + route) history.replaceState(null, "", "#" + route);
    renderCurrent();
    return Promise.resolve();
  }

  async function renderCurrent() {
    const view = $("#view");
    if (!view) return;
    if (state.route === "lesson" && !state.lessonId) state.route = "learn";
    state.pageBots.forEach((b) => b.destroy());
    state.pageBots = [];
    if (state.preview) { state.preview.destroy(); state.preview = null; }
    state.editor = null;
    view.innerHTML = "";
    view.appendChild(U.spinner("Loading…"));
    const route = state.route;
    const meta = ROUTE_META[route];
    if (meta) {
      $("#page-kicker").textContent = meta[0];
      $("#page-title").textContent = meta[1];
    }
    try {
      const fn = route === "lesson" ? window.ChimViews.lesson : window.ChimViews[route];
      if (!fn) throw new Error("Unknown view");
      await fn(view);
      U.hydrateIcons(view);
    } catch (e) {
      view.innerHTML = "";
      const box = U.empty("alert", "Something went wrong", e && e.message ? e.message : "Try again.");
      view.appendChild(box);
    }
    refreshHud();
  }

  function openLesson(id) {
    state.lessonId = id;
    state.route = "lesson";
    $$(".nav-link, .bottom-link").forEach((b) => b.classList.toggle("active", b.dataset.route === "learn"));
    $("#page-kicker").textContent = "Studio";
    $("#page-title").textContent = "Build";
    if (location.hash !== "#lesson") history.replaceState(null, "", "#lesson");
    window.scrollTo({ top: 0, behavior: "smooth" });
    renderCurrent();
  }

  // ---------------------------------------------------------------- HUD
  function refreshHud() {
    const me = state.me;
    if (!me) return;
    const set = (id, value) => { const el = $("#" + id); if (el) el.textContent = value; };
    set("hud-books", U.fmt(me.books));
    set("hud-xp", U.fmt(me.xp));
    set("hud-streak", me.streak || 0);
    const rank = me.rank || { rank: { name: "Explorer", color: "#2f7bff", icon: "compass" }, points: 0 };
    const rankBtn = $("#hud-rank");
    if (rankBtn) rankBtn.innerHTML = U.rankChip(rank.rank, true);
    const avatar = $("#hud-avatar");
    if (avatar) avatar.innerHTML = U.avatar(me, 38);
    const side = $("#side-rank");
    if (side) side.innerHTML = U.rankChip(rank.rank) + '<span class="side-rank-pts">' + U.fmt(rank.points) + " pts</span>" +
      (rank.next ? '<span class="side-rank-next">' + rank.progress + "% to " + rank.next.name + "</span>" : "");
    const badge = $("#mode-badge");
    if (badge) {
      const cloud = window.ChimAPI.mode === "server";
      badge.innerHTML = ic(cloud ? "cloud" : "wifi-off", 13) + (cloud ? "Cloud" : "Offline");
      badge.classList.toggle("cloud", cloud);
    }
  }

  async function refreshMe() {
    try {
      state.me = await api("/me");
      U.applyAccent(state.me.accent || "blue");
      refreshHud();
    } catch (e) { /* session may have ended */ }
    return state.me;
  }

  // ---------------------------------------------------------------- bot
  function initBotDock() {
    if (state.dockBot) return;
    const host = $("#bot-stage-dock");
    if (host) state.dockBot = new window.Mochi(host, 110);
    const toggle = $("#bot-toggle");
    if (toggle) {
      toggle.addEventListener("click", () => openBot());
    }
    const close = $("#bot-close");
    if (close) close.addEventListener("click", () => $("#bot-panel").classList.add("hidden"));
    const voice = $("#bot-voice");
    if (voice) {
      voice.addEventListener("click", () => {
        state.voice = !state.voice;
        voice.innerHTML = ic(state.voice ? "volume" : "volume-off", 17);
        voice.title = state.voice ? "Mute Mochi" : "Unmute Mochi";
      });
    }
    const form = $("#bot-form");
    if (form) {
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const input = $("#bot-input");
        const q = input.value.trim();
        if (!q) return;
        input.value = "";
        addBotMsg("me", q);
        if (!state.lesson) {
          botSay(generalReply(q));
          return;
        }
        if (state.dockBot) state.dockBot.setState("thinking");
        try {
          const reply = await api("/bot/help", { method: "POST", body: { lesson_id: state.lesson.id, code: state.lastCode, question: q } });
          botSay(reply.spoken, reply);
          U.celebrate(reply.newAchievements);
        } catch (err) {
          botSay("I could not reach my notes just then. Try again.");
        }
      });
    }
  }

  function generalReply(q) {
    const lower = q.toLowerCase();
    if (/rank|level|status/.test(lower)) return "Your rank is earned by passing work at or above your tier. Hints lower the points; a clean pass at a hard level moves you fastest.";
    if (/mission/.test(lower)) return "Missions live in the Missions tab. They need real passes, previews, fixes or streak days. Nothing completes by opening the app.";
    if (/cloud|sync|server/.test(lower)) return "ChimCode runs offline first. Connect a server you deployed from the Cloud screen, then push or pull your progress.";
    if (/html|css|preview/.test(lower)) return "Open an HTML/CSS studio build. The right panel renders your page live, so you can see the mistake instead of guessing.";
    if (/start|lesson|learn/.test(lower)) return "Open Learn, pick the build at your rank, and write code. I will point at the line that needs work.";
    return "Open a lesson and ask me there. I can see your code, the hidden requirements and the exact line that is failing.";
  }

  function addBotMsg(who, text, reply) {
    const box = $("#bot-messages");
    if (!box) return;
    const m = document.createElement("div");
    m.className = "bot-msg " + who;
    let html = escapeHtml(text);
    if (reply && reply.steps && reply.steps.length) {
      html += '<ul class="msg-steps">' + reply.steps.slice(0, 4).map((s) => "<li>" + escapeHtml(s.detail) + "</li>").join("") + "</ul>";
    }
    m.innerHTML = html;
    box.appendChild(m);
    box.scrollTop = box.scrollHeight;
  }

  function botSay(text, reply) {
    addBotMsg("bot", text, reply);
    if (state.dockBot) { state.dockBot.setState("talking"); state.dockBot.talk(1200 + text.length * 35); }
    speak(text);
  }

  function speak(text) {
    if (!state.voice) return;
    try {
      if (window.mochiVoice && typeof window.mochiVoice.speak === "function") {
        window.mochiVoice.speak(text);
        return;
      }
      if (window.speechSynthesis) {
        const utter = new SpeechSynthesisUtterance(text);
        utter.rate = 1.02;
        utter.pitch = 1.05;
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(utter);
      }
    } catch (e) { /* voice is optional */ }
  }

  function openBot() {
    const panel = $("#bot-panel");
    if (!panel) return;
    panel.classList.remove("hidden");
    if (state.dockBot) state.dockBot.setState("happy");
    if (!state.botGreeted) {
      state.botGreeted = true;
      botSay("Hi, I'm Mochi. Open a build and I will hover over the exact line that needs work.");
    }
    const input = $("#bot-input");
    if (input) input.focus();
  }

  // ---------------------------------------------------------------- actions
  async function claimMission(id) {
    try {
      const r = await api("/missions/claim", { method: "POST", body: { id } });
      state.me = r.me;
      refreshHud();
      U.celebrate(r.newAchievements);
      U.toast("target", "Mission claimed", "+" + r.books + " Books · +" + r.xp + " XP", "good");
      renderCurrent();
    } catch (e) {
      U.toast("alert", "Could not claim", e.message, "bad");
    }
  }

  function afterSubmit(r) {
    api("/progress").then((p) => { state.progress = p; }).catch(() => {});
    if (r.rankChange && r.rankChange.promoted) {
      U.toast("crown", "Rank up", "You are now " + r.rankChange.payload.rank.name + ".", "ach");
      if (state.dockBot) state.dockBot.celebrate(3000);
    }
    if (r.rewards && r.rewards.newAchievements) U.celebrate(r.rewards.newAchievements);
    refreshMe();
  }

  async function signOut(prefill) {
    try { await api("/auth/logout", { method: "POST" }); } catch (e) { /* ignore */ }
    state.me = null;
    state.route = "home";
    state.lessonId = null;
    if (window.ChimAPI.mode === "server") {
      window.ChimAPI.setServer("");
      window.ChimAPI.cloud.logout();
    }
    showGate();
    if (prefill) {
      $$(".auth-tab").forEach((t) => t.classList.toggle("active", t.dataset.tab === "login"));
      $("#form-register").classList.add("hidden");
      $("#form-login").classList.remove("hidden");
      $("#login-username").value = prefill;
      $("#login-password").focus();
    }
    U.toast("logout", "Signed out", "Your local account is still on this device.", "good");
  }

  async function openRankModal() {
    let rank;
    try { rank = await api("/rank"); } catch (e) { rank = state.me && state.me.rank; }
    if (!rank) return;
    U.modal("How rank works", (body) => {
      const head = document.createElement("div");
      head.className = "rank-modal-head";
      head.innerHTML = U.rankChip(rank.rank) + '<div><b>' + U.fmt(rank.points) + " points</b><small>" + escapeHtml(rank.rank.blurb || "") + "</small></div>";
      body.appendChild(head);
      const ladder = document.createElement("div");
      ladder.className = "rank-ladder";
      (rank.ranks || D.rank.ranks).forEach((r) => {
        const active = r.id === rank.rank.id;
        const done = rank.points >= r.minPoints;
        const row = document.createElement("div");
        row.className = "rank-step" + (active ? " active" : "") + (done ? " done" : "");
        row.innerHTML = '<span class="rs-ic">' + ic(r.icon, 18) + "</span><span class=\"rs-body\"><b>" + escapeHtml(r.name) + "</b><small>" + escapeHtml(r.blurb) + "</small></span>" +
          '<span class="rs-pts">' + r.minPoints + " pts</span>";
        ladder.appendChild(row);
      });
      body.appendChild(ladder);
      const rules = document.createElement("div");
      rules.className = "rank-rules";
      rules.innerHTML = '<p class="eyebrow">How points are earned</p><ul>' +
        "<li>A first clean pass at or above your rank is worth full points.</li>" +
        "<li>Hints reduce the value. Repeated attempts reduce it a little.</li>" +
        "<li>A hard challenge is worth 35% more.</li>" +
        "<li>Re-running a finished lesson pays nothing. Practice is free, farming is not.</li>" +
        "<li>Sustained failure below your rank recalibrates you down after a review window.</li>" +
        "</ul>";
      body.appendChild(rules);
      if (rank.history && rank.history.length) {
        const hist = document.createElement("div");
        hist.className = "rank-history";
        hist.innerHTML = '<p class="eyebrow">Recent evidence</p>' + rank.history.slice(0, 8).map((h) => '<div class="rank-event"><span>' + escapeHtml(h.title || h.lesson) + "</span><b>+" + h.points + "</b></div>").join("");
        body.appendChild(hist);
      }
    }, { size: "md" });
  }

  window.ChimApp = {
    state, api, go, renderCurrent, openLesson, openBot, botSay, speak,
    refreshMe, refreshHud, claimMission, afterSubmit, signOut, openRankModal,
  };

  document.addEventListener("DOMContentLoaded", boot);
})();
