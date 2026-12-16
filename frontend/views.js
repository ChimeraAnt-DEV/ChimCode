/* ============================================================
   ChimCode views: dashboard, learn path, studio lesson, missions,
   achievements, shop, community, profile and cloud settings.
   ============================================================ */
(function () {
  const U = window.ChimUI;
  const D = window.CHIMDATA;
  const $ = U.$;
  const ic = U.ic;
  const esc = escapeHtml;

  const LANG = {};
  const LESSON = {};
  const ALL = [];
  D.languages.forEach((lang) => {
    LANG[lang.id] = lang;
    lang.lessons.forEach((lesson) => {
      lesson.languageName = lang.name;
      lesson.languageColor = lang.color;
      lesson.languageIcon = lang.icon;
      LESSON[lesson.id] = lesson;
      ALL.push(lesson);
    });
  });

  const RANKS = (D.rank && D.rank.ranks) || [];
  const rankIndex = (id) => Math.max(0, RANKS.findIndex((r) => r.id === id));
  const rankMeta = (id) => RANKS.find((r) => r.id === id) || RANKS[0] || { id: "explorer", name: "Explorer", color: "#2f7bff", icon: "compass" };

  const app = () => window.ChimApp;
  const state = () => window.ChimApp.state;
  const api = (path, opts) => window.ChimApp.api(path, opts);

  function mountMochi(host, size, stateName) {
    if (!host || !window.Mochi) return null;
    const mochi = new window.Mochi(host, size);
    if (stateName) mochi.setState(stateName);
    state().pageBots.push(mochi);
    return mochi;
  }

  function progressFor(progress) {
    const out = {};
    (progress || []).forEach((p) => { out[p.lesson_id] = p; });
    return out;
  }

  function isDone(p) { return p && (p.status === "completed" || p.status === "challenged"); }

  function nextLesson(progress, rankId) {
    const done = progressFor(progress);
    const rank = rankIndex(rankId);
    const pool = ALL.filter((l) => !isDone(done[l.id]));
    if (!pool.length) return null;
    pool.sort((a, b) => {
      const ra = rankIndex(a.rank) - rank;
      const rb = rankIndex(b.rank) - rank;
      const scoreA = ra < 0 ? 100 + Math.abs(ra) : ra;
      const scoreB = rb < 0 ? 100 + Math.abs(rb) : rb;
      if (scoreA !== scoreB) return scoreA - scoreB;
      const studioA = a.id.indexOf("studio-") === 0 ? 0 : 1;
      const studioB = b.id.indexOf("studio-") === 0 ? 0 : 1;
      if (studioA !== studioB) return studioA - studioB;
      return (a.minutes || 0) - (b.minutes || 0);
    });
    return pool[0];
  }

  function statusChip(p) {
    if (!p) return '<span class="chip chip-muted">Not started</span>';
    if (p.status === "challenged") return '<span class="chip chip-good">' + ic("check", 12) + " Mastered</span>";
    if (p.status === "completed") return '<span class="chip chip-good">' + ic("check", 12) + " Done</span>";
    return '<span class="chip chip-warn">In progress</span>';
  }

  function lessonRow(lesson, p, opts) {
    const row = document.createElement("button");
    row.className = "lesson-row" + (isDone(p) ? " done" : "");
    row.type = "button";
    const lang = LANG[lesson.language] || {};
    const preview = lesson.preview && lesson.preview !== "none"
      ? '<span class="lr-preview" title="Live preview">' + ic("play", 12) + "</span>" : "";
    row.innerHTML =
      '<span class="lr-icon" style="--lang:' + (lesson.languageColor || lang.color || "#2f7bff") + '">' + ic(lesson.languageIcon || lang.icon || "code", 18) + "</span>" +
      '<span class="lr-body"><span class="lr-title">' + esc(lesson.title) + preview + "</span>" +
      '<span class="lr-meta">' + esc(lesson.concept) + " · " + lesson.minutes + " min</span></span>" +
      U.levelChip(lesson.level) + statusChip(p) +
      '<span class="lr-go">' + ic("arrow-right", 16) + "</span>";
    row.addEventListener("click", () => app().openLesson(lesson.id));
    if (opts && opts.onClick) {
      row.addEventListener("click", () => opts.onClick(lesson));
    }
    return row;
  }

  // ================================================================ HOME
  async function renderHome(view) {
    const s = state();
    const me = s.me;
    const [progress, missions] = await Promise.all([api("/progress"), api("/missions")]);
    const p = progressFor(progress.progress);
    const rank = me.rank || progress.rank;
    const next = nextLesson(progress.progress, me.rankId || rank.rank.id);
    const daily = (missions.missions || []).filter((m) => m.cadence === "daily");
    const claimable = (missions.missions || []).filter((m) => m.complete && !m.claimed).length;

    view.innerHTML = "";
    const hero = document.createElement("section");
    hero.className = "home-hero glass";
    hero.innerHTML =
      '<div class="home-hero-copy">' +
      '<p class="eyebrow">' + ic("sparkle", 13) + " Welcome back</p>" +
      "<h1>" + esc(me.username) + ', your next build is waiting.</h1>' +
      '<p class="page-sub">' + (next ? "Mochi picked <b>" + esc(next.title) + "</b> for your " + esc(rankMeta(me.rankId || rank.rank.id).name) + " rank. Three ideas, then you build it." : "You have cleared the current path. Pick a language and go deeper.") + "</p>" +
      '<div class="hero-actions">' +
      (next ? '<button class="btn btn-primary" id="home-continue">' + ic("play", 16) + "Continue building</button>" : "") +
      '<button class="btn btn-ghost" id="home-missions">' + ic("target", 16) + "Daily missions" + (claimable ? ' <span class="dot-count">' + claimable + "</span>" : "") + "</button>" +
      "</div>" +
      '<div class="hero-mini">' +
      '<span>' + U.rankChip(rank.rank) + "</span>" +
      '<span class="chip chip-ic">' + ic("flame", 13) + (me.streak || 0) + " day streak</span>" +
      '<span class="chip chip-ic">' + ic("book", 13) + U.fmt(me.books) + " Books</span>" +
      "</div></div>" +
      '<div class="home-hero-mochi"><div id="home-mochi" class="mochi-stage md"></div>' +
      '<div class="hero-mochi-label">' + ic("robot", 14) + "Mochi · your tutor</div></div>";
    view.appendChild(hero);
    mountMochi($("#home-mochi", hero), 170, "thumbsup");

    const grid = document.createElement("div");
    grid.className = "widget-grid";
    view.appendChild(grid);

    // rank widget
    const rankCard = document.createElement("section");
    rankCard.className = "widget glass widget-rank";
    rankCard.innerHTML =
      '<div class="widget-head"><span class="widget-ic">' + ic("compass", 18) + "</span><h2>Rank</h2>" +
      '<button class="link-btn" id="rank-open">How it works</button></div>' +
      '<div class="rank-big">' + U.rankChip(rank.rank) + '<strong>' + U.fmt(rank.points) + " pts</strong></div>" +
      '<p class="muted small">' + esc(rank.rank.blurb || "") + "</p>" +
      (rank.next
        ? '<div class="bar-label"><span>Next: ' + esc(rank.next.name) + "</span><span>" + rank.progress + "%</span></div>" + U.bar(rank.points, rank.next.minPoints, rank.rank.color)
        : '<div class="chip chip-good">Top rank reached</div>');
    grid.appendChild(rankCard);
    $("#rank-open", rankCard).addEventListener("click", () => app().openRankModal());

    // missions widget
    const missionCard = document.createElement("section");
    missionCard.className = "widget glass widget-missions";
    missionCard.innerHTML = '<div class="widget-head"><span class="widget-ic">' + ic("target", 18) + "</span><h2>Today's missions</h2>" +
      '<button class="link-btn" id="all-missions">All missions</button></div>';
    const mlist = document.createElement("div");
    mlist.className = "mini-missions";
    daily.forEach((m) => mlist.appendChild(missionMini(m)));
    missionCard.appendChild(mlist);
    grid.appendChild(missionCard);
    $("#all-missions", missionCard).addEventListener("click", () => app().go("missions"));

    // streak widget
    const streak = document.createElement("section");
    streak.className = "widget glass widget-streak";
    const active = new Set(me.activeDays || []);
    const days = [];
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(); d.setDate(d.getDate() - i);
      const key = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
      days.push({ label: ["S", "M", "T", "W", "T", "F", "S"][d.getDay()], on: active.has(key) });
    }
    streak.innerHTML = '<div class="widget-head"><span class="widget-ic">' + ic("flame", 18) + "</span><h2>Streak</h2></div>" +
      '<div class="streak-big"><strong>' + (me.streak || 0) + '</strong><span>days</span></div>' +
      '<div class="streak-days">' + days.map((d) => '<span class="' + (d.on ? "on" : "") + '"><i>' + d.label + "</i><b>" + (d.on ? "✓" : "") + "</b></span>").join("") + "</div>" +
      '<p class="muted small">Show up, build something real, keep the chain.</p>';
    grid.appendChild(streak);

    // weekly chart
    const chartCard = document.createElement("section");
    chartCard.className = "widget glass widget-chart";
    const counts = [];
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(); d.setDate(d.getDate() - i);
      const key = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
      counts.push({ label: ["S", "M", "T", "W", "T", "F", "S"][d.getDay()], n: progress.progress.filter((x) => {
        const t = new Date((x.updated_at || 0) * 1000);
        const k = t.getFullYear() + "-" + String(t.getMonth() + 1).padStart(2, "0") + "-" + String(t.getDate()).padStart(2, "0");
        return k === key && (x.status === "completed" || x.status === "challenged");
      }).length });
    }
    const max = Math.max(1, ...counts.map((c) => c.n));
    chartCard.innerHTML = '<div class="widget-head"><span class="widget-ic">' + ic("chart", 18) + "</span><h2>This week</h2></div>" +
      '<div class="mini-chart">' + counts.map((c) => '<span class="chart-col"><i style="height:' + Math.max(6, Math.round((c.n / max) * 100)) + '%"></i><b>' + c.label + "</b></span>").join("") + "</div>" +
      '<p class="muted small">' + progress.progress.filter((x) => x.status === "completed" || x.status === "challenged").length + " lessons completed in total.</p>";
    grid.appendChild(chartCard);

    // language progress
    const langCard = document.createElement("section");
    langCard.className = "widget glass widget-langs";
    const byLang = {};
    progress.progress.forEach((x) => {
      if (!isDone(x)) return;
      byLang[x.language] = (byLang[x.language] || 0) + 1;
    });
    const top = Object.keys(byLang).sort((a, b) => byLang[b] - byLang[a]).slice(0, 3);
    langCard.innerHTML = '<div class="widget-head"><span class="widget-ic">' + ic("layers", 18) + "</span><h2>Languages</h2>" +
      '<button class="link-btn" id="lang-all">Browse</button></div>' +
      (top.length ? top.map((id) => {
        const lang = LANG[id];
        const total = lang.lessons.length;
        return '<div class="lang-progress"><span class="lp-ic" style="--lang:' + lang.color + '">' + ic(lang.icon, 15) + "</span>" +
          '<span class="lp-name">' + esc(lang.name) + "</span>" + U.bar(byLang[id], total, lang.color) +
          '<span class="lp-num">' + byLang[id] + "/" + total + "</span></div>";
      }).join("") : '<p class="muted small">Complete a lesson to start a language track.</p>');
    grid.appendChild(langCard);
    const langAll = $("#lang-all", langCard);
    if (langAll) langAll.addEventListener("click", () => app().go("learn"));

    // achievements widget
    const achCard = document.createElement("section");
    achCard.className = "widget glass widget-ach";
    achCard.innerHTML = '<div class="widget-head"><span class="widget-ic">' + ic("trophy", 18) + "</span><h2>Achievements</h2>" +
      '<button class="link-btn" id="ach-all">Trophy case</button></div>' +
      '<div class="ach-big"><strong>' + me.achievements + "</strong><span>/ " + D.achievementTotal + "</span></div>" +
      U.bar(me.achievements, D.achievementTotal, "var(--gold)") +
      '<p class="muted small">Hard badges only. No participation trophies.</p>';
    grid.appendChild(achCard);
    $("#ach-all", achCard).addEventListener("click", () => app().go("achievements"));

    // recommended
    const rec = document.createElement("section");
    rec.className = "panel glass";
    rec.innerHTML = '<div class="panel-head"><div><p class="eyebrow">Recommended</p><h2>Build next</h2></div>' +
      '<button class="link-btn" id="rec-all">Full path ' + ic("arrow-right", 13) + "</button></div>";
    const list = document.createElement("div");
    list.className = "lesson-list";
    ALL.filter((l) => !isDone(p[l.id])).sort((a, b) => {
      const d = Math.abs(rankIndex(a.rank) - rankIndex(me.rankId)) - Math.abs(rankIndex(b.rank) - rankIndex(me.rankId));
      if (d) return d;
      return (a.id.indexOf("studio-") === 0 ? 0 : 1) - (b.id.indexOf("studio-") === 0 ? 0 : 1);
    }).slice(0, 4).forEach((l) => list.appendChild(lessonRow(l, p[l.id])));
    rec.appendChild(list);
    view.appendChild(rec);
    $("#rec-all", rec).addEventListener("click", () => app().go("learn"));
    const cont = $("#home-continue", hero);
    if (cont && next) cont.addEventListener("click", () => app().openLesson(next.id));
    $("#home-missions", hero).addEventListener("click", () => app().go("missions"));
    U.hydrateIcons(view);
  }

  function missionMini(m) {
    const row = document.createElement("div");
    row.className = "mini-mission" + (m.claimed ? " claimed" : "");
    const p = Math.min(100, Math.round((m.progress / m.target) * 100));
    row.innerHTML = '<span class="mm-ic">' + ic(m.icon || "target", 15) + "</span>" +
      '<span class="mm-body"><b>' + esc(m.title) + "</b>" + U.bar(m.progress, m.target, m.claimed ? "var(--good)" : "var(--blue)") + "</span>" +
      '<span class="mm-num">' + (m.claimed ? ic("check", 14) : m.progress + "/" + m.target) + "</span>";
    if (m.complete && !m.claimed) {
      const b = document.createElement("button");
      b.className = "btn btn-sm btn-gold";
      b.textContent = "Claim";
      b.addEventListener("click", () => app().claimMission(m.id));
      row.appendChild(b);
    }
    return row;
  }

  // ================================================================ LEARN
  async function renderLearn(view) {
    const s = state();
    if (s.langId) return renderLanguage(view, s.langId);
    const progress = await api("/progress");
    s.progress = progress;
    const p = progressFor(progress.progress);
    const me = s.me;
    view.innerHTML = "";
    const tabs = document.createElement("div");
    tabs.className = "segmented";
    tabs.innerHTML = '<button class="active" data-tab="path">Path</button><button data-tab="library">Library</button>';
    const body = document.createElement("div");
    const head = U.pageHead("Curriculum", "Your path", "Lessons change with your rank. Build first, read second.", []);
    view.appendChild(head);
    view.appendChild(tabs);
    view.appendChild(body);

    const drawPath = () => {
      body.innerHTML = "";
      const rank = rankMeta(me.rankId);
      const banner = document.createElement("section");
      banner.className = "path-banner glass";
      banner.innerHTML = '<div><p class="eyebrow">' + ic("compass", 13) + " Current rank</p><h2>" + esc(rank.name) + "</h2>" +
        '<p class="muted">' + esc(rank.blurb || "") + "</p></div>" +
        '<div class="path-rank">' + U.rankChip(rank) + "<strong>" + U.fmt(me.rankPoints) + " pts</strong></div>";
      body.appendChild(banner);

      const tracks = [
        { id: "foundations", name: "Foundations", sub: "Structure, styling and the first real interactions." },
        { id: "builder", name: "Builder", sub: "Multi-part projects, state and async work." },
        { id: "professional", name: "Professional", sub: "Accessibility, architecture and production habits." },
      ];
      const userRank = rankIndex(me.rankId);
      tracks.forEach((track) => {
        const all = ALL.filter((l) => l.track === track.id && l.id.indexOf("studio-") === 0);
        if (!all.length) return;
        const lessons = all.filter((l) => rankIndex(l.rank) <= userRank + 1);
        const shown = lessons.length ? lessons : all;
        const stretch = all.length - shown.length;
        const section = document.createElement("section");
        section.className = "track-section";
        section.innerHTML = '<div class="track-head"><div><h2>' + esc(track.name) + '</h2><p class="muted small">' + esc(track.sub) + "</p></div>" +
          '<span class="chip chip-muted">' + shown.filter((l) => isDone(p[l.id])).length + "/" + shown.length + "</span></div>" +
          (stretch ? '<p class="muted small">' + stretch + " stretch " + (stretch === 1 ? "build unlocks" : "builds unlock") + " as you rank up.</p>" : "");
        const list = document.createElement("div");
        list.className = "lesson-list";
        shown.forEach((l) => list.appendChild(lessonRow(l, p[l.id])));
        section.appendChild(list);
        body.appendChild(section);
      });
    };

    const drawLibrary = () => {
      body.innerHTML = "";
      const grid = document.createElement("div");
      grid.className = "lang-grid";
      D.languages.forEach((lang) => {
        const done = progress.progress.filter((x) => x.language === lang.id && isDone(x)).length;
        const card = document.createElement("button");
        card.className = "lang-card glass";
        card.style.setProperty("--lang", lang.color);
        card.innerHTML = '<span class="lang-card-ic">' + ic(lang.icon, 26) + "</span>" +
          "<h3>" + esc(lang.name) + "</h3><p>" + esc(lang.tagline) + "</p>" +
          U.bar(done, lang.lessons.length, lang.color) +
          '<span class="lang-card-meta">' + done + "/" + lang.lessons.length + " lessons · " +
          lang.lessons.filter((l) => l.id.indexOf("studio-") === 0).length + " studio builds</span>";
        card.addEventListener("click", () => { state().langId = lang.id; app().go("learn", lang.id); });
        grid.appendChild(card);
      });
      body.appendChild(grid);
    };

    tabs.querySelectorAll("button").forEach((b) => {
      b.addEventListener("click", () => {
        tabs.querySelectorAll("button").forEach((x) => x.classList.toggle("active", x === b));
        if (b.dataset.tab === "path") drawPath(); else drawLibrary();
      });
    });
    drawPath();
    U.hydrateIcons(view);
  }

  async function renderLanguage(view, langId) {
    const lang = LANG[langId];
    if (!lang) { app().go("learn"); return; }
    const progress = await api("/progress");
    state().progress = progress;
    const p = progressFor(progress.progress);
    const me = state().me;
    view.innerHTML = "";
    const back = document.createElement("button");
    back.className = "btn btn-ghost btn-sm";
    back.innerHTML = ic("arrow-left", 14) + "All languages";
    back.addEventListener("click", () => { state().langId = null; app().go("learn"); });
    view.appendChild(back);

    const head = U.pageHead(lang.tagline, lang.name, lang.blurb, []);
    head.style.marginTop = "14px";
    view.appendChild(head);

    const done = lang.lessons.filter((l) => isDone(p[l.id])).length;
    const summary = document.createElement("section");
    summary.className = "lang-summary glass";
    summary.innerHTML = '<div class="lang-summary-ic" style="--lang:' + lang.color + '">' + ic(lang.icon, 30) + "</div>" +
      '<div class="lang-summary-body"><div class="bar-label"><span>' + done + " of " + lang.lessons.length + " complete</span><span>" + Math.round((done / lang.lessons.length) * 100) + "%</span></div>" +
      U.bar(done, lang.lessons.length, lang.color) + "</div>" +
      '<div class="chip chip-ic">' + ic("compass", 13) + "Your rank: " + esc(rankMeta(me.rankId).name) + "</div>";
    view.appendChild(summary);

    ["foundations", "builder", "professional"].forEach((track) => {
      const lessons = lang.lessons.filter((l) => l.track === track);
      if (!lessons.length) return;
      const section = document.createElement("section");
      section.className = "track-section";
      section.innerHTML = '<div class="track-head"><div><h2>' + esc(track[0].toUpperCase() + track.slice(1)) + '</h2><p class="muted small">' +
        (track === "foundations" ? "The basics, taught by building." : track === "builder" ? "Bigger builds and real state." : "Production habits and deeper systems.") + "</p></div></div>";
      const list = document.createElement("div");
      list.className = "lesson-list";
      lessons.forEach((l) => list.appendChild(lessonRow(l, p[l.id])));
      section.appendChild(list);
      view.appendChild(section);
    });
    U.hydrateIcons(view);
  }

  // ================================================================ LESSON
  function fileNameFor(lesson) {
    const ext = {
      python: "py", cpp: "cpp", javascript: "js", typescript: "ts", java: "java",
      csharp: "cs", go: "go", rust: "rs", sql: "sql", bash: "sh", htmlcss: "html",
    }[lesson.language] || "txt";
    return lesson.id.replace(/-/g, "_") + "." + ext;
  }

  async function renderLesson(view) {
    const s = state();
    const lesson = await api("/lessons/" + s.lessonId);
    const langMeta = LANG[lesson.language] || {};
    lesson.languageName = lesson.languageName || langMeta.name || lesson.language;
    lesson.languageIcon = lesson.languageIcon || langMeta.icon || "code";
    lesson.languageColor = lesson.languageColor || langMeta.color || "#2f7bff";
    s.lesson = lesson;
    s.isChallenge = false;
    s.hintCount = 0;
    s.lastCode = lesson.starter;
    s.seenMistakes = {};
    s.prevIssues = [];
    view.innerHTML = "";

    const back = document.createElement("button");
    back.className = "btn btn-ghost btn-sm";
    back.innerHTML = ic("arrow-left", 14) + "Back";
    back.addEventListener("click", () => app().go("learn", lesson.language));
    view.appendChild(back);

    const header = document.createElement("section");
    header.className = "studio-head glass";
    header.innerHTML =
      '<div class="studio-head-main"><p class="eyebrow">' + ic(lesson.languageIcon || "code", 13) + " " + esc(lesson.languageName || lesson.language) + " · " + esc(lesson.project || lesson.concept) + "</p>" +
      "<h1>" + esc(lesson.title) + "</h1>" +
      '<div class="studio-chips">' + U.levelChip(lesson.level) + U.rankChip(rankMeta(lesson.rank), true) +
      '<span class="chip chip-ic">' + ic("timer", 13) + lesson.minutes + " min</span>" +
      (lesson.preview !== "none" ? '<span class="chip chip-good">' + ic("play", 12) + "Live preview</span>" : "") + "</div></div>" +
      '<div class="studio-head-score" id="studio-score"><span>Hidden checks</span><b>' + (lesson.checks || []).length + "</b><small>requirements</small></div>";
    view.appendChild(header);

    const layout = document.createElement("div");
    layout.className = "studio-layout";
    view.appendChild(layout);

    // ---------------------------------------------------------- left
    const left = document.createElement("section");
    left.className = "studio-left";
    layout.appendChild(left);

    const teach = document.createElement("div");
    teach.className = "teach-stack";
    (lesson.teach || lesson.theory || []).slice(0, 3).forEach((text, i) => {
      const card = document.createElement("article");
      card.className = "teach-card glass";
      card.innerHTML = '<span class="teach-num">' + (i + 1) + "</span><p>" + esc(text) + "</p>";
      teach.appendChild(card);
    });
    left.appendChild(teach);

    if (lesson.example) {
      const demo = document.createElement("section");
      demo.className = "panel glass demo-panel";
      demo.innerHTML = '<div class="panel-head"><div><p class="eyebrow">Demonstration</p><h2>What it looks like</h2></div>' +
        '<button class="icon-btn" id="copy-demo" title="Copy">' + ic("copy", 15) + "</button></div>" +
        "<pre class=\"code-block\"><code>" + esc(lesson.example) + "</code></pre>";
      left.appendChild(demo);
      $("#copy-demo", demo).addEventListener("click", () => U.copyText(lesson.example));
    }

    const brief = document.createElement("section");
    brief.className = "build-brief glass";
    brief.innerHTML = '<p class="eyebrow">' + ic("wrench", 13) + " Build this</p><h2>" + esc(lesson.build || lesson.task) + "</h2>" +
      '<p class="muted small">' + ic("shield", 13) + " The requirements are hidden. Run the code and Mochi will tell you what is still missing — not the answer." + "</p>";
    left.appendChild(brief);

    const hintBox = document.createElement("div");
    hintBox.className = "hint-box hidden";
    left.appendChild(hintBox);

    const challengeBox = document.createElement("section");
    challengeBox.className = "panel glass challenge-box";
    challengeBox.innerHTML = '<div class="panel-head"><div><p class="eyebrow">' + ic("puzzle", 13) + " Challenge</p><h2>Prove it without the notes</h2></div></div>" +
      "<p>" + esc(lesson.challenge || "Rebuild the project from a blank file.") + "</p>" +
      '<button class="btn btn-gold btn-sm" id="challenge-start">' + ic("puzzle", 14) + "Start challenge</button>";
    left.appendChild(challengeBox);

    // ---------------------------------------------------------- right
    const right = document.createElement("section");
    right.className = "studio-right";
    layout.appendChild(right);

    const modeBar = document.createElement("div");
    modeBar.className = "studio-modebar";
    modeBar.innerHTML = '<span class="mode-pill active" id="mode-lesson">Lesson build</span>' +
      '<span class="mode-pill" id="mode-challenge">Challenge</span>' +
      '<span class="spacer"></span><span class="autosave">' + ic("check", 12) + " Saves locally</span>";
    right.appendChild(modeBar);

    const work = document.createElement("div");
    work.className = "studio-work";
    right.appendChild(work);

    const editorHost = document.createElement("div");
    editorHost.className = "editor-host";
    work.appendChild(editorHost);

    const previewHost = document.createElement("div");
    previewHost.className = "preview-panel glass";
    work.appendChild(previewHost);

    const actions = document.createElement("div");
    actions.className = "studio-actions";
    actions.innerHTML =
      '<button class="btn btn-primary" id="run-check">' + ic("play", 16) + "Run & check</button>" +
      '<button class="btn" id="ask-mochi">' + ic("robot", 16) + "Ask Mochi</button>" +
      '<button class="btn btn-ghost" id="hint-btn">' + ic("bulb", 16) + "Hint</button>" +
      '<button class="btn btn-ghost" id="watch-btn">' + ic("eye", 16) + "Watch Mochi</button>" +
      '<button class="btn btn-ghost btn-icon" id="reset-btn" title="Reset starter">' + ic("redo", 16) + "</button>";
    right.appendChild(actions);

    const results = document.createElement("div");
    results.className = "studio-results";
    right.appendChild(results);

    // ---------------------------------------------------------- editor
    s.editor = new window.CodeEditor(editorHost, {
      language: lesson.language,
      starter: lesson.starter,
      fileName: fileNameFor(lesson),
      onChange: (value) => {
        s.lastCode = value;
        liveAnalyze(value);
        if (s.preview) s.preview.update(value);
      },
      onMistake: (issue) => {
        const dock = state().dockBot;
        if (dock) { dock.setState("sad"); dock.talk(1500); }
        const key = issue.code + ":" + issue.line;
        s.seenMistakes = s.seenMistakes || {};
        if (!s.seenMistakes[key]) {
          s.seenMistakes[key] = true;
          const say = issue.expected ? issue.message + " You should " + issue.expected + "." : issue.message;
          app().botSay(say);
        }
      },
    });
    s.lastCode = s.editor.getValue();

    // ---------------------------------------------------------- preview
    if (lesson.preview && lesson.preview !== "none") {
      s.preview = window.ChimPreview.mount(previewHost, {
        language: lesson.preview === "console" ? "console" : lesson.language,
        previewHtml: lesson.previewHtml,
        onRun: (rendered) => {
          if (rendered < 2) return;
          const now = Date.now();
          if (!s.lastPreviewEvent || now - s.lastPreviewEvent > 12000) {
            s.lastPreviewEvent = now;
            api("/events", { method: "POST", body: { kind: "preview_run", amount: 1 } }).catch(() => {});
          }
        },
      });
      s.preview.render(lesson.starter);
    } else {
      previewHost.innerHTML = '<div class="no-preview">' + ic("terminal", 28) + "<h3>Run & check</h3><p>This drill is graded by the checks, not a visual preview.</p></div>";
    }

    // ---------------------------------------------------------- actions
    const hint = () => {
      const hints = lesson.hints && lesson.hints.length ? lesson.hints : (lesson.teach || lesson.theory || []);
      if (!hints.length) return;
      const index = Math.min(s.hintCount || 0, hints.length - 1);
      s.hintCount = (s.hintCount || 0) + 1;
      hintBox.classList.remove("hidden");
      hintBox.innerHTML = '<p class="eyebrow">' + ic("bulb", 13) + " Hint " + s.hintCount + " of " + hints.length + "</p><p>" + esc(hints[index]) + "</p>";
      if (state().dockBot) state().dockBot.setState("thinking");
      U.toast("bulb", "Hint " + s.hintCount, "Using hints lowers the rank points for this pass.", "warn");
    };

    const submit = async () => {
      const code = s.editor.getValue();
      const btn = $("#run-check", actions);
      btn.disabled = true;
      btn.innerHTML = '<span class="spinner tiny"></span> Checking…';
      try {
        const r = await api(s.isChallenge ? "/challenge" : "/submit", {
          method: "POST", body: { lesson_id: lesson.id, code, hints_used: s.hintCount || 0 },
        });
        s.editor.setIssues(r.issues || []);
        s.editor.showGhost(r.passed ? null : r.ghost);
        renderResults(results, r);
        const dock = state().dockBot;
        if (dock) {
          if (r.passed) { dock.celebrate(2400); } else { dock.setState("sad"); dock.talk(1800); }
        }
        if (r.passed) {
          app().afterSubmit(r);
          state().progress = await api("/progress");
          showCompletion(lesson, r, s.isChallenge);
        } else {
          U.toast("alert", r.rewards && r.rewards.needsChange ? "Change the starter first" : "Keep going", "Mochi marked what is still missing.", "bad");
        }
        U.celebrate(r.newAchievements);
        await app().refreshMe();
      } catch (e) {
        U.toast("alert", "Could not check", e.message, "bad");
      } finally {
        btn.disabled = false;
        btn.innerHTML = ic("play", 16) + "Run & check";
      }
    };

    $("#run-check", actions).addEventListener("click", submit);
    $("#hint-btn", actions).addEventListener("click", hint);
    $("#ask-mochi", actions).addEventListener("click", async () => {
      app().openBot();
      if (!s.lesson) return;
      try {
        const reply = await api("/bot/help", { method: "POST", body: { lesson_id: lesson.id, code: s.editor.getValue(), question: "" } });
        app().botSay(reply.spoken, reply);
        U.celebrate(reply.newAchievements);
      } catch (e) { U.toast("alert", "Mochi is busy", e.message, "bad"); }
    });
    $("#watch-btn", actions).addEventListener("click", async () => {
      try {
        const wt = await api("/bot/walkthrough/" + lesson.id);
        openWalkthrough(lesson, wt);
      } catch (e) { U.toast("alert", "Walkthrough unavailable", e.message, "bad"); }
    });
    $("#reset-btn", actions).addEventListener("click", () => {
      U.confirmAction("Reset the file?", "This clears your current code and restores the starter.", "Reset", () => {
        s.editor.setValue(lesson.starter);
        s.lastCode = lesson.starter;
        if (s.preview) s.preview.render(lesson.starter);
        results.innerHTML = "";
        U.toast("redo", "File reset", "Starter restored.", "good");
      });
    });
    $("#challenge-start", challengeBox).addEventListener("click", () => {
      s.isChallenge = true;
      s.editor.setValue(lesson.challengeStarter || lesson.starter);
      s.lastCode = s.editor.getValue();
      modeBar.querySelector("#mode-lesson").classList.remove("active");
      modeBar.querySelector("#mode-challenge").classList.add("active");
      challengeBox.classList.add("active");
      U.toast("puzzle", "Challenge mode", "The notes are off. Rebuild it from a blank file.", "warn");
      s.editor.focus();
    });
    modeBar.querySelector("#mode-lesson").addEventListener("click", () => {
      s.isChallenge = false;
      modeBar.querySelector("#mode-lesson").classList.add("active");
      modeBar.querySelector("#mode-challenge").classList.remove("active");
      challengeBox.classList.remove("active");
    });

    liveAnalyze(s.lastCode);
    s.editor.focus();
    U.hydrateIcons(view);
  }

  let analyzeTimer = null;
  function liveAnalyze(code) {
    const s = state();
    if (!s.lesson || !s.editor) return;
    clearTimeout(analyzeTimer);
    analyzeTimer = setTimeout(async () => {
      try {
        const r = await api("/analyze", { method: "POST", body: { lesson_id: s.lesson.id, code } });
        const issues = r.issues || [];
        const fixed = (s.prevIssues || []).filter((old) => !issues.some((now) =>
          now.code === old.code && now.line === old.line));
        if (fixed.length) {
          api("/events", { method: "POST", body: { kind: "mistake_fixed", amount: fixed.length } }).catch(() => {});
        }
        s.prevIssues = issues;
        if (s.editor) {
          s.editor.setIssues(issues);
          s.editor.showGhost(r.ghost || null);
        }
      } catch (e) { /* live analysis is best-effort */ }
    }, 360);
  }

  function renderResults(container, r) {
    container.innerHTML = "";
    const score = document.createElement("div");
    score.className = "result-card glass " + (r.passed ? "pass" : "fail");
    score.innerHTML = '<div class="result-ring" style="--score:' + (r.score || 0) + '"><b>' + (r.score || 0) + "</b><span>score</span></div>" +
      '<div class="result-body"><h3>' + (r.passed ? "All checks passed" : "Not there yet") + "</h3>" +
      '<p class="muted small">' + (r.passed ? "The build satisfies every hidden requirement." : "Fix the items below, then run again.") + "</p></div>";
    container.appendChild(score);
    const checks = document.createElement("div");
    checks.className = "check-list";
    (r.checks || []).forEach((c) => {
      const row = document.createElement("div");
      row.className = "check-row " + (c.ok ? "ok" : "no");
      row.innerHTML = '<span class="check-ic">' + ic(c.ok ? "check" : "x", 14) + "</span><span>" + esc(c.message) + "</span>";
      checks.appendChild(row);
    });
    container.appendChild(checks);
    if (r.issues && r.issues.length) {
      const issues = document.createElement("div");
      issues.className = "issue-list";
      r.issues.slice(0, 6).forEach((i) => {
        const row = document.createElement("div");
        row.className = "issue-row";
        row.innerHTML = '<span class="issue-line">L' + i.line + "</span><span>" + esc(i.message) + "</span>";
        issues.appendChild(row);
      });
      container.appendChild(issues);
    }
    U.hydrateIcons(container);
  }

  function showCompletion(lesson, r, isChallenge) {
    const s = state();
    const rewards = r.rewards || {};
    const overlay = document.createElement("div");
    overlay.className = "done-overlay";
    const card = document.createElement("section");
    card.className = "done-card glass";
    card.innerHTML =
      '<div class="done-mochi" id="done-mochi"></div>' +
      '<p class="eyebrow">' + ic("check-circle", 14) + (isChallenge ? " Challenge cleared" : " Build complete") + "</p>" +
      "<h2>" + esc(lesson.title) + "</h2>" +
      '<p class="muted">' + (rewards.repeated ? "Practice run — no extra rewards." : "That is a real result. The checks passed and the code is clean.") + "</p>" +
      '<div class="reward-row">' +
      '<span class="reward"><b>+' + (rewards.books || 0) + "</b><small>Books</small></span>" +
      '<span class="reward"><b>+' + (rewards.xp || 0) + "</b><small>XP</small></span>" +
      '<span class="reward"><b>' + (r.score || 0) + "</b><small>Score</small></span>" +
      "</div>" +
      (r.rankChange && r.rankChange.promoted ? '<div class="rank-up">' + ic("crown", 16) + " Promoted to <b>" + esc(r.rankChange.payload.rank.name) + "</b></div>" : "") +
      (r.newAchievements && r.newAchievements.length ? '<div class="done-ach">' + r.newAchievements.slice(0, 3).map((a) => '<span class="chip chip-ic">' + ic(a.icon || "trophy", 12) + esc(a.name) + "</span>").join("") + "</div>" : "") +
      '<div class="done-actions"><button class="btn btn-primary" id="done-next">Next build ' + ic("arrow-right", 15) + "</button>" +
      '<button class="btn btn-ghost" id="done-stay">Review code</button></div>';
    overlay.appendChild(card);
    document.body.appendChild(overlay);
    mountMochi($("#done-mochi", card), 150, "celebrate");
    const next = nextLesson(state().progress ? state().progress.progress : [], state().me.rankId);
    const close = () => overlay.remove();
    $("#done-next", card).addEventListener("click", () => {
      close();
      if (next) app().openLesson(next.id); else app().go("learn");
    });
    $("#done-stay", card).addEventListener("click", close);
    overlay.addEventListener("click", (e) => { if (e.target === overlay) close(); });
    U.hydrateIcons(card);
    app().speak("That is correct. Nicely built.");
  }

  function openWalkthrough(lesson, wt) {
    U.modal("Watch Mochi build it", (body) => {
      const intro = document.createElement("p");
      intro.className = "muted";
      intro.textContent = "Read the plan, then close this and build it yourself. The walkthrough is here when you are stuck.";
      body.appendChild(intro);
      const steps = document.createElement("div");
      steps.className = "walkthrough";
      (wt.narration || []).forEach((line, i) => {
        const row = document.createElement("div");
        row.className = "wt-row";
        row.innerHTML = '<span class="wt-num">' + (i + 1) + "</span><span>" + esc(line) + "</span>";
        steps.appendChild(row);
      });
      body.appendChild(steps);
      if (wt.reference) {
        const pre = document.createElement("pre");
        pre.className = "code-block";
        pre.textContent = wt.reference;
        body.appendChild(pre);
      }
    }, { size: "lg" });
  }

  // ================================================================ MISSIONS
  async function renderMissions(view) {
    const s = state();
    const data = await api("/missions");
    const me = s.me;
    view.innerHTML = "";
    view.appendChild(U.pageHead("Missions", "Hard goals, real rewards", "These are checked against actual work: passes, hints, previews, fixes and streaks. Nothing completes by opening the app.", []));

    const rank = me.rank || data.rank;
    const banner = document.createElement("section");
    banner.className = "path-banner glass";
    banner.innerHTML = '<div><p class="eyebrow">' + ic("compass", 13) + " Rank progress</p><h2>" + esc(rank.rank.name) + "</h2>" +
      '<p class="muted">' + esc(rank.rank.blurb || "") + "</p></div>" +
      '<div class="path-rank">' + U.rankChip(rank.rank) + "<strong>" + U.fmt(rank.points) + " pts</strong></div>";
    view.appendChild(banner);

    const tabs = document.createElement("div");
    tabs.className = "segmented";
    tabs.innerHTML = '<button class="active" data-cadence="daily">Daily</button><button data-cadence="weekly">Weekly</button><button data-cadence="season">Season</button>';
    view.appendChild(tabs);
    const list = document.createElement("div");
    list.className = "mission-grid";
    view.appendChild(list);

    const draw = (cadence) => {
      list.innerHTML = "";
      const items = (data.missions || []).filter((m) => m.cadence === cadence);
      items.forEach((m) => list.appendChild(missionCard(m)));
      if (!items.length) list.appendChild(U.empty("target", "No missions this period", "Check back after the next reset."));
    };
    tabs.querySelectorAll("button").forEach((b) => {
      b.addEventListener("click", () => {
        tabs.querySelectorAll("button").forEach((x) => x.classList.toggle("active", x === b));
        draw(b.dataset.cadence);
      });
    });
    draw("daily");
    U.hydrateIcons(view);
  }

  function missionCard(m) {
    const card = document.createElement("article");
    card.className = "mission-card glass" + (m.claimed ? " claimed" : "") + (m.complete && !m.claimed ? " ready" : "");
    card.innerHTML = '<div class="mission-top"><span class="mission-ic">' + ic(m.icon || "target", 20) + "</span>" +
      '<span class="mission-cadence">' + esc(m.cadence) + "</span>" + U.rankChip(rankMeta(m.difficulty), true) + "</div>" +
      "<h3>" + esc(m.title) + "</h3><p>" + esc(m.description) + "</p>" +
      '<div class="bar-label"><span>' + Math.min(m.progress, m.target) + " / " + m.target + "</span><span>" + Math.round((m.progress / m.target) * 100) + "%</span></div>" +
      U.bar(m.progress, m.target, m.claimed ? "var(--good)" : "var(--blue)") +
      '<div class="mission-foot"><span class="reward-line">' + ic("book", 13) + " " + m.books + " · " + ic("bolt", 13) + " " + m.xp + "</span>" +
      (m.claimed ? '<span class="chip chip-good">' + ic("check", 12) + "Claimed</span>" :
        m.complete ? '<button class="btn btn-sm btn-gold">Claim</button>' :
          '<span class="chip chip-muted">' + ic("lock", 12) + "Locked</span>") + "</div>";
    if (m.complete && !m.claimed) {
      card.querySelector("button").addEventListener("click", () => app().claimMission(m.id));
    }
    return card;
  }

  // ================================================================ ACHIEVEMENTS
  function achProgress(ach, stats, progressList) {
    const byLesson = progressFor(progressList);
    if (ach.scope && byLesson[ach.scope]) {
      const p = byLesson[ach.scope];
      if (ach.metric === "aced_lesson") return p.best_score || 0;
      if (ach.metric === "challenged_lesson") return p.status === "challenged" ? 1 : 0;
      if (ach.metric === "no_hint_lesson" || ach.metric === "perfect_nohint_lesson") return p.no_hints ? 1 : 0;
      if (ach.metric === "mastered_lesson") return p.best_score >= 100 && p.status === "challenged" ? 1 : 0;
      if (ach.metric === "completed_lesson") return isDone(p) ? 1 : 0;
    }
    if (ach.metric === "lessons_in") return progressList.filter((p) => p.language === ach.scope && isDone(p)).length;
    if (ach.metric === "aces_in") return progressList.filter((p) => p.language === ach.scope && isDone(p) && p.best_score >= 100).length;
    if (ach.metric === "challenges_in") return progressList.filter((p) => p.language === ach.scope && p.status === "challenged").length;
    if (ach.metric === "nohint_in") return progressList.filter((p) => p.language === ach.scope && isDone(p) && p.no_hints).length;
    if (ach.metric === "lessons_in_level" || ach.metric === "aces_in_level" || ach.metric === "challenges_in_level") {
      const [lang, level] = String(ach.scope || "").split(":");
      return progressList.filter((p) => {
        const lesson = LESSON[p.lesson_id];
        if (!lesson || lesson.language !== lang || lesson.level !== level || !isDone(p)) return false;
        if (ach.metric === "aces_in_level") return p.best_score >= 100;
        if (ach.metric === "challenges_in_level") return p.status === "challenged";
        return true;
      }).length;
    }
    const key = ach.metric;
    if (stats && stats[key] != null) return stats[key];
    if (key === "langs_with_ten") return stats ? stats.langs_with_ten : 0;
    return 0;
  }

  async function renderAchievements(view) {
    const s = state();
    const [data, progress] = await Promise.all([api("/achievements"), api("/progress")]);
    s.achCategory = s.achCategory || "all";
    s.achFilter = s.achFilter || "all";
    s.achSearch = s.achSearch || "";
    s.achLimit = s.achLimit || 60;
    view.innerHTML = "";

    const head = U.pageHead("Trophy case", "Achievements", "No participation trophies. Every badge is tied to a specific, verifiable result.", []);
    view.appendChild(head);

    const summary = document.createElement("section");
    summary.className = "ach-summary glass";
    summary.innerHTML = '<div class="ach-summary-num"><strong>' + data.earned + "</strong><span>of " + data.total + " earned</span></div>" +
      U.bar(data.earned, data.total, "var(--gold)") +
      '<div class="ach-summary-chips"><span class="chip chip-ic">' + ic("trophy", 13) + "Hard badges</span>" +
      '<span class="chip chip-ic">' + ic("shield", 13) + "No hints required for the top tiers</span></div>";
    view.appendChild(summary);

    const controls = document.createElement("div");
    controls.className = "ach-controls";
    controls.innerHTML = '<div class="search-box">' + ic("search", 15) + '<input id="ach-search" placeholder="Search achievements" value="' + esc(s.achSearch) + '" /></div>' +
      '<div class="segmented small" id="ach-filter"><button data-filter="all" class="' + (s.achFilter === "all" ? "active" : "") + '">All</button><button data-filter="earned" class="' + (s.achFilter === "earned" ? "active" : "") + '">Earned</button><button data-filter="locked" class="' + (s.achFilter === "locked" ? "active" : "") + '">Locked</button></div>';
    view.appendChild(controls);

    const cats = document.createElement("div");
    cats.className = "chip-row";
    const allChip = document.createElement("button");
    allChip.className = "chip chip-btn" + (s.achCategory === "all" ? " active" : "");
    allChip.textContent = "All";
    allChip.addEventListener("click", () => { s.achCategory = "all"; s.achLimit = 60; app().renderCurrent(); });
    cats.appendChild(allChip);
    data.categories.filter((c) => c.count).forEach((c) => {
      const b = document.createElement("button");
      b.className = "chip chip-btn" + (s.achCategory === c.id ? " active" : "");
      b.innerHTML = ic(c.icon, 13) + esc(c.name) + ' <span class="chip-count">' + c.count + "</span>";
      b.addEventListener("click", () => { s.achCategory = c.id; s.achLimit = 60; app().renderCurrent(); });
      cats.appendChild(b);
    });
    view.appendChild(cats);

    const grid = document.createElement("div");
    grid.className = "ach-grid";
    view.appendChild(grid);

    const draw = () => {
      grid.innerHTML = "";
      const q = s.achSearch.toLowerCase();
      const filtered = data.achievements.filter((a) => {
        if (s.achCategory !== "all" && a.category !== s.achCategory) return false;
        if (s.achFilter === "earned" && !a.earned) return false;
        if (s.achFilter === "locked" && a.earned) return false;
        if (q && (a.name + " " + a.description).toLowerCase().indexOf(q) < 0) return false;
        return true;
      });
      filtered.slice(0, s.achLimit).forEach((a) => grid.appendChild(achCard(a, progress.progress, progress.stats)));
      if (!filtered.length) grid.appendChild(U.empty("trophy", "No achievements match", "Try another category or search."));
      if (filtered.length > s.achLimit) {
        const more = document.createElement("button");
        more.className = "btn btn-ghost btn-block";
        more.textContent = "Show more (" + (filtered.length - s.achLimit) + " left)";
        more.addEventListener("click", () => { s.achLimit += 60; draw(); });
        grid.appendChild(more);
      }
    };
    $("#ach-search", controls).addEventListener("input", (e) => { s.achSearch = e.target.value; s.achLimit = 60; draw(); });
    controls.querySelectorAll("#ach-filter button").forEach((b) => {
      b.addEventListener("click", () => {
        s.achFilter = b.dataset.filter;
        controls.querySelectorAll("#ach-filter button").forEach((x) => x.classList.toggle("active", x === b));
        s.achLimit = 60;
        draw();
      });
    });
    draw();
    U.hydrateIcons(view);
  }

  function achCard(a, progressList, stats) {
    const card = document.createElement("article");
    card.className = "ach-card glass " + U.rarity(a.rarity) + (a.earned ? " earned" : " locked");
    const value = a.earned ? a.target : Math.min(a.target, achProgress(a, stats, progressList));
    card.innerHTML = '<div class="ach-ic">' + ic(a.icon || "trophy", 22) + "</div>" +
      '<div class="ach-body"><div class="ach-top"><h3>' + esc(a.name) + "</h3>" + (a.earned ? '<span class="ach-earned">' + ic("check", 12) + "</span>" : '<span class="ach-lock">' + ic("lock", 12) + "</span>") + "</div>" +
      "<p>" + esc(a.description) + "</p>" +
      '<div class="ach-meta"><span class="rarity">' + esc(a.rarity) + "</span><span>" + esc(a.categoryName) + "</span><span>" + value + " / " + a.target + "</span></div>" +
      U.bar(value, a.target, a.earned ? "var(--gold)" : "var(--blue)") + "</div>";
    return card;
  }

  // ================================================================ SHOP
  async function renderShop(view) {
    const s = state();
    const shop = await api("/shop");
    s.shopSlot = s.shopSlot || "avatar";
    view.innerHTML = "";
    const head = U.pageHead("Shop", "Build your look", "Cosmetics are earned with Books from real lessons and missions. No purchases, no paywalls.", []);
    const balance = document.createElement("div");
    balance.className = "balance-pill";
    balance.innerHTML = ic("book", 16) + "<b>" + U.fmt(shop.books) + "</b><span>Books</span>";
    head.querySelector(".page-actions").appendChild(balance);
    view.appendChild(head);

    const superCard = document.createElement("section");
    superCard.className = "super-card glass";
    const active = s.me.superActive;
    superCard.innerHTML = '<div class="super-copy"><p class="eyebrow">' + ic("star", 13) + " Super Day</p><h2>" + (active ? "Super Day is running" : "A full day of deeper lessons") + "</h2>" +
      '<p class="muted">Super Days add variations, a harder challenge and extra practice for every lesson. Costs ' + shop.superDayCost + " Books.</p></div>" +
      '<button class="btn btn-gold" id="super-buy"' + (active ? " disabled" : "") + ">" + ic("star", 15) + (active ? "Active" : "Activate") + "</button>";
    view.appendChild(superCard);
    if (!active) {
      $("#super-buy", superCard).addEventListener("click", async () => {
        try {
          const r = await api("/superday/buy", { method: "POST" });
          U.toast("star", "Super Day active", "Every lesson now has extra variations.", "good");
          U.celebrate(r.newAchievements);
          await app().refreshMe();
          app().renderCurrent();
        } catch (e) { U.toast("alert", "Could not activate", e.message, "bad"); }
      });
    }

    const tabs = document.createElement("div");
    tabs.className = "segmented";
    Object.keys(shop.slots).forEach((slot) => {
      const b = document.createElement("button");
      b.dataset.slot = slot;
      b.className = s.shopSlot === slot ? "active" : "";
      b.textContent = shop.slots[slot];
      b.addEventListener("click", () => { s.shopSlot = slot; app().renderCurrent(); });
      tabs.appendChild(b);
    });
    view.appendChild(tabs);

    const grid = document.createElement("div");
    grid.className = "shop-grid";
    (shop.items || []).filter((i) => i.slot === s.shopSlot).forEach((item) => {
      const card = document.createElement("article");
      card.className = "shop-card glass " + U.rarity(item.rarity) + (item.equipped ? " equipped" : "");
      card.innerHTML = '<div class="shop-preview" style="background:' + esc(item.css || "linear-gradient(135deg,#0d1a30,#2f7bff)") + '">' + ic(item.icon || "gem", 28) + "</div>" +
        '<div class="shop-body"><div class="ach-top"><h3>' + esc(item.name) + "</h3><span class=\"rarity\">" + esc(item.rarity) + "</span></div>" +
        "<p>" + esc(item.description) + "</p>" +
        '<div class="shop-foot">' + (item.price === 0 ? '<span class="chip chip-good">Free</span>' : '<span class="price">' + ic("book", 13) + item.price + "</span>") +
        (item.equipped ? '<span class="chip chip-good">Equipped</span>' :
          item.owned ? '<button class="btn btn-sm btn-primary">Equip</button>' :
            '<button class="btn btn-sm">Buy</button>') + "</div></div>";
      const btn = card.querySelector("button");
      if (btn) {
        btn.addEventListener("click", async () => {
          try {
            if (item.owned) await api("/shop/equip/" + item.id, { method: "POST" });
            else await api("/shop/buy/" + item.id, { method: "POST" });
            await app().refreshMe();
            app().renderCurrent();
            U.toast("bag", item.owned ? "Equipped" : "Purchased", item.name, "good");
          } catch (e) { U.toast("alert", "Shop error", e.message, "bad"); }
        });
      }
      grid.appendChild(card);
    });
    view.appendChild(grid);
    U.hydrateIcons(view);
  }

  // ================================================================ COMMUNITY
  async function renderCommunity(view) {
    const [board, feed, people] = await Promise.all([api("/leaderboard"), api("/feed"), api("/users")]);
    view.innerHTML = "";
    view.appendChild(U.pageHead("Community", "People building in public", "Leaderboards and activity from this device and the demo community. Demo profiles are labelled.", []));

    const layout = document.createElement("div");
    layout.className = "community-layout";
    view.appendChild(layout);

    const leaderboard = document.createElement("section");
    leaderboard.className = "panel glass";
    leaderboard.innerHTML = '<div class="panel-head"><div><p class="eyebrow">' + ic("trophy", 13) + " Leaderboard</p><h2>Top builders</h2></div></div>";
    const rows = document.createElement("div");
    rows.className = "leader-rows";
    (board.leaders || []).slice(0, 12).forEach((u) => {
      const row = document.createElement("div");
      row.className = "leader-row" + (u.id === "me" ? " me" : "");
      row.innerHTML = '<span class="leader-rank">' + (u.position || u.rank) + "</span>" + U.avatar(u, 34) +
        '<span class="leader-name"><b>' + esc(u.username) + "</b><small>" + esc((u.rank && u.rank.rank && u.rank.rank.name) || rankMeta(u.rankId).name) + (u.seed ? " · demo" : "") + "</small></span>" +
        '<span class="leader-xp">' + U.fmt(u.xp) + " XP</span>";
      rows.appendChild(row);
    });
    leaderboard.appendChild(rows);
    layout.appendChild(leaderboard);

    const feedCard = document.createElement("section");
    feedCard.className = "panel glass";
    feedCard.innerHTML = '<div class="panel-head"><div><p class="eyebrow">' + ic("heartbeat", 13) + " Activity</p><h2>Recent work</h2></div></div>";
    const feedRows = document.createElement("div");
    feedRows.className = "feed-rows";
    (feed.feed || []).slice(0, 10).forEach((f) => {
      const row = document.createElement("div");
      row.className = "feed-row";
      row.innerHTML = U.avatar({ pfp: f.pfp, pfpColor: "#2f7bff" }, 30) +
        '<span class="feed-body"><b>' + esc(f.username) + "</b> " + esc(f.detail) + '<small>' + U.timeAgo(f.created_at) + "</small></span>";
      feedRows.appendChild(row);
    });
    feedCard.appendChild(feedRows);
    layout.appendChild(feedCard);

    const peopleCard = document.createElement("section");
    peopleCard.className = "panel glass";
    peopleCard.innerHTML = '<div class="panel-head"><div><p class="eyebrow">' + ic("users", 13) + " People</p><h2>Find a study partner</h2></div><span class=\"chip chip-muted\">Demo profiles</span></div>";
    const peopleGrid = document.createElement("div");
    peopleGrid.className = "people-grid";
    (people.users || []).forEach((u) => {
      const card = document.createElement("article");
      card.className = "person-card";
      card.innerHTML = U.avatar(u, 44) + '<div class="person-body"><b>' + esc(u.username) + "</b><small>" + esc(u.bio) + "</small></div>" +
        '<div class="person-actions"><button class="btn btn-sm btn-ghost" data-act="follow">' + (u.isFollowing ? "Following" : "Follow") + "</button>" +
        '<button class="btn btn-sm btn-ghost" data-act="friend">' + (u.isFriend ? "Friend" : "Add friend") + "</button></div>";
      card.querySelector('[data-act="follow"]').addEventListener("click", async () => {
        await api("/follow/" + encodeURIComponent(u.username), { method: "POST" });
        app().renderCurrent();
      });
      card.querySelector('[data-act="friend"]').addEventListener("click", async () => {
        await api("/friends/" + encodeURIComponent(u.username), { method: "POST" });
        app().renderCurrent();
      });
      peopleGrid.appendChild(card);
    });
    peopleCard.appendChild(peopleGrid);
    view.appendChild(peopleCard);
    U.hydrateIcons(view);
  }

  // ================================================================ PROFILE
  async function renderProfile(view) {
    const s = state();
    if (s.viewUser && s.viewUser !== s.me.username) return renderPublicProfile(view, s.viewUser);
    const [progress, ach] = await Promise.all([api("/progress"), api("/achievements")]);
    const me = s.me;
    const rank = me.rank || progress.rank;
    view.innerHTML = "";

    const hero = document.createElement("section");
    hero.className = "profile-hero glass banner-" + (me.banner || "grid");
    hero.innerHTML = '<div class="profile-banner-fx"></div>' +
      '<div class="profile-id">' + U.avatar(me, 92) +
      '<div class="profile-id-body"><div class="profile-name"><h1>' + esc(me.username) + "</h1>" + U.rankChip(rank.rank) + "</div>" +
      (me.title ? '<p class="profile-title">' + esc(me.title) + "</p>" : "") +
      '<p class="profile-bio">' + esc(me.bio || "No bio yet. Tell people what you are building.") + "</p>" +
      '<div class="profile-chips"><span class="chip chip-ic">' + ic("calendar", 13) + "Joined " + new Date((me.joined || 0) * 1000).toLocaleDateString() + "</span>" +
      '<span class="chip chip-ic">' + (me.public ? ic("globe", 13) + "Public" : ic("lock", 13) + "Private") + "</span>" +
      '<span class="chip chip-ic">' + ic(me.hasPassword ? "shield" : "alert", 13) + (me.hasPassword ? "Password protected" : "Set a password") + "</span></div></div></div>" +
      '<div class="profile-actions"><button class="btn btn-primary" id="edit-profile">' + ic("edit", 15) + "Edit profile</button>" +
      '<button class="btn btn-ghost" id="account-btn">' + ic("settings", 15) + "Account</button>" +
      '<button class="btn btn-ghost" id="cloud-btn">' + ic("cloud", 15) + "Cloud</button></div>";
    view.appendChild(hero);

    const stats = document.createElement("div");
    stats.className = "profile-stats";
    [
      ["bolt", me.xp, "XP"],
      ["book", me.books, "Books"],
      ["flame", me.streak, "Day streak"],
      ["trophy", me.achievements, "Achievements"],
      ["compass", rank.points, "Rank points"],
      ["check-circle", progress.progress.filter(isDone).length, "Lessons"],
    ].forEach(([iconName, value, label]) => {
      const tile = document.createElement("div");
      tile.className = "stat-tile glass";
      tile.innerHTML = '<span class="stat-ic">' + ic(iconName, 18) + "</span><b>" + U.fmt(value) + "</b><small>" + label + "</small>";
      stats.appendChild(tile);
    });
    view.appendChild(stats);

    const grid = document.createElement("div");
    grid.className = "profile-grid";
    view.appendChild(grid);

    const rankCard = document.createElement("section");
    rankCard.className = "panel glass";
    rankCard.innerHTML = '<div class="panel-head"><div><p class="eyebrow">' + ic("compass", 13) + " Rank</p><h2>" + esc(rank.rank.name) + "</h2></div>" + U.rankChip(rank.rank) + "</div>" +
      '<p class="muted">' + esc(rank.rank.blurb || "") + "</p>" +
      (rank.next ? '<div class="bar-label"><span>Next: ' + esc(rank.next.name) + "</span><span>" + rank.progress + "%</span></div>" + U.bar(rank.points, rank.next.minPoints, rank.rank.color) : '<div class="chip chip-good">Top rank</div>') +
      '<div class="rank-history">' + (rank.history || []).slice(0, 5).map((h) => '<div class="rank-event"><span>' + esc(h.title || h.lesson) + "</span><b>+" + h.points + "</b></div>").join("") + "</div>";
    grid.appendChild(rankCard);

    const achCard = document.createElement("section");
    achCard.className = "panel glass";
    const earned = ach.achievements.filter((a) => a.earned).slice(0, 8);
    achCard.innerHTML = '<div class="panel-head"><div><p class="eyebrow">' + ic("trophy", 13) + ' Trophy case</p><h2>' + ach.earned + ' earned</h2></div><button class="link-btn" id="profile-all-ach">See all</button></div>' +
      (earned.length ? '<div class="profile-ach-row">' + earned.map((a) => '<span class="profile-ach ' + U.rarity(a.rarity) + '" title="' + esc(a.name) + '">' + ic(a.icon || "trophy", 18) + "</span>").join("") + "</div>" : '<p class="muted small">No achievements yet. Finish a build to start the case.</p>');
    grid.appendChild(achCard);
    $("#profile-all-ach", achCard).addEventListener("click", () => app().go("achievements"));

    const langCard = document.createElement("section");
    langCard.className = "panel glass";
    const counts = {};
    progress.progress.filter(isDone).forEach((p) => { counts[p.language] = (counts[p.language] || 0) + 1; });
    const top = Object.keys(counts).sort((a, b) => counts[b] - counts[a]).slice(0, 4);
    langCard.innerHTML = '<div class="panel-head"><div><p class="eyebrow">' + ic("layers", 13) + " Progress</p><h2>Languages</h2></div></div>" +
      (top.length ? top.map((id) => '<div class="lang-progress"><span class="lp-ic" style="--lang:' + LANG[id].color + '">' + ic(LANG[id].icon, 15) + "</span><span class=\"lp-name\">" + esc(LANG[id].name) + "</span>" + U.bar(counts[id], LANG[id].lessons.length, LANG[id].color) + '<span class="lp-num">' + counts[id] + "/" + LANG[id].lessons.length + "</span></div>").join("") : '<p class="muted small">Start a lesson to see progress here.</p>');
    grid.appendChild(langCard);

    const cloudCard = document.createElement("section");
    cloudCard.className = "panel glass";
    const mode = window.ChimAPI.mode;
    cloudCard.innerHTML = '<div class="panel-head"><div><p class="eyebrow">' + ic("cloud", 13) + ' Sync</p><h2>' + (mode === "server" ? "Cloud account" : "Offline account") + '</h2></div><span class="chip ' + (mode === "server" ? "chip-good" : "chip-muted") + '">' + (mode === "server" ? "Connected" : "Local only") + '</span></div>' +
      '<p class="muted small">' + (mode === "server" ? "Progress saves to the server you connected." : "Everything is saved on this device. Connect a ChimCode cloud instance to sync across devices.") + "</p>" +
      '<button class="btn btn-ghost btn-block" id="profile-cloud">' + ic("cloud", 15) + (mode === "server" ? "Manage cloud" : "Connect cloud") + "</button>";
    grid.appendChild(cloudCard);
    $("#profile-cloud", cloudCard).addEventListener("click", () => openCloudModal());

    const accountCard = document.createElement("section");
    accountCard.className = "panel glass";
    accountCard.innerHTML = '<div class="panel-head"><div><p class="eyebrow">' + ic("shield", 13) + " Account</p><h2>Security</h2></div></div>" +
      '<p class="muted small">' + esc(me.email || "No email on this account.") + "</p>" +
      '<div class="account-actions"><button class="btn btn-ghost btn-sm" id="change-password">Change password</button>' +
      '<button class="btn btn-ghost btn-sm" id="sign-out">Sign out</button></div>';
    grid.appendChild(accountCard);
    $("#change-password", accountCard).addEventListener("click", openPasswordModal);
    $("#sign-out", accountCard).addEventListener("click", () => {
      U.confirmAction("Sign out?", "Your local account stays on this device. You can sign back in with your password.", "Sign out", () => app().signOut());
    });

    $("#edit-profile", hero).addEventListener("click", openProfileEditor);
    $("#account-btn", hero).addEventListener("click", openAccountModal);
    $("#cloud-btn", hero).addEventListener("click", () => openCloudModal());
    U.hydrateIcons(view);
  }

  async function renderPublicProfile(view, username) {
    const user = await api("/users/" + encodeURIComponent(username));
    view.innerHTML = "";
    const back = document.createElement("button");
    back.className = "btn btn-ghost btn-sm";
    back.innerHTML = ic("arrow-left", 14) + "Community";
    back.addEventListener("click", () => app().go("community"));
    view.appendChild(back);
    const hero = document.createElement("section");
    hero.className = "profile-hero glass banner-grid";
    hero.style.marginTop = "14px";
    hero.innerHTML = '<div class="profile-banner-fx"></div><div class="profile-id">' + U.avatar(user, 92) +
      '<div class="profile-id-body"><div class="profile-name"><h1>' + esc(user.username) + "</h1>" + (user.seed ? '<span class="chip chip-muted">Demo profile</span>' : "") + "</div>" +
      '<p class="profile-bio">' + esc(user.bio || "") + "</p></div></div>" +
      '<div class="profile-actions"><button class="btn btn-primary" id="follow-user">' + (user.isFollowing ? "Following" : "Follow") + "</button>" +
      '<button class="btn btn-ghost" id="friend-user">' + (user.isFriend ? "Friend" : "Add friend") + "</button></div>";
    view.appendChild(hero);
    $("#follow-user", hero).addEventListener("click", async () => { await api("/follow/" + encodeURIComponent(username), { method: "POST" }); app().renderCurrent(); });
    $("#friend-user", hero).addEventListener("click", async () => { await api("/friends/" + encodeURIComponent(username), { method: "POST" }); app().renderCurrent(); });
    const stats = document.createElement("div");
    stats.className = "profile-stats";
    [["bolt", user.xp, "XP"], ["flame", user.streak, "Streak"], ["trophy", user.achievements, "Achievements"], ["users", user.followers, "Followers"]].forEach(([i, v, l]) => {
      const t = document.createElement("div");
      t.className = "stat-tile glass";
      t.innerHTML = '<span class="stat-ic">' + ic(i, 18) + "</span><b>" + U.fmt(v) + "</b><small>" + l + "</small>";
      stats.appendChild(t);
    });
    view.appendChild(stats);
    const showcase = document.createElement("section");
    showcase.className = "panel glass";
    showcase.innerHTML = '<div class="panel-head"><div><p class="eyebrow">' + ic("trophy", 13) + " Showcase</p><h2>Achievements</h2></div></div>" +
      '<div class="profile-ach-row">' + (user.achievementList || []).slice(0, 12).map((a) => '<span class="profile-ach ' + U.rarity(a.rarity) + '" title="' + esc(a.name) + '">' + ic(a.icon || "trophy", 18) + "</span>").join("") + "</div>";
    view.appendChild(showcase);
    U.hydrateIcons(view);
  }

  // ---------------------------------------------------------------- profile editor
  function openProfileEditor() {
    const me = state().me;
    const owned = me.inventory || [];
    const avatars = D.shop.items.filter((i) => i.slot === "avatar" && (i.price === 0 || owned.indexOf(i.id) >= 0));
    const colors = ["#2f7bff", "#4fd8ff", "#7c5cff", "#17b978", "#e8a317", "#e8507a", "#8fa3c4", "#ff6b9e"];
    const banners = ["grid", "aurora", "ember", "mono"];
    U.modal("Customise profile", (body, close) => {
      let pfp = me.pfp;
      let color = me.pfpColor;
      let accent = me.accent || "blue";
      let banner = me.banner || "grid";
      const form = document.createElement("div");
      form.className = "profile-form";
      form.innerHTML =
        '<label class="field"><span>Display title</span><input id="pf-title" maxlength="40" placeholder="e.g. Interface engineer" value="' + esc(me.title || "") + '" /></label>' +
        '<label class="field"><span>Bio</span><textarea id="pf-bio" maxlength="280" rows="3" placeholder="What are you building?">' + esc(me.bio || "") + "</textarea></label>" +
        '<div class="field"><span>Avatar</span><div class="avatar-grid" id="pf-avatars"></div></div>' +
        '<div class="field"><span>Avatar colour</span><div class="swatch-row" id="pf-colors"></div></div>' +
        '<div class="field"><span>App accent</span><div class="swatch-row" id="pf-accents"></div></div>' +
        '<div class="field"><span>Banner</span><div class="banner-row" id="pf-banners"></div></div>' +
        '<label class="switch-row"><span><b>Public profile</b><small>Let other people see your progress and achievements.</small></span><input type="checkbox" id="pf-public" ' + (me.public ? "checked" : "") + " /></label>";
      body.appendChild(form);
      const avBox = $("#pf-avatars", form);
      avatars.forEach((a) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "avatar-option" + (a.id === pfp ? " active" : "");
        b.innerHTML = '<span class="avatar-option-preview" style="background:' + esc(a.css || "#2f7bff") + '">' + ic(a.icon || "robot", 22) + "</span><small>" + esc(a.name) + "</small>";
        b.addEventListener("click", () => { pfp = a.id; avBox.querySelectorAll(".avatar-option").forEach((x) => x.classList.toggle("active", x === b)); });
        avBox.appendChild(b);
      });
      const colBox = $("#pf-colors", form);
      colors.forEach((c) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "swatch" + (c === color ? " active" : "");
        b.style.setProperty("--sw", c);
        b.addEventListener("click", () => { color = c; colBox.querySelectorAll(".swatch").forEach((x) => x.classList.toggle("active", x === b)); });
        colBox.appendChild(b);
      });
      const accBox = $("#pf-accents", form);
      Object.keys(U.ACCENTS).forEach((name) => {
        const a = U.ACCENTS[name];
        const b = document.createElement("button");
        b.type = "button";
        b.className = "swatch" + (name === accent ? " active" : "");
        b.style.setProperty("--sw", "linear-gradient(135deg," + a.a + "," + a.b + ")");
        b.title = name;
        b.addEventListener("click", () => { accent = name; accBox.querySelectorAll(".swatch").forEach((x) => x.classList.toggle("active", x === b)); });
        accBox.appendChild(b);
      });
      const banBox = $("#pf-banners", form);
      banners.forEach((name) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "banner-option banner-" + name + (name === banner ? " active" : "");
        b.textContent = name;
        b.addEventListener("click", () => { banner = name; banBox.querySelectorAll(".banner-option").forEach((x) => x.classList.toggle("active", x === b)); });
        banBox.appendChild(b);
      });
      const actions = document.createElement("div");
      actions.className = "modal-actions";
      actions.innerHTML = '<button class="btn btn-ghost" id="pf-cancel">Cancel</button><button class="btn btn-primary" id="pf-save">Save profile</button>';
      body.appendChild(actions);
      $("#pf-cancel", actions).addEventListener("click", close);
      $("#pf-save", actions).addEventListener("click", async () => {
        try {
          const updated = await api("/profile", { method: "POST", body: {
            pfp, pfp_color: color, bio: $("#pf-bio", form).value, is_public: $("#pf-public", form).checked,
            accent, banner, title: $("#pf-title", form).value,
          }});
          state().me = updated;
          U.applyAccent(updated.accent);
          app().refreshHud();
          U.celebrate(updated.newAchievements);
          close();
          U.toast("check", "Profile saved", "Your look is updated.", "good");
          app().renderCurrent();
        } catch (e) { U.toast("alert", "Could not save", e.message, "bad"); }
      });
    }, { size: "lg" });
  }

  function openPasswordModal() {
    U.modal("Change password", (body, close) => {
      body.innerHTML = '<label class="field"><span>Current password</span><input type="password" id="pw-current" autocomplete="current-password" /></label>' +
        '<label class="field"><span>New password</span><input type="password" id="pw-next" autocomplete="new-password" /></label>' +
        '<p class="muted small">At least 8 characters. Stored as a PBKDF2-SHA256 hash on this device.</p>' +
        '<div class="modal-actions"><button class="btn btn-ghost" id="pw-cancel">Cancel</button><button class="btn btn-primary" id="pw-save">Update password</button></div>';
      $("#pw-cancel", body).addEventListener("click", close);
      $("#pw-save", body).addEventListener("click", async () => {
        try {
          await api("/auth/password", { method: "POST", body: { current: $("#pw-current", body).value, next: $("#pw-next", body).value } });
          state().me.hasPassword = true;
          close();
          U.toast("shield", "Password updated", "Your local account is protected.", "good");
        } catch (e) { U.toast("alert", "Could not update", e.message, "bad"); }
      });
    }, { size: "sm" });
  }

  function openAccountModal() {
    const me = state().me;
    U.modal("Account", (body, close) => {
      body.innerHTML = '<div class="account-block"><p class="eyebrow">Username</p><div class="inline-form"><input id="ac-username" value="' + esc(me.username) + '" maxlength="20" /><button class="btn btn-sm" id="ac-save-name">Save</button></div></div>' +
        '<div class="account-block"><p class="eyebrow">Password</p><button class="btn btn-ghost btn-sm" id="ac-password">Change password</button></div>' +
        '<div class="account-block"><p class="eyebrow">Switch profile</p><div id="ac-switch" class="account-list"></div></div>' +
        '<div class="account-block danger"><p class="eyebrow">Session</p><button class="btn btn-ghost btn-sm" id="ac-signout">Sign out</button></div>';
      $("#ac-save-name", body).addEventListener("click", async () => {
        try {
          const r = await api("/username", { method: "POST", body: { username: $("#ac-username", body).value } });
          state().me = await api("/me");
          app().refreshHud();
          close();
          U.toast("check", "Username updated", "Now @" + r.username, "good");
          app().renderCurrent();
        } catch (e) { U.toast("alert", "Could not update", e.message, "bad"); }
      });
      $("#ac-password", body).addEventListener("click", () => { close(); openPasswordModal(); });
      $("#ac-signout", body).addEventListener("click", () => { close(); app().signOut(); });
      const list = $("#ac-switch", body);
      (window.ChimLocal.accounts ? window.ChimLocal.accounts() : []).forEach((a) => {
        const row = document.createElement("div");
        row.className = "account-row" + (a.username === me.username ? " active" : "");
        row.innerHTML = U.avatar(a, 30) + "<span><b>" + esc(a.username) + "</b><small>" + (a.username === me.username ? "Current" : "Sign in") + "</small></span>";
        if (a.username !== me.username) {
          row.addEventListener("click", () => { close(); app().signOut(a.username); });
        }
        list.appendChild(row);
      });
    }, { size: "md" });
  }

  // ---------------------------------------------------------------- cloud
  function cloudNote() {
    return '<p class="cloud-note">' + ic("alert", 15) + " <b>Hosting is yours to run.</b> ChimCode ships a deployable server, but it does not host a 24/7 instance for you. Deploy the included service (Docker, Render or Fly) and paste its URL here.</p>";
  }

  function openCloudModal() {
    const s = state();
    U.modal("Cloud sync", (body, close) => {
      const current = window.ChimAPI.desiredServer || "";
      body.innerHTML = '<div class="cloud-status" id="cloud-status"><span class="dot"></span><span>' + (window.ChimAPI.mode === "server" ? "Connected to " + esc(current) : "Offline only") + "</span></div>" +
        '<label class="field"><span>Server URL</span><input id="cloud-url" placeholder="https://your-chimcode.onrender.com" value="' + esc(current) + '" /></label>' +
        '<div class="inline-form"><button class="btn btn-sm" id="cloud-test">Test connection</button><button class="btn btn-sm btn-ghost" id="cloud-disconnect">Disconnect</button></div>' +
        '<div id="cloud-auth"><div class="cloud-tabs"><button class="active" data-cloud-tab="login">Sign in</button><button data-cloud-tab="register">Create account</button></div>' +
        '<label class="field"><span>Username</span><input id="cloud-user" autocomplete="username" /></label>' +
        '<label class="field" id="cloud-email-row" style="display:none"><span>Email (optional)</span><input id="cloud-email" type="email" /></label>' +
        '<label class="field"><span>Password</span><input id="cloud-pass" type="password" autocomplete="current-password" /></label>' +
        '<button class="btn btn-primary btn-block" id="cloud-go">Sign in to cloud</button></div>' +
        '<div class="cloud-sync"><button class="btn btn-ghost btn-sm" id="cloud-push">' + ic("upload", 14) + "Push this device</button>" +
        '<button class="btn btn-ghost btn-sm" id="cloud-pull">' + ic("download", 14) + "Pull from cloud</button></div>" +
        cloudNote();
      let tab = "login";
      const status = $("#cloud-status", body);
      if (window.ChimAPI.mode === "server" && window.ChimAPI.cloudToken) {
        status.className = "cloud-status good";
        status.innerHTML = '<span class="dot"></span><span>Connected to ' + esc(window.ChimAPI.serverUrl) + "</span>";
        $("#cloud-auth", body).classList.add("hidden");
      }
      const setStatus = (text, kind) => {
        status.className = "cloud-status " + (kind || "");
        status.innerHTML = '<span class="dot"></span><span>' + esc(text) + "</span>";
      };
      body.querySelectorAll("[data-cloud-tab]").forEach((b) => {
        b.addEventListener("click", () => {
          tab = b.dataset.cloudTab;
          body.querySelectorAll("[data-cloud-tab]").forEach((x) => x.classList.toggle("active", x === b));
          $("#cloud-email-row", body).style.display = tab === "register" ? "" : "none";
          $("#cloud-go", body).textContent = tab === "register" ? "Create cloud account" : "Sign in to cloud";
        });
      });
      $("#cloud-test", body).addEventListener("click", async () => {
        const url = $("#cloud-url", body).value.trim();
        setStatus("Testing…", "waiting");
        const ok = await window.ChimAPI.testServer(url);
        setStatus(ok ? "Server is awake and healthy." : "No healthy ChimCode server answered.", ok ? "good" : "bad");
      });
      $("#cloud-go", body).addEventListener("click", async () => {
        const url = $("#cloud-url", body).value.trim();
        if (!url) { setStatus("Paste the server URL first.", "bad"); return; }
        setStatus("Signing in…", "waiting");
        try {
          if (tab === "register") {
            await window.ChimAPI.cloud.register(url, $("#cloud-user", body).value, $("#cloud-email", body).value, $("#cloud-pass", body).value);
          } else {
            await window.ChimAPI.cloud.login(url, $("#cloud-user", body).value, $("#cloud-pass", body).value);
          }
          window.ChimAPI.setServer(url);
          setStatus("Connected. Push or pull whenever you want.", "good");
          $("#cloud-auth", body).classList.add("hidden");
          await app().refreshMe();
          U.toast("cloud", "Cloud connected", "Your account now uses the server.", "good");
          app().renderCurrent();
        } catch (e) {
          setStatus(e.message || "Could not sign in.", "bad");
        }
      });
      $("#cloud-disconnect", body).addEventListener("click", () => {
        window.ChimAPI.setServer("");
        window.ChimAPI.cloud.logout();
        setStatus("Disconnected. Offline account restored.", "good");
        app().refreshMe().then(() => { close(); app().renderCurrent(); });
      });
      $("#cloud-push", body).addEventListener("click", async () => {
        const url = $("#cloud-url", body).value.trim() || window.ChimAPI.serverUrl;
        try {
          await window.ChimAPI.cloud.push(url, window.ChimLocal.exportSnapshot());
          setStatus("This device was pushed to the cloud.", "good");
        } catch (e) { setStatus(e.message || "Push failed.", "bad"); }
      });
      $("#cloud-pull", body).addEventListener("click", async () => {
        const url = $("#cloud-url", body).value.trim() || window.ChimAPI.serverUrl;
        try {
          const data = await window.ChimAPI.cloud.pull(url);
          window.ChimLocal.importSnapshot(data.snapshot || data);
          await app().refreshMe();
          setStatus("Cloud progress merged into this device.", "good");
          app().renderCurrent();
        } catch (e) { setStatus(e.message || "Pull failed.", "bad"); }
      });
    }, { size: "md" });
  }

  async function renderCloud(view) {
    const s = state();
    view.innerHTML = "";
    view.appendChild(U.pageHead("Sync", "Cloud", "Connect a ChimCode server you deployed. Offline always keeps working.", []));
    const card = document.createElement("section");
    card.className = "panel glass cloud-page";
    card.innerHTML = '<div class="cloud-status"><span class="dot"></span><span>' + (window.ChimAPI.mode === "server" ? "Connected to " + esc(window.ChimAPI.serverUrl) : "Offline only") + "</span></div>" +
      '<p class="muted">Your progress is always saved locally. Cloud sync is for sharing one account across devices.</p>' +
      '<div class="cloud-facts"><div><b>Local account</b><span>' + esc(s.me.username) + "</span></div>" +
      '<div><b>Storage</b><span>PBKDF2 hash + localStorage</span></div>' +
      '<div><b>Cloud</b><span>' + (window.ChimAPI.mode === "server" ? "Connected" : "Not connected") + "</span></div></div>" +
      '<button class="btn btn-primary" id="cloud-open">' + ic("cloud", 15) + "Manage cloud connection</button>" +
      cloudNote() +
      '<div class="deploy-box"><p class="eyebrow">Deploy the server</p><pre class="code-block"><code>docker build -t chimcode .\ndocker run -p 8000:8000 -e CHIMCODE_SECRET_KEY=... \\\n  -v chimdata:/app/server/data chimcode</code></pre>' +
      '<p class="muted small">Render and Fly configs are included. See docs/CLOUD.md for the full walkthrough.</p></div>';
    view.appendChild(card);
    $("#cloud-open", card).addEventListener("click", () => openCloudModal());
    U.hydrateIcons(view);
  }

  window.ChimViews = {
    home: renderHome,
    learn: renderLearn,
    language: renderLanguage,
    lesson: renderLesson,
    missions: renderMissions,
    achievements: renderAchievements,
    shop: renderShop,
    community: renderCommunity,
    profile: renderProfile,
    cloud: renderCloud,
    openCloudModal,
    openProfileEditor,
    nextLesson,
  };
})();
