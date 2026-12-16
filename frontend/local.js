/* ============================================================
   ChimCode offline backend v2.

   Real local accounts with PBKDF2 password hashes, multiple profiles
   per device, progress, rank evidence, missions, achievements and a
   cloud sync snapshot. Persists to localStorage. No server required.
   ============================================================ */
(function () {
  const KEY = "chimcode_v2";
  const LEGACY_KEY = "chimcode_local_v1";
  const D = window.CHIMDATA;
  const E = window.ChimEngine;
  const C = window.ChimCrypto;
  const PBKDF2_ROUNDS = 60000;

  const LANG_INDEX = {};
  const LESSON_INDEX = {};
  D.languages.forEach((lang) => {
    LANG_INDEX[lang.id] = lang;
    lang.lessons.forEach((l) => { LESSON_INDEX[l.id] = l; });
  });
  const ACH_INDEX = {};
  D.achievements.forEach((a) => { ACH_INDEX[a.id] = a; });
  const ITEM_INDEX = {};
  D.shop.items.forEach((i) => { ITEM_INDEX[i.id] = i; });
  const MISSION_INDEX = {};
  (D.missions || []).forEach((m) => { MISSION_INDEX[m.id] = m; });
  const RANKS = (D.rank && D.rank.ranks) || [];
  const RANK_LEVELS = (D.rank && D.rank.levels) || {};

  const now = () => Math.floor(Date.now() / 1000);
  const uid = () => Math.random().toString(36).slice(2, 12);

  function blank() {
    return { version: 2, accounts: {}, session: null, token: "", createdAt: now() };
  }

  function blankAccount(username, email) {
    return {
      username,
      email: email || "",
      salt: "",
      hash: "",
      algo: "pbkdf2-sha256",
      iterations: 0,
      createdAt: now(),
      lastSeen: now(),
      profile: {
        pfp: "chim-01", pfpColor: "#2f7bff", bio: "", public: true,
        accent: "blue", banner: "banner-grid", title: "",
      },
      books: 120,
      xp: 0,
      streak: 0,
      streakDay: null,
      activeDays: [],
      superUntil: 0,
      progress: {},
      achievements: {},
      inventory: D.starterItems.slice(),
      equipped: {},
      stats: { books_earned: 120 },
      rank: { points: 0, id: "explorer", history: [], results: [], demotions: 0, growth: {}, calibration: null },
      missions: {},
      activity: [],
      friends: [],
      following: [],
      missionDayKeys: [],
      missionWeekKeys: [],
      onboarded: false,
      onboarding: null,
      settings: { sound: true, motion: true, editorSize: 14 },
    };
  }

  let S = blank();

  function persist() {
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* storage full */ }
  }

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) S = Object.assign(blank(), JSON.parse(raw));
    } catch (e) { S = blank(); }
    if (!S.accounts || typeof S.accounts !== "object") S.accounts = {};
    if (S.session && !S.accounts[S.session]) S.session = null;
    migrateLegacy();
  }

  function migrateLegacy() {
    try {
      if (Object.keys(S.accounts).length) return;
      const raw = localStorage.getItem(LEGACY_KEY);
      if (!raw) return;
      const old = JSON.parse(raw);
      if (!old || !old.user || !old.user.username) return;
      const a = blankAccount(old.user.username, old.user.email || "");
      a.profile = {
        pfp: old.user.pfp || "chim-01",
        pfpColor: old.user.pfpColor || "#2f7bff",
        bio: old.user.bio || "",
        public: old.user.public !== false,
        accent: "blue", banner: "banner-grid", title: "",
      };
      a.books = old.user.books != null ? old.user.books : 120;
      a.xp = old.user.xp || 0;
      a.streak = old.user.streak || 0;
      a.streakDay = old.streakDay;
      a.activeDays = old.activeDays || [];
      a.superUntil = old.superUntil || 0;
      a.progress = old.progress || {};
      a.achievements = old.achievements || {};
      a.inventory = old.inventory && old.inventory.length ? old.inventory : D.starterItems.slice();
      a.equipped = old.equipped || {};
      a.stats = old.stats || { books_earned: 120 };
      a.friends = old.friends || [];
      a.following = old.following || [];
      a.onboarded = !!old.onboarded;
      a.onboarding = old.onboarding || null;
      a.activity = old.activity || [];
      a.legacy = true;
      S.accounts[a.username.toLowerCase()] = a;
      S.session = a.username.toLowerCase();
      persist();
    } catch (e) { /* ignore malformed legacy data */ }
  }

  function account() {
    return S.session ? S.accounts[S.session] : null;
  }

  function requireAccount() {
    const a = account();
    if (!a) throw httpError(401, "Not authenticated");
    return a;
  }

  function findAccount(login) {
    const key = String(login || "").trim().toLowerCase();
    if (!key) return null;
    if (S.accounts[key]) return S.accounts[key];
    return Object.values(S.accounts).find((a) => (a.email || "").toLowerCase() === key) || null;
  }

  function httpError(status, detail) {
    const e = new Error(detail);
    e.status = status;
    return e;
  }

  function normalise(code) {
    return String(code || "").replace(/\r\n/g, "\n").replace(/[ \t]+/g, " ").trim();
  }

  // ------------------------------------------------------------ passwords
  async function setPassword(a, password) {
    a.salt = C.randomHex(16);
    a.iterations = PBKDF2_ROUNDS;
    a.hash = await C.derive(password, a.salt, a.iterations);
    a.algo = "pbkdf2-sha256";
  }

  async function verifyPassword(a, password) {
    if (!a.hash) return true;
    const candidate = await C.derive(password, a.salt, a.iterations || PBKDF2_ROUNDS);
    return candidate === a.hash;
  }

  // ------------------------------------------------------------ time helpers
  function dayKey(ts) {
    const d = new Date((ts || Date.now()) * 1000);
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }

  function dayIndex(ts) {
    const d = new Date((ts || Date.now()) * 1000);
    return Math.floor(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / 86400000);
  }

  function weekKey(ts) {
    const d = new Date((ts || Date.now()) * 1000);
    const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const dayNum = t.getUTCDay() || 7;
    t.setUTCDate(t.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
    const week = Math.ceil((((t - yearStart) / 86400000) + 1) / 7);
    return t.getUTCFullYear() + "-W" + String(week).padStart(2, "0");
  }

  function periodKey(cadence, ts) {
    if (cadence === "daily") return "d:" + dayKey(ts);
    if (cadence === "weekly") return "w:" + weekKey(ts);
    return "s:" + Math.floor(dayIndex(ts) / 90);
  }

  function periodSeed(cadence, ts) {
    if (cadence === "daily") return dayIndex(ts);
    if (cadence === "weekly") return Math.floor(dayIndex(ts) / 7);
    return Math.floor(dayIndex(ts) / 90);
  }

  // ------------------------------------------------------------ rank
  function rankMeta(id) {
    return RANKS.find((r) => r.id === id) || RANKS[0] || { id: "explorer", name: "Explorer", minPoints: 0 };
  }

  function rankIndex(id) {
    const i = RANKS.findIndex((r) => r.id === id);
    return i < 0 ? 0 : i;
  }

  function rankFor(points) {
    let current = RANKS[0] || { id: "explorer", name: "Explorer", minPoints: 0 };
    RANKS.forEach((r) => { if (points >= r.minPoints) current = r; });
    return current;
  }

  function rankPayload(a) {
    const points = a ? a.rank.points : 0;
    const current = rankFor(points);
    const next = RANKS.find((r) => r.minPoints > points) || null;
    let pct = 100;
    if (next) {
      const span = next.minPoints - current.minPoints;
      pct = span <= 0 ? 100 : Math.max(0, Math.min(100, Math.round(((points - current.minPoints) / span) * 100)));
    }
    return {
      points,
      rank: current,
      next,
      progress: pct,
      ranks: RANKS,
      history: a ? a.rank.history.slice(0, 20) : [],
      results: a ? a.rank.results.slice(-10) : [],
      demotions: a ? a.rank.demotions || 0 : 0,
      calibration: a ? a.rank.calibration || null : null,
    };
  }

  function evidencePoints(level, score, hintsUsed, attempts, challenge, atRank) {
    const base = RANK_LEVELS[level] || 10;
    const quality = Math.max(0, Math.min(1, score / 100));
    const hintFactor = hintsUsed ? Math.max(0.55, 1 - hintsUsed * 0.15) : 1;
    const attemptFactor = attempts <= 1 ? 1 : Math.max(0.7, 1 - (attempts - 1) * 0.06);
    const resilience = score >= 100 ? Math.min(8, Math.max(0, attempts - 1) * 2) : 0;
    let value = base * quality * hintFactor * attemptFactor;
    if (challenge) value *= 1.35;
    if (!atRank) value *= (D.rank && D.rank.belowRankFactor) || 0.35;
    return Math.round(value + resilience);
  }

  function evaluateRank(a, report, lesson, opts) {
    const r = a.rank;
    const before = r.id;
    const atRank = rankIndex(lesson.rank) >= rankIndex(r.id);
    if (report.passed) {
      r.results.push(true);
      if (opts.firstPass) {
        const pts = evidencePoints(lesson.level, report.score, opts.hintsUsed, opts.attempts, opts.challenge, atRank);
        r.points += pts;
        r.history.unshift({
          at: now(), points: pts, lesson: lesson.id, title: lesson.title,
          kind: opts.challenge ? "challenge" : "lesson",
        });
        r.history = r.history.slice(0, 80);
      }
    } else {
      r.results.push(false);
      if (opts.prevBest > 0 && report.score > opts.prevBest) {
        const used = r.growth[lesson.id] || 0;
        if (used < 3) { r.points += 1; r.growth[lesson.id] = used + 1; }
      }
    }
    r.results = r.results.slice(-20);
    r.id = rankFor(r.points).id;

    if (r.id !== "explorer") {
      const last = r.results.slice(-10);
      const fails = last.filter((x) => !x).length;
      const rate = last.length ? last.filter((x) => x).length / last.length : 1;
      if (last.length >= 8 && fails >= 6 && rate < 0.35) {
        const down = RANKS[Math.max(0, rankIndex(r.id) - 1)];
        r.id = down.id;
        r.points = Math.max(down.minPoints, r.points - 60);
        r.demotions = (r.demotions || 0) + 1;
        r.results = [];
      }
    }

    if (r.id !== before) {
      const up = rankIndex(r.id) > rankIndex(before);
      logActivity(a, "rank", (up ? "reached " : "recalibrated to ") + rankMeta(r.id).name);
    }
    return { before, after: r.id, promoted: rankIndex(r.id) > rankIndex(before), atRank, payload: rankPayload(a) };
  }

  // ------------------------------------------------------------ missions
  function activeFor(cadence, ts) {
    const pool = (D.missions || []).filter((m) => m.cadence === cadence);
    if (!pool.length) return [];
    const offset = (D.missionCadences || []).indexOf(cadence);
    const start = (periodSeed(cadence, ts) * (offset + 3)) % pool.length;
    const count = Math.min(D.missionPerCadence || 3, pool.length);
    return Array.from({ length: count }, (_, i) => pool[(start + i) % pool.length]);
  }

  function ensureMissions(a, ts) {
    const stamp = ts || Date.now();
    (D.missionCadences || []).forEach((cadence) => {
      const key = periodKey(cadence, stamp);
      if (!a.missions[key]) {
        a.missions[key] = {
          cadence, key, active: activeFor(cadence, stamp).map((m) => m.id),
          progress: {}, claimed: {}, languages: [],
        };
      }
    });
    const keys = Object.keys(a.missions).sort();
    while (keys.length > 40) {
      delete a.missions[keys.shift()];
    }
  }

  function challengedCount(a) {
    return Object.values(a.progress).filter((p) => p.status === "challenged").length;
  }

  function studioRows(a) {
    return Object.values(a.progress).filter((p) => {
      const lesson = LESSON_INDEX[p.lesson_id];
      return lesson && String(lesson.id).indexOf("studio-") === 0 && (p.status === "completed" || p.status === "challenged");
    });
  }

  function studioLangs(a) {
    return new Set(studioRows(a).map((p) => p.language)).size;
  }

  function missionValue(a, entry, mission) {
    switch (mission.metric) {
      case "streak": return a.streak || 0;
      case "rank_points": return a.rank.points || 0;
      case "achievements": return Object.keys(a.achievements).length;
      case "challenges_completed": return challengedCount(a);
      case "studio_builds": return studioRows(a).length;
      case "studio_langs": return studioLangs(a);
      case "studio_nohint": return studioRows(a).filter((p) => p.no_hints).length;
      case "preview_runs": return a.stats.preview_runs || 0;
      case "mistakes_fixed": return a.stats.mistakes_fixed || 0;
      case "lines_passed": return a.stats.lines_passed || 0;
      case "mission_days": return a.stats.mission_days || 0;
      case "mission_weeks": return a.stats.mission_weeks || 0;
      case "languages_week": return (entry.languages || []).length;
      default: return entry.progress[mission.id] || 0;
    }
  }

  function bumpMission(a, metric, amount, meta) {
    ensureMissions(a);
    (D.missionCadences || []).forEach((cadence) => {
      const entry = a.missions[periodKey(cadence)];
      if (!entry) return;
      entry.active.forEach((id) => {
        const mission = MISSION_INDEX[id];
        if (!mission || mission.metric !== metric) return;
        entry.progress[id] = (entry.progress[id] || 0) + (amount || 0);
      });
      if (meta && meta.language && entry.languages.indexOf(meta.language) < 0) {
        entry.languages.push(meta.language);
      }
    });
  }

  function missionsPayload(a) {
    ensureMissions(a);
    const out = [];
    (D.missionCadences || []).forEach((cadence) => {
      const key = periodKey(cadence);
      const entry = a.missions[key];
      if (!entry) return;
      entry.active.forEach((id) => {
        const m = MISSION_INDEX[id];
        if (!m) return;
        const raw = missionValue(a, entry, m);
        out.push(Object.assign({}, m, {
          progress: Math.min(raw, m.target),
          raw,
          complete: raw >= m.target,
          claimed: !!entry.claimed[id],
          period: key,
        }));
      });
    });
    return {
      missions: out,
      counts: {
        daily: out.filter((m) => m.cadence === "daily").length,
        weekly: out.filter((m) => m.cadence === "weekly").length,
        season: out.filter((m) => m.cadence === "season").length,
        claimable: out.filter((m) => m.complete && !m.claimed).length,
      },
    };
  }

  function claimMission(a, id) {
    ensureMissions(a);
    let found = null;
    let entry = null;
    Object.keys(a.missions).forEach((key) => {
      const e = a.missions[key];
      if (e.active.indexOf(id) >= 0 && !found) { found = e; entry = e; }
    });
    if (!found) throw httpError(404, "That mission is not active.");
    const m = MISSION_INDEX[id];
    if (!m) throw httpError(404, "Unknown mission.");
    if (found.claimed[id]) throw httpError(409, "Mission already claimed.");
    const value = missionValue(a, found, m);
    if (value < m.target) throw httpError(400, "Mission is not complete yet.");
    found.claimed[id] = now();
    a.books += m.books;
    a.xp += m.xp;
    bump(a, "books_earned", m.books);
    bump(a, "xp", m.xp);
    bump(a, "missions_claimed", 1);
    const dk = dayKey();
    if (a.missionDayKeys.indexOf(dk) < 0) a.missionDayKeys.push(dk);
    a.stats.mission_days = a.missionDayKeys.length;
    if (found.cadence === "weekly" && found.active.every((x) => found.claimed[x])) {
      const wk = weekKey();
      if (a.missionWeekKeys.indexOf(wk) < 0) a.missionWeekKeys.push(wk);
      a.stats.mission_weeks = a.missionWeekKeys.length;
    }
    logActivity(a, "mission", "claimed " + m.title);
    const newly = evaluateAchievements(a);
    persist();
    return { claimed: true, books: m.books, xp: m.xp, newAchievements: newly, missions: missionsPayload(a), me: publicMe(a) };
  }

  // ------------------------------------------------------------ stats
  function bump(a, key, amount) {
    a.stats[key] = (a.stats[key] || 0) + (amount === undefined ? 1 : amount);
  }

  function logActivity(a, kind, detail) {
    a.activity.unshift({ kind, detail, created_at: now() });
    a.activity = a.activity.slice(0, 40);
  }

  function checkDailyStreak(a) {
    const today = dayIndex();
    const last = a.streakDay;
    let advanced = false;
    if (last === undefined || last === null) {
      a.streakDay = today;
      if (!a.streak) a.streak = 1;
    } else if (today === last) {
      // already counted
    } else if (today === last + 1) {
      a.streak = (a.streak || 0) + 1;
      a.streakDay = today;
      advanced = true;
    } else {
      a.streak = 1;
      a.streakDay = today;
      advanced = true;
    }
    const key = dayKey();
    if (a.activeDays.indexOf(key) < 0) a.activeDays.push(key);
    persist();
    return { advanced, streak: a.streak };
  }

  function perLang(a) {
    const out = {};
    Object.keys(a.progress).forEach((id) => {
      const p = a.progress[id];
      if (p.status === "completed" || p.status === "challenged") {
        out[p.language] = (out[p.language] || 0) + 1;
      }
    });
    return out;
  }

  function perLangLevel(a) {
    const out = {};
    Object.keys(a.progress).forEach((id) => {
      const p = a.progress[id];
      if (p.status !== "completed" && p.status !== "challenged") return;
      const lesson = LESSON_INDEX[id];
      if (!lesson) return;
      const key = lesson.language + ":" + lesson.level;
      out[key] = (out[key] || 0) + 1;
    });
    return out;
  }

  function perLangStat(a, kind) {
    const out = {};
    Object.keys(a.progress).forEach((id) => {
      const p = a.progress[id];
      if (p.status !== "completed" && p.status !== "challenged") return;
      const lang = p.language;
      const aced = p.best_score >= 100;
      const challenged = p.status === "challenged";
      if (kind === "aces" && aced) out[lang] = (out[lang] || 0) + 1;
      if (kind === "challenges" && challenged) out[lang] = (out[lang] || 0) + 1;
      if (kind === "mastered" && aced && challenged) out[lang] = (out[lang] || 0) + 1;
      if (kind === "nohints" && p.no_hints) out[lang] = (out[lang] || 0) + 1;
    });
    return out;
  }

  function perLevelStat(a, kind) {
    const out = {};
    Object.keys(a.progress).forEach((id) => {
      const p = a.progress[id];
      if (p.status !== "completed" && p.status !== "challenged") return;
      const lesson = LESSON_INDEX[id];
      if (!lesson) return;
      const key = lesson.language + ":" + lesson.level;
      if (kind === "aces" && p.best_score >= 100) out[key] = (out[key] || 0) + 1;
      if (kind === "challenges" && p.status === "challenged") out[key] = (out[key] || 0) + 1;
    });
    return out;
  }

  function derivedStats(a) {
    const completed = Object.values(a.progress).filter((p) => p.status === "completed" || p.status === "challenged");
    const perfect = completed.filter((p) => p.best_score >= 100).length;
    const minutes = completed.reduce((sum, p) => sum + ((LESSON_INDEX[p.lesson_id] && LESSON_INDEX[p.lesson_id].minutes) || 0), 0);
    const langs = new Set(Object.keys(a.progress).map((id) => a.progress[id].language));
    const challenges = Object.values(a.progress).filter((p) => p.status === "challenged").length;
    const pl = perLang(a);
    const base = Object.assign({}, a.stats);
    base.lessons_completed = completed.length;
    base.perfect_scores = perfect;
    base.minutes = minutes;
    base.languages_started = langs.size;
    base.challenges_completed = challenges;
    base.cosmetics_owned = a.inventory.filter((id) => ITEM_INDEX[id] && ITEM_INDEX[id].price > 0).length;
    base.followers = 0;
    base.following = a.following.length;
    base.friends = a.friends.length;
    base.achievements_earned = Object.keys(a.achievements).length;
    base.streak = a.streak || 0;
    base.xp = a.xp || 0;
    base.is_public = a.profile.public ? 1 : 0;
    base.active_days = (a.activeDays || []).length;
    base.rank_points = a.rank.points || 0;
    base.studio_builds = studioRows(a).length;
    base.studio_langs = studioLangs(a);
    base.studio_nohint = studioRows(a).filter((p) => p.no_hints).length;
    base.langs_with_ten = Object.keys(LANG_INDEX).filter((l) => (pl[l] || 0) >= 10).length;
    base.min_lessons_all_langs = Math.min.apply(null, Object.keys(LANG_INDEX).map((l) => pl[l] || 0));
    return base;
  }

  function metric(a, name, scope, stats) {
    if (name === "completed_lesson") {
      const p = a.progress[scope];
      return p && (p.status === "completed" || p.status === "challenged") ? 1 : 0;
    }
    if (name === "aced_lesson") {
      const p = a.progress[scope];
      return p && p.best_score >= 100 ? 1 : 0;
    }
    if (name === "challenged_lesson") {
      const p = a.progress[scope];
      return p && p.status === "challenged" ? 1 : 0;
    }
    if (name === "no_hint_lesson") {
      const p = a.progress[scope];
      return p && p.no_hints ? 1 : 0;
    }
    if (name === "mastered_lesson") {
      const p = a.progress[scope];
      return p && p.best_score >= 100 && p.status === "challenged" ? 1 : 0;
    }
    if (name === "first_try_lesson") {
      const p = a.progress[scope];
      return p && p.attempts === 1 && p.best_score > 0 ? 1 : 0;
    }
    if (name === "perfect_nohint_lesson") {
      const p = a.progress[scope];
      return p && p.best_score >= 100 && p.no_hints ? 1 : 0;
    }
    if (name === "lessons_in") return perLang(a)[scope] || 0;
    if (name === "aces_in") return perLangStat(a, "aces")[scope] || 0;
    if (name === "challenges_in") return perLangStat(a, "challenges")[scope] || 0;
    if (name === "mastered_in") return perLangStat(a, "mastered")[scope] || 0;
    if (name === "nohint_in") return perLangStat(a, "nohints")[scope] || 0;
    if (name === "lessons_in_level") return perLangLevel(a)[scope] || 0;
    if (name === "aces_in_level") return perLevelStat(a, "aces")[scope] || 0;
    if (name === "challenges_in_level") return perLevelStat(a, "challenges")[scope] || 0;
    return stats[name] || 0;
  }

  function evaluateAchievements(a) {
    const stats = derivedStats(a);
    const newly = [];
    D.achievements.forEach((ach) => {
      if (a.achievements[ach.id]) return;
      if (metric(a, ach.metric, ach.scope, stats) >= ach.target) {
        a.achievements[ach.id] = now();
        stats.achievements_earned = Object.keys(a.achievements).length;
        a.books += Math.floor((D.rarityPoints[ach.rarity] || 5) / 5);
        a.stats.books_earned = (a.stats.books_earned || 0) + Math.floor((D.rarityPoints[ach.rarity] || 5) / 5);
        newly.push(ach);
      }
    });
    return newly;
  }

  function equippedFor(a) {
    const eq = Object.assign({}, a.equipped);
    D.storeSlots.forEach((slot) => {
      if (!eq[slot]) {
        eq[slot] = D.starterItems.find((id) => ITEM_INDEX[id] && ITEM_INDEX[id].slot === slot) || "";
      }
    });
    return eq;
  }

  function publicMe(a) {
    return {
      id: "me",
      username: a.username,
      email: a.email,
      pfp: a.profile.pfp,
      pfpColor: a.profile.pfpColor,
      bio: a.profile.bio,
      public: a.profile.public,
      accent: a.profile.accent,
      banner: a.profile.banner,
      title: a.profile.title,
      books: a.books,
      xp: a.xp,
      streak: a.streak,
      activeDays: a.activeDays,
      streakDay: a.streakDay,
      achievements: Object.keys(a.achievements).length,
      online: true,
      superUntil: a.superUntil,
      superActive: a.superUntil > now(),
      equipped: equippedFor(a),
      joined: a.createdAt,
      rank: rankPayload(a),
      rankId: a.rank.id,
      rankPoints: a.rank.points,
      onboarded: a.onboarded,
      onboarding: a.onboarding,
      settings: a.settings,
      missions: missionsPayload(a).counts,
      inventory: a.inventory.slice(),
      legacy: !!a.legacy,
      hasPassword: !!a.hash,
    };
  }

  // ------------------------------------------------------------ learning
  function submitLesson(b, isChallenge) {
    const a = requireAccount();
    const lesson = LESSON_INDEX[b.lesson_id];
    if (!lesson) throw httpError(404, "Unknown lesson");
    const code = b.code || "";
    const report = E.grade(lesson, code);
    const prev = a.progress[lesson.id] || {};
    const attempts = (prev.attempts || 0) + 1;
    const hintsUsed = Number(b.hints_used) || 0;
    const atRank = rankIndex(lesson.rank) >= rankIndex(a.rank.id);
    const firstLessonPass = report.passed && !isChallenge && !prev.lesson_paid;
    const firstChallengePass = report.passed && isChallenge && !prev.challenge_paid;

    let challengeValid = true;
    if (isChallenge) {
      const norm = normalise(code);
      challengeValid = norm.length > 0 &&
        norm !== normalise(lesson.challengeStarter || "") &&
        norm !== normalise(lesson.example || "") &&
        norm !== normalise(lesson.starter || "");
    }
    const firstPass = report.passed && challengeValid && (isChallenge ? firstChallengePass : firstLessonPass);
    const status = report.passed ? (isChallenge ? "challenged" : "completed") : (prev.status || "in_progress");
    const best = Math.max(report.score, prev.best_score || 0);
    const studio = String(lesson.id).indexOf("studio-") === 0;

    a.progress[lesson.id] = {
      lesson_id: lesson.id,
      language: lesson.language,
      status,
      best_score: best,
      updated_at: now(),
      lesson_paid: !!prev.lesson_paid || (report.passed && !isChallenge && challengeValid),
      challenge_paid: !!prev.challenge_paid || (report.passed && isChallenge && challengeValid),
      no_hints: (prev.no_hints ? 1 : 0) || (report.passed && !hintsUsed ? 1 : 0),
      attempts,
      minutes: (prev.minutes || 0) + (firstPass ? lesson.minutes : 0),
      studio,
    };

    if (hintsUsed) bump(a, "hints_used", hintsUsed);
    else if (report.passed) bump(a, "no_hint_lessons", 1);
    if (b.quiz_correct) bump(a, "quiz_correct", b.quiz_correct);
    const hour = new Date().getHours();
    if (hour < 5) bump(a, "night_sessions", 1);
    else if (hour < 7) bump(a, "morning_sessions", 1);

    const reward = { books: 0, xp: 0, repeated: false, needsChange: false, newAchievements: [] };
    if (report.passed && !challengeValid) {
      reward.needsChange = true;
    } else if (firstPass) {
      if (isChallenge) {
        reward.books = 45;
        reward.xp = 120;
        logActivity(a, "challenge", "beat the challenge for " + lesson.title);
      } else {
        reward.books = 20 + lesson.minutes;
        reward.xp = 50 + lesson.minutes * 5;
        logActivity(a, "lesson", "completed " + lesson.title);
      }
      a.books += reward.books;
      a.xp += reward.xp;
      bump(a, "books_earned", reward.books);
      bump(a, "xp", reward.xp);
    } else if (report.passed) {
      reward.repeated = true;
    }

    const rankResult = evaluateRank(a, report, lesson, {
      firstPass, hintsUsed, attempts, challenge: isChallenge, prevBest: prev.best_score || 0,
    });

    if (firstPass) {
      if (atRank) bumpMission(a, "lessons_at_rank", 1);
      if (!hintsUsed) bumpMission(a, "nohint_today", 1);
      if (isChallenge) bumpMission(a, "challenges_today", 1);
      if (report.score >= 100 && !hintsUsed) bumpMission(a, "perfect_nohint_week", 1);
      if (lesson.level === "advanced" || lesson.level === "expert") bumpMission(a, "hard_lessons_week", 1);
      bumpMission(a, "minutes_week", lesson.minutes || 0);
      bumpMission(a, "lines_passed", code.split("\n").filter((l) => l.trim()).length);
      bumpMission(a, "languages_week", 0, { language: lesson.language });
    }

    const newly = evaluateAchievements(a);
    reward.newAchievements = newly;
    persist();
    return Object.assign(report, {
      rewards: reward,
      newAchievements: newly,
      rank: rankPayload(a),
      rankChange: rankResult,
      missions: missionsPayload(a),
    });
  }

  // ------------------------------------------------------------ community seed
  const SEED = [
    { username: "nova_dev", pfp: "ava-void", pfpColor: "#6d28d9", xp: 48200, streak: 61, achievements: 289, online: true, bio: "Rust + Go. Building servers that never sleep.", followers: 214 },
    { username: "pixel_ada", pfp: "ava-prism", pfpColor: "#f472b6", xp: 41100, streak: 44, achievements: 251, online: true, bio: "First programmer energy. Python main.", followers: 188 },
    { username: "byte_forge", pfp: "ava-flame", pfpColor: "#f97316", xp: 35600, streak: 30, achievements: 234, online: false, bio: "C++ and game engines.", followers: 141 },
    { username: "mochi_fan", pfp: "chim-01", pfpColor: "#7c5cff", xp: 29800, streak: 22, achievements: 198, online: true, bio: "Super Day enjoyer.", followers: 97 },
    { username: "sql_sage", pfp: "ava-neon", pfpColor: "#22d3ee", xp: 24300, streak: 18, achievements: 176, online: false, bio: "Data woman. Ask me about JOINs.", followers: 76 },
    { username: "kernel_kai", pfp: "ava-dragon", pfpColor: "#16a34a", xp: 19750, streak: 12, achievements: 154, online: true, bio: "Bash automation all day.", followers: 64 },
    { username: "web_wren", pfp: "ava-astro", pfpColor: "#0ea5e9", xp: 15200, streak: 9, achievements: 132, online: false, bio: "HTML/CSS and JS animation.", followers: 53 },
    { username: "bot_builder", pfp: "ava-crown", pfpColor: "#fbbf24", xp: 11400, streak: 7, achievements: 108, online: true, bio: "Building Discord bots.", followers: 41 },
  ];

  const SEED_ACTIVITY = [
    { username: "nova_dev", pfp: "ava-void", kind: "lesson", detail: "completed Rust Unsafe Bindings", ago: 240 },
    { username: "pixel_ada", pfp: "ava-prism", kind: "challenge", detail: "beat the challenge for Async programming", ago: 900 },
    { username: "mochi_fan", pfp: "chim-01", kind: "superday", detail: "activated a Super Day", ago: 1800 },
    { username: "sql_sage", pfp: "ava-neon", kind: "lesson", detail: "completed Joins and aggregation", ago: 3600 },
    { username: "kernel_kai", pfp: "ava-dragon", kind: "achievement", detail: "earned 30 day streak", ago: 7200 },
    { username: "web_wren", pfp: "ava-astro", kind: "lesson", detail: "completed Animations and transitions", ago: 10800 },
  ];

  function seedUser(u) {
    return {
      id: "seed:" + u.username, username: u.username, pfp: u.pfp, pfpColor: u.pfpColor,
      bio: u.bio, xp: u.xp, streak: u.streak, achievements: u.achievements, online: u.online,
      followers: u.followers, public: true, superActive: false, equipped: {}, seed: true,
      rankId: rankFor(Math.round(u.xp / 30)).id, rank: { rank: rankFor(Math.round(u.xp / 30)) },
    };
  }

  // ------------------------------------------------------------ sync
  function snapshot(a) {
    return {
      version: 2,
      username: a.username,
      profile: a.profile,
      books: a.books,
      xp: a.xp,
      streak: a.streak,
      streakDay: a.streakDay,
      activeDays: a.activeDays,
      superUntil: a.superUntil,
      progress: a.progress,
      achievements: a.achievements,
      inventory: a.inventory,
      equipped: a.equipped,
      stats: a.stats,
      rank: a.rank,
      missions: a.missions,
      missionDayKeys: a.missionDayKeys,
      missionWeekKeys: a.missionWeekKeys,
      onboarded: a.onboarded,
      onboarding: a.onboarding,
      createdAt: a.createdAt,
    };
  }

  function mergeSnapshot(a, snap) {
    if (!snap || typeof snap !== "object") throw httpError(400, "Invalid snapshot");
    if (snap.profile) a.profile = Object.assign({}, a.profile, snap.profile);
    a.books = Math.max(a.books || 0, Number(snap.books) || 0);
    a.xp = Math.max(a.xp || 0, Number(snap.xp) || 0);
    a.streak = Math.max(a.streak || 0, Number(snap.streak) || 0);
    a.superUntil = Math.max(a.superUntil || 0, Number(snap.superUntil) || 0);
    a.onboarded = a.onboarded || !!snap.onboarded;
    a.onboarding = a.onboarding || snap.onboarding || null;
    (snap.activeDays || []).forEach((d) => { if (a.activeDays.indexOf(d) < 0) a.activeDays.push(d); });
    (snap.missionDayKeys || []).forEach((d) => { if (a.missionDayKeys.indexOf(d) < 0) a.missionDayKeys.push(d); });
    (snap.missionWeekKeys || []).forEach((d) => { if (a.missionWeekKeys.indexOf(d) < 0) a.missionWeekKeys.push(d); });
    Object.keys(snap.progress || {}).forEach((id) => {
      const remote = snap.progress[id];
      const local = a.progress[id];
      if (!local) { a.progress[id] = remote; return; }
      a.progress[id] = Object.assign({}, local, remote, {
        best_score: Math.max(local.best_score || 0, remote.best_score || 0),
        attempts: Math.max(local.attempts || 0, remote.attempts || 0),
        no_hints: local.no_hints || remote.no_hints || 0,
        lesson_paid: local.lesson_paid || remote.lesson_paid,
        challenge_paid: local.challenge_paid || remote.challenge_paid,
        status: (remote.status === "challenged" || local.status === "challenged") ? "challenged"
          : (remote.status === "completed" || local.status === "completed") ? "completed" : "in_progress",
        updated_at: Math.max(local.updated_at || 0, remote.updated_at || 0),
      });
    });
    Object.keys(snap.achievements || {}).forEach((id) => {
      if (!a.achievements[id] || snap.achievements[id] < a.achievements[id]) a.achievements[id] = snap.achievements[id];
    });
    (snap.inventory || []).forEach((id) => { if (a.inventory.indexOf(id) < 0) a.inventory.push(id); });
    a.equipped = Object.assign({}, snap.equipped || {}, a.equipped);
    Object.keys(snap.stats || {}).forEach((k) => {
      a.stats[k] = Math.max(a.stats[k] || 0, Number(snap.stats[k]) || 0);
    });
    if (snap.rank) {
      a.rank.points = Math.max(a.rank.points || 0, Number(snap.rank.points) || 0);
      a.rank.id = rankFor(a.rank.points).id;
      if (snap.rank.calibration) a.rank.calibration = a.rank.calibration || snap.rank.calibration;
    }
    Object.keys(snap.missions || {}).forEach((key) => {
      const remote = snap.missions[key];
      if (!a.missions[key]) { a.missions[key] = remote; return; }
      const local = a.missions[key];
      Object.keys(remote.progress || {}).forEach((id) => {
        local.progress[id] = Math.max(local.progress[id] || 0, remote.progress[id] || 0);
      });
      Object.keys(remote.claimed || {}).forEach((id) => {
        if (!local.claimed[id]) local.claimed[id] = remote.claimed[id];
      });
      (remote.languages || []).forEach((lang) => { if (local.languages.indexOf(lang) < 0) local.languages.push(lang); });
    });
    a.stats.mission_days = a.missionDayKeys.length;
    a.stats.mission_weeks = a.missionWeekKeys.length;
    persist();
    return publicMe(a);
  }

  // ------------------------------------------------------------ routes
  const handlers = {
    "GET /health": () => ({
      status: "ok", achievements: D.achievementTotal, languages: D.languages.length,
      lessons: Object.keys(LESSON_INDEX).length, local: true, version: 2,
      missions: (D.missions || []).length,
    }),
    "GET /catalogue": () => {
      const a = account();
      return {
        languages: D.languages.map((l) => ({
          id: l.id, name: l.name, tagline: l.tagline, icon: l.icon, color: l.color,
          blurb: l.blurb, lessonCount: l.lessons.length,
          levels: Array.from(new Set(l.lessons.map((x) => x.level))).sort(),
        })),
        achievementTotal: D.achievementTotal,
        achievementCategories: D.achievementCategories,
        rank: rankPayload(a),
      };
    },
    "GET /me": () => {
      const a = requireAccount();
      checkDailyStreak(a);
      a.lastSeen = now();
      persist();
      return publicMe(a);
    },
    "POST /heartbeat": () => ({ online: true }),

    "POST /auth/register": async (b) => {
      const username = String(b.username || "").trim();
      const email = String(b.email || "").trim().toLowerCase();
      const password = String(b.password || "");
      if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) {
        throw httpError(400, "Usernames are 3-20 letters, numbers or underscores.");
      }
      if (password.length < 8) throw httpError(400, "Use a password with at least 8 characters.");
      if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
        throw httpError(400, "That email address does not look valid.");
      }
      if (findAccount(username) || (email && findAccount(email))) {
        throw httpError(409, "That username or email is already used on this device.");
      }
      if (Object.keys(S.accounts).length >= 8) {
        throw httpError(400, "This device already has the maximum number of profiles.");
      }
      const a = blankAccount(username, email);
      await setPassword(a, password);
      S.accounts[username.toLowerCase()] = a;
      S.session = username.toLowerCase();
      S.token = uid() + uid();
      persist();
      return { token: S.token, username, rank: rankPayload(a), me: publicMe(a) };
    },
    "POST /auth/login": async (b) => {
      const a = findAccount(b.username);
      if (!a) throw httpError(401, "No account matches that username.");
      if (!(await verifyPassword(a, b.password || ""))) {
        throw httpError(401, "Incorrect password.");
      }
      if (!a.hash) {
        await setPassword(a, b.password || "");
        a.legacy = false;
      }
      S.session = a.username.toLowerCase();
      S.token = uid() + uid();
      a.lastSeen = now();
      persist();
      return { token: S.token, username: a.username, rank: rankPayload(a), me: publicMe(a) };
    },
    "POST /auth/logout": () => {
      S.session = null;
      S.token = "";
      persist();
      return { ok: true };
    },
    "GET /accounts": () => ({
      accounts: Object.values(S.accounts).map((a) => ({
        username: a.username, pfp: a.profile.pfp, pfpColor: a.profile.pfpColor,
        lastSeen: a.lastSeen || a.createdAt, hasPassword: !!a.hash,
      })),
    }),
    "POST /auth/password": async (b) => {
      const a = requireAccount();
      if (!(await verifyPassword(a, b.current || ""))) throw httpError(401, "Current password is incorrect.");
      if (String(b.next || "").length < 8) throw httpError(400, "Use a password with at least 8 characters.");
      await setPassword(a, b.next);
      a.legacy = false;
      persist();
      return { ok: true };
    },

    "GET /onboarding": () => {
      const a = requireAccount();
      return a.onboarded ? Object.assign({ completed: true }, a.onboarding || {}) : { completed: false };
    },
    "POST /onboarding": (b) => {
      const a = requireAccount();
      a.onboarding = {
        goal: b.goal, experience: b.experience, languages: b.languages || [],
        hours: b.hours, motivation: b.motivation,
      };
      a.onboarded = true;
      if (!a.rank.calibration && a.rank.points === 0) {
        a.rank.points = b.experience === "professional" ? 450 : b.experience === "some" ? 150 : 0;
        a.rank.id = rankFor(a.rank.points).id;
      }
      let granted = 0;
      if (!a.stats.onboarded) {
        granted = 50;
        a.books += 50;
        a.xp += 30;
        bump(a, "books_earned", 50);
        bump(a, "xp", 30);
        a.stats.onboarded = 1;
      }
      const newly = evaluateAchievements(a);
      persist();
      return { ok: true, books: granted, xp: granted ? 30 : 0, newAchievements: newly, rank: rankPayload(a), me: publicMe(a) };
    },

    "GET /progress": () => {
      const a = requireAccount();
      return {
        progress: Object.values(a.progress),
        earned: Object.keys(a.achievements),
        stats: derivedStats(a),
        rank: rankPayload(a),
      };
    },
    "GET /achievements": () => {
      const a = requireAccount();
      return {
        total: D.achievementTotal,
        earned: Object.keys(a.achievements).length,
        categories: D.achievementCategories,
        achievements: D.achievements.map((ach) => Object.assign({}, ach, {
          earned: !!a.achievements[ach.id], earnedAt: a.achievements[ach.id] || null,
        })),
      };
    },
    "GET /shop": () => {
      const a = requireAccount();
      return {
        slots: D.slotNames,
        items: D.shop.items.map((i) => Object.assign({}, i, {
          owned: a.inventory.indexOf(i.id) >= 0 || i.price === 0,
          equipped: equippedFor(a)[i.slot] === i.id,
        })),
        grouped: D.shop.grouped, owned: a.inventory.slice(), equipped: equippedFor(a),
        books: a.books, superDayCost: D.config.superDayCost,
      };
    },
    "GET /leaderboard": () => {
      const a = requireAccount();
      const me = Object.assign(publicMe(a), { position: 0 });
      const all = SEED.map(seedUser).concat([me]);
      all.sort((x, y) => y.xp - x.xp);
      all.forEach((u, i) => { u.position = i + 1; });
      return { leaders: all.slice(0, 25) };
    },
    "GET /users": () => {
      const a = requireAccount();
      const users = SEED.filter((s) => s.username !== a.username).map((s) => {
        const u = seedUser(s);
        u.isFollowing = a.following.indexOf(s.username) >= 0;
        u.isFriend = a.friends.indexOf(s.username) >= 0;
        return u;
      });
      return { users };
    },
    "GET /feed": () => {
      const a = requireAccount();
      const mine = a.activity.map((x) => Object.assign({}, x, {
        username: a.username, pfp: a.profile.pfp,
      }));
      const seeded = SEED_ACTIVITY.map((s) => Object.assign({}, s, { created_at: now() - s.ago }));
      const all = mine.concat(seeded).sort((x, y) => y.created_at - x.created_at).slice(0, 40);
      return { feed: all };
    },

    "GET /missions": () => {
      const a = requireAccount();
      const payload = missionsPayload(a);
      return Object.assign(payload, { rank: rankPayload(a) });
    },
    "POST /missions/claim": (b) => {
      const a = requireAccount();
      return claimMission(a, String(b.id || ""));
    },
    "GET /rank": () => {
      const a = requireAccount();
      return Object.assign(rankPayload(a), { me: publicMe(a) });
    },
    "POST /rank/calibrate": (b) => {
      const a = requireAccount();
      const passed = Math.max(0, Math.min(3, Number(b.passed) || 0));
      let points = b.experience === "professional" ? 450 : b.experience === "some" ? 150 : 0;
      points += passed * 50;
      if (passed === 3) points += 50;
      a.rank.points = Math.max(a.rank.points || 0, points);
      a.rank.id = rankFor(a.rank.points).id;
      a.rank.calibration = { passed, total: 3, at: now(), experience: b.experience || "beginner" };
      const newly = evaluateAchievements(a);
      persist();
      return { rank: rankPayload(a), newAchievements: newly, me: publicMe(a) };
    },
    "POST /events": (b) => {
      const a = requireAccount();
      const kind = String(b.kind || "");
      const amount = Math.max(0, Number(b.amount) || 1);
      if (kind === "preview_run") { bump(a, "preview_runs", amount); bumpMission(a, "preview_runs", amount); }
      else if (kind === "mistake_fixed") { bump(a, "mistakes_fixed", amount); bumpMission(a, "mistakes_fixed", amount); }
      else if (kind === "line_passed") { bump(a, "lines_passed", amount); bumpMission(a, "lines_passed", amount); }
      else if (kind === "challenge_win") { bumpMission(a, "challenges_today", amount); }
      else if (kind === "lesson_minutes") { bumpMission(a, "minutes_week", amount); }
      else throw httpError(400, "Unknown event kind.");
      const newly = evaluateAchievements(a);
      persist();
      return { ok: true, newAchievements: newly, missions: missionsPayload(a), me: publicMe(a) };
    },
    "GET /sync/export": () => {
      const a = requireAccount();
      return { snapshot: snapshot(a) };
    },
    "POST /sync/import": (b) => {
      const a = requireAccount();
      return { me: mergeSnapshot(a, b.snapshot || b) };
    },
    "POST /sync": (b) => {
      const a = requireAccount();
      return { me: mergeSnapshot(a, b.snapshot || b) };
    },
  };

  // ------------------------------------------------------------ dynamic routes
  function dynamic(path, method, body) {
    let m;
    const a = account();

    if ((m = path.match(/^\/languages\/(.+)$/))) {
      const lang = LANG_INDEX[m[1]];
      if (!lang) throw httpError(404, "Unknown language");
      return lang;
    }
    if ((m = path.match(/^\/lessons\/(.+)$/))) {
      const lesson = LESSON_INDEX[m[1]];
      if (!lesson) throw httpError(404, "Unknown lesson");
      const data = JSON.parse(JSON.stringify(lesson));
      const p = a ? a.progress[lesson.id] : null;
      const superActive = a ? a.superUntil > now() : false;
      data.progress = p ? { status: p.status, bestScore: p.best_score } : null;
      data.superDay = superActive;
      if (superActive) data.superPlan = E.superdayPlan(lesson);
      return data;
    }
    if (method === "POST" && path === "/analyze") {
      const lesson = LESSON_INDEX[body.lesson_id];
      if (!lesson) throw httpError(404, "Unknown lesson");
      return E.grade(lesson, body.code || "");
    }
    if (method === "POST" && path === "/submit") return submitLesson(body, false);
    if (method === "POST" && path === "/challenge") return submitLesson(body, true);
    if (method === "POST" && path === "/quiz") {
      const a2 = requireAccount();
      const lesson = LESSON_INDEX[body.lesson_id];
      if (!lesson || !lesson.quiz) throw httpError(404, "No quiz for this lesson");
      const correct = body.option === lesson.quiz.answer;
      if (correct) { bump(a2, "quiz_correct", 1); a2.books += 5; a2.xp += 15; bump(a2, "books_earned", 5); bump(a2, "xp", 15); }
      const newly = evaluateAchievements(a2);
      persist();
      return { correct, answer: lesson.quiz.answer, explanation: lesson.quiz.explanation, newAchievements: newly };
    }
    if (method === "POST" && path === "/bot/help") {
      const a2 = requireAccount();
      const lesson = LESSON_INDEX[body.lesson_id];
      if (!lesson) throw httpError(404, "Unknown lesson");
      bump(a2, "bot_helps", 1);
      const newly = evaluateAchievements(a2);
      const reply = E.botExplain(lesson, body.code || "", body.question || "");
      reply.newAchievements = newly;
      persist();
      return reply;
    }
    if (method === "GET" && (m = path.match(/^\/bot\/walkthrough\/(.+)$/))) {
      const lesson = LESSON_INDEX[m[1]];
      if (!lesson) throw httpError(404, "Unknown lesson");
      return E.walkthrough(lesson);
    }
    if (method === "POST" && path === "/superday/buy") {
      const a2 = requireAccount();
      if (a2.superUntil > now()) return { active: true, until: a2.superUntil, message: "A Super Day is already running." };
      if (a2.books < D.config.superDayCost) throw httpError(400, "Super Days cost " + D.config.superDayCost + " Books.");
      a2.books -= D.config.superDayCost;
      bump(a2, "books_spent", D.config.superDayCost);
      bump(a2, "super_days", 1);
      a2.superUntil = now() + 86400;
      logActivity(a2, "superday", "activated a Super Day");
      const newly = evaluateAchievements(a2);
      persist();
      return { active: true, until: a2.superUntil, newAchievements: newly, me: publicMe(a2) };
    }
    if (method === "POST" && path === "/superday/log") {
      const a2 = requireAccount();
      bump(a2, "super_minutes", Number(body.minutes || 0));
      const newly = evaluateAchievements(a2);
      persist();
      return { newAchievements: newly };
    }
    if (method === "POST" && (m = path.match(/^\/shop\/buy\/(.+)$/))) {
      const a2 = requireAccount();
      const item = ITEM_INDEX[m[1]];
      if (!item) throw httpError(404, "Unknown item");
      if (a2.inventory.indexOf(item.id) >= 0 || item.price === 0) {
        if (a2.inventory.indexOf(item.id) < 0) a2.inventory.push(item.id);
        persist();
        return { owned: true, message: "Already yours.", me: publicMe(a2) };
      }
      if (a2.books < item.price) throw httpError(400, "Not enough Books.");
      a2.books -= item.price;
      bump(a2, "books_spent", item.price);
      a2.inventory.push(item.id);
      const newly = evaluateAchievements(a2);
      persist();
      return { owned: true, books: a2.books, newAchievements: newly, me: publicMe(a2) };
    }
    if (method === "POST" && (m = path.match(/^\/shop\/equip\/(.+)$/))) {
      const a2 = requireAccount();
      const item = ITEM_INDEX[m[1]];
      if (!item) throw httpError(404, "Unknown item");
      if (a2.inventory.indexOf(item.id) < 0 && item.price > 0) throw httpError(403, "You do not own this item.");
      a2.equipped[item.slot] = item.id;
      persist();
      return { equipped: { [item.slot]: item.id }, me: publicMe(a2) };
    }
    if (method === "POST" && (m = path.match(/^\/shop\/unequip\/(.+)$/))) {
      const a2 = requireAccount();
      delete a2.equipped[m[1]];
      persist();
      return { ok: true, me: publicMe(a2) };
    }
    if (method === "POST" && path === "/profile") {
      const a2 = requireAccount();
      if (body.pfp != null) {
        const pfpItem = ITEM_INDEX[body.pfp];
        if (pfpItem && pfpItem.price > 0 && a2.inventory.indexOf(body.pfp) < 0) {
          throw httpError(403, "You do not own that avatar.");
        }
        a2.profile.pfp = body.pfp;
      }
      if (body.pfp_color != null) a2.profile.pfpColor = body.pfp_color;
      if (body.bio != null) a2.profile.bio = String(body.bio).slice(0, 280);
      if (body.is_public != null) a2.profile.public = !!body.is_public;
      if (body.accent != null) a2.profile.accent = String(body.accent).slice(0, 24);
      if (body.banner != null) a2.profile.banner = String(body.banner).slice(0, 32);
      if (body.title != null) a2.profile.title = String(body.title).slice(0, 40);
      bump(a2, "profile_edits", 1);
      const newly = evaluateAchievements(a2);
      persist();
      return Object.assign(publicMe(a2), { newAchievements: newly });
    }
    if (method === "POST" && path === "/username") {
      const a2 = requireAccount();
      const name = String(body.username || "").trim();
      if (!/^[A-Za-z0-9_]{3,20}$/.test(name)) {
        throw httpError(400, "Usernames are 3-20 letters, numbers or underscores.");
      }
      const oldKey = a2.username.toLowerCase();
      const newKey = name.toLowerCase();
      if (newKey !== oldKey && S.accounts[newKey]) throw httpError(409, "That username is already taken on this device.");
      delete S.accounts[oldKey];
      a2.username = name;
      S.accounts[newKey] = a2;
      S.session = newKey;
      persist();
      return Object.assign(publicMe(a2), { token: S.token });
    }
    if (method === "POST" && (m = path.match(/^\/follow\/(.+)$/))) {
      const a2 = requireAccount();
      const name = decodeURIComponent(m[1]);
      const i = a2.following.indexOf(name);
      if (i >= 0) a2.following.splice(i, 1); else a2.following.push(name);
      const newly = evaluateAchievements(a2);
      persist();
      return { following: i < 0, newAchievements: newly, me: publicMe(a2) };
    }
    if (method === "POST" && (m = path.match(/^\/friends\/(.+)$/))) {
      const a2 = requireAccount();
      const name = decodeURIComponent(m[1]);
      const i = a2.friends.indexOf(name);
      if (i >= 0) a2.friends.splice(i, 1); else a2.friends.push(name);
      const newly = evaluateAchievements(a2);
      persist();
      return { friends: i < 0, newAchievements: newly, me: publicMe(a2) };
    }
    if (method === "GET" && (m = path.match(/^\/users\/(.+)$/))) {
      const name = decodeURIComponent(m[1]);
      const a2 = account();
      if (a2 && name === a2.username) {
        return Object.assign(publicMe(a2), {
          achievementList: Object.keys(a2.achievements)
            .map((id) => Object.assign({}, ACH_INDEX[id], { earnedAt: a2.achievements[id] }))
            .filter(Boolean),
          progress: Object.values(a2.progress),
          followers: 0,
          following: a2.following.length,
        });
      }
      const seed = SEED.find((s) => s.username === name);
      if (!seed) throw httpError(404, "User not found");
      const u = seedUser(seed);
      const sample = D.achievements.slice(0, Math.min(12, seed.achievements));
      return Object.assign(u, {
        achievementList: sample, progress: [],
        isFollowing: a2 ? a2.following.indexOf(name) >= 0 : false,
        isFriend: a2 ? a2.friends.indexOf(name) >= 0 : false,
        following: Math.round(seed.followers * 0.6),
      });
    }
    throw httpError(404, "Not found: " + method + " " + path);
  }

  // ------------------------------------------------------------ public API
  window.ChimLocal = {
    init() { load(); return true; },
    reset() { S = blank(); persist(); },
    hasAccount() { return !!S.session; },
    accounts() {
      return Object.values(S.accounts).map((a) => ({
        username: a.username, pfp: a.profile.pfp, pfpColor: a.profile.pfpColor,
        lastSeen: a.lastSeen || a.createdAt, hasPassword: !!a.hash,
      }));
    },
    dailyStreak() { return checkDailyStreak(requireAccount()); },
    exportSnapshot() { return snapshot(requireAccount()); },
    importSnapshot(snap) { return mergeSnapshot(requireAccount(), snap); },
    call(path, method, body) {
      const m = (method || "GET").toUpperCase();
      const key = m + " " + path;
      try {
        if (handlers[key]) return Promise.resolve(handlers[key](body || {}));
        return Promise.resolve(dynamic(path, m, body || {}));
      } catch (e) {
        return Promise.reject(e);
      }
    },
    isLocal: true,
  };
})();
