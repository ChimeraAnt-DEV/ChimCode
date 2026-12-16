// Headless test of the offline backend (no browser, no server).
// Covers accounts, rank evidence, missions, studio content, grading,
// anti-farming rules, shop, sync and persistence.
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const FE = path.join(__dirname, "..", "frontend");
const store = {};
const sandbox = {
  console,
  window: {},
  localStorage: {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
  },
  fetch: () => Promise.reject(new Error("no network in local test")),
  setTimeout, clearTimeout, Promise, Date, Math, JSON, Object, Array, Set, RegExp, Number, String,
  URLSearchParams, TextEncoder, TextDecoder,
  crypto: require("crypto").webcrypto,
  location: { search: "" },
};
sandbox.window = sandbox;
sandbox.self = sandbox;
vm.createContext(sandbox);

for (const f of ["data/chimdata.js", "engine.js", "crypto.js", "local.js", "api.js"]) {
  vm.runInContext(fs.readFileSync(path.join(FE, f), "utf8"), sandbox, { filename: f });
}

const API = sandbox.ChimAPI;
const L = sandbox.ChimLocal;
const D = sandbox.CHIMDATA;
const call = (p, m, b) => L.call(p, m || "GET", b);

(async () => {
  let failures = 0;
  const check = (name, cond, extra) => {
    if (!cond) { failures += 1; console.log("FAIL", name, extra || ""); }
    else console.log("ok  ", name);
  };

  await API.boot();
  check("API picks local mode", API.mode === "local");
  const health = await call("/health");
  check("health reports v2 + 700 achievements", health.local === true && health.achievements > 700 && health.version === 2,
    JSON.stringify(health));
  check("missions catalogue present", (D.missions || []).length >= 12);

  const cat = await call("/catalogue");
  check("catalogue 16+ languages", cat.languages.length >= 16);

  // ---- every lesson still ships a working reference solution ----
  let badSolutions = 0;
  let missingSolutions = 0;
  let studioBad = 0;
  for (const lang of cat.languages.map((l) => l.id)) {
    const full = await call("/languages/" + lang);
    for (const lesson of full.lessons) {
      if (!lesson.solution) { missingSolutions += 1; continue; }
      const g = await call("/analyze", "POST", { lesson_id: lesson.id, code: lesson.solution });
      if (!g.passed) badSolutions += 1;
      if (lesson.id.startsWith("studio-")) {
        if ((lesson.teach || []).length > 3) studioBad += 1;
        if (!lesson.preview || lesson.preview === "none") studioBad += 1;
        if (lesson.quiz) studioBad += 1;
      }
    }
  }
  check("every lesson has a solution", missingSolutions === 0, missingSolutions + " missing");
  check("every solution satisfies its checks", badSolutions === 0, badSolutions + " invalid");
  check("studio lessons teach <=3 ideas, have a preview, no quiz", studioBad === 0, studioBad + " invalid");

  // ---- accounts ----
  let failedBefore = false;
  try { await call("/me"); } catch (e) { failedBefore = true; }
  check("no account before register", failedBefore);

  const reg = await call("/auth/register", "POST", { username: "tester", email: "t@e.com", password: "password123" });
  check("register returns a session token", !!reg.token && reg.token !== "local");
  let me = await call("/me");
  check("me after register", me.username === "tester" && me.books === 120, JSON.stringify({ u: me.username, b: me.books }));
  check("account has a password hash", me.hasPassword === true);
  check("starter cosmetics", (await call("/shop")).owned.length >= 6);

  const badLogin = await call("/auth/login", "POST", { username: "tester", password: "wrong" }).then(() => null).catch((e) => e);
  check("wrong password rejected", !!badLogin && badLogin.status === 401);
  const goodLogin = await call("/auth/login", "POST", { username: "tester", password: "password123" });
  check("correct password signs in", goodLogin.username === "tester");

  // ---- onboarding + placement ----
  const ob = await call("/onboarding", "POST", {
    goal: "Websites & interfaces", experience: "some", languages: ["htmlcss", "python"],
    hours: "30 minutes", motivation: "build",
  });
  check("onboarding completes", (await call("/onboarding")).completed === true);
  check("onboarding grants books once", ob.books === 50);
  check("self-report sets Apprentice", ob.rank.rank.name === "Apprentice" && ob.rank.points === 150, JSON.stringify(ob.rank));
  const obAgain = await call("/onboarding", "POST", {
    goal: "Websites & interfaces", experience: "some", languages: ["htmlcss"], hours: "30 minutes", motivation: "build",
  });
  check("onboarding cannot be farmed", obAgain.books === 0);
  const cal = await call("/rank/calibrate", "POST", { passed: 3, total: 3, experience: "some" });
  check("calibration raises the rank", cal.rank.points === 350 && cal.rank.rank.name === "Apprentice", JSON.stringify(cal.rank));

  // ---- grading + typo detection ----
  const bad = await call("/analyze", "POST", { lesson_id: "py-hello", code: 'prnt("hi' });
  const codes = bad.issues.map((i) => i.code);
  check("analyze finds typo", codes.includes("typo"));
  check("analyze finds unclosed string", codes.includes("unclosed-string"));
  check("analyze finds unclosed bracket", codes.includes("unclosed-bracket"));

  const good = await call("/submit", "POST", { lesson_id: "py-hello", code: 'print("Hello, ChimCode!")' });
  check("submit passes", good.passed === true && good.score === 100, JSON.stringify({ p: good.passed, s: good.score }));
  check("submit awards rewards", good.rewards.books === 26 && good.rewards.xp === 80, JSON.stringify(good.rewards));
  check("submit awards rank evidence", good.rank.points > 350, JSON.stringify(good.rank));
  check("submit unlocked achievements", good.rewards.newAchievements.length > 0, good.rewards.newAchievements.length);

  const ghost = await call("/analyze", "POST", { lesson_id: "py-hello", code: 'print("wrong")' });
  check("ghost text produced", !!ghost.ghost && !!ghost.ghost.text, JSON.stringify(ghost.ghost));

  // ---- anti-farming ----
  const l1 = await call("/lessons/py-hello");
  const beforeExploit = (await call("/me")).books;
  const refused = await call("/challenge", "POST", { lesson_id: "py-hello", code: l1.challengeStarter });
  check("challenge rejects unchanged starter", refused.rewards.needsChange === true && refused.rewards.books === 0,
    JSON.stringify(refused.rewards));
  const realSolution = '# add a second line\nprint("Hello, ChimCode!")\nprint("Tester")';
  const firstChallenge = await call("/challenge", "POST", { lesson_id: "py-hello", code: realSolution });
  const afterFirst = (await call("/me")).books;
  check("challenge pays on first real solve", firstChallenge.rewards.books === 45 && afterFirst >= beforeExploit + 45,
    `reward ${firstChallenge.rewards.books}, books ${beforeExploit} -> ${afterFirst}`);
  let farmed = 0;
  for (let i = 0; i < 5; i += 1) {
    const again = await call("/challenge", "POST", { lesson_id: "py-hello", code: realSolution });
    farmed += again.rewards.books;
  }
  check("challenge cannot be farmed", farmed === 0, `farmed ${farmed}`);
  const beforeRepeat = (await call("/me")).books;
  const repeat = await call("/submit", "POST", { lesson_id: "py-hello", code: 'print("Hello, ChimCode!")' });
  check("completed lesson re-run pays nothing", repeat.rewards.books === 0 && (await call("/me")).books === beforeRepeat);

  // ---- studio builds + missions ----
  const studio = await call("/lessons/studio-html-card");
  check("studio lesson has 3 concept cards", (studio.teach || []).length === 3);
  check("studio lesson has no quiz", !studio.quiz);
  const studioSubmit = await call("/submit", "POST", { lesson_id: "studio-html-card", code: studio.solution });
  check("studio build passes", studioSubmit.passed === true);
  const missions = await call("/missions");
  check("nine active missions", (missions.missions || []).length === 9, (missions.missions || []).length);
  check("missions track real progress", missions.missions.some((m) => m.progress > 0));
  const claimable = missions.missions.find((m) => m.complete && !m.claimed);
  check("a mission is claimable after real work", !!claimable, JSON.stringify(missions.missions.map((m) => [m.id, m.progress])));
  if (claimable) {
    const claim = await call("/missions/claim", "POST", { id: claimable.id });
    check("mission claim pays", claim.claimed === true && claim.books > 0);
    const again = await call("/missions/claim", "POST", { id: claimable.id }).then(() => null).catch((e) => e);
    check("mission cannot be claimed twice", !!again && again.status === 409);
  }

  // ---- events feed missions ----
  for (let i = 0; i < 12; i += 1) await call("/events", "POST", { kind: "preview_run", amount: 1 });
  const afterEvents = await call("/missions");
  check("preview events update missions", afterEvents.missions.some((m) => m.metric === "preview_runs" && m.progress > 0) ||
    afterEvents.missions.every((m) => m.metric !== "preview_runs"));

  // ---- rank ladder ----
  const rank = await call("/rank");
  check("rank endpoint has the ladder", (rank.ranks || []).length === 5 && rank.points > 0);
  check("rank history records evidence", (rank.history || []).length > 0);

  // ---- sync ----
  const snap = L.exportSnapshot();
  check("snapshot has progress", !!snap.progress["py-hello"]);
  const booksBefore = (await call("/me")).books;
  snap.books = booksBefore + 25;
  const imported = L.importSnapshot(snap);
  check("sync import merges progress", imported.username === "tester");
  check("sync import raises books", (await call("/me")).books >= booksBefore + 25);

  // ---- shop ----
  const shop0 = await call("/shop");
  const buy = await call("/shop/buy/ava-neon", "POST");
  check("buy cosmetic", buy.owned === true && typeof buy.books === "number");
  const eq = await call("/shop/equip/ava-neon", "POST");
  check("equip cosmetic", eq.equipped.avatar === "ava-neon");
  me = await call("/me");
  check("avatar equipped shows in profile", me.equipped.avatar === "ava-neon");

  // ---- super day ----
  for (const id of ["py-variables", "py-strings", "py-conditionals", "py-loops", "py-functions", "py-collections", "py-errors", "py-files", "py-classes", "py-modules"]) {
    const ls = await call("/lessons/" + id);
    await call("/submit", "POST", { lesson_id: id, code: ls.solution });
  }
  const rich = await call("/me");
  const sd = await call("/superday/buy", "POST");
  check("superday activates when affordable", sd.active === true, "books=" + rich.books);
  const lessonSD = await call("/lessons/py-bots");
  check("superplan available", !!lessonSD.superPlan && lessonSD.superPlan.variations.length === 5);

  // ---- profile ----
  const denied = await call("/profile", "POST", { pfp: "ava-flame" }).then(() => null).catch((e) => e);
  check("unowned avatar rejected", !!denied && denied.status === 403);
  const prof = await call("/profile", "POST", { bio: "hi", is_public: true, pfp: "ava-neon", accent: "cyan", banner: "aurora", title: "Builder" });
  check("profile updates", prof.bio === "hi" && prof.pfp === "ava-neon" && prof.accent === "cyan" && prof.title === "Builder");
  const un = await call("/username", "POST", { username: "tester2" });
  check("username changes", un.username === "tester2");
  const badUn = await call("/username", "POST", { username: "x" }).then(() => null).catch((e) => e);
  check("username validation", !!badUn && badUn.status === 400);

  // ---- second account + switching ----
  const reg2 = await call("/auth/register", "POST", { username: "second", email: "second@example.com", password: "password456" });
  check("second account registers", reg2.username === "second");
  check("two local accounts", L.accounts().length === 2);
  const login1 = await call("/auth/login", "POST", { username: "tester2", password: "password123" });
  check("can switch back to first account", login1.username === "tester2");
  const pw = await call("/auth/password", "POST", { current: "password123", next: "newpassword123" });
  check("password changes", pw.ok === true);
  const oldPw = await call("/auth/login", "POST", { username: "tester2", password: "password123" }).then(() => null).catch((e) => e);
  check("old password rejected", !!oldPw && oldPw.status === 401);
  const newPw = await call("/auth/login", "POST", { username: "tester2", password: "newpassword123" });
  check("new password works", newPw.username === "tester2");

  // ---- social ----
  const users = await call("/users");
  check("seeded community present", users.users.length >= 8);
  const f1 = await call("/follow/nova_dev", "POST");
  check("follow toggles on", f1.following === true);
  const fr1 = await call("/friends/nova_dev", "POST");
  check("friend toggles on", fr1.friends === true);
  const seeded = await call("/users/nova_dev");
  check("seeded profile viewable", seeded.username === "nova_dev" && seeded.achievementList.length > 0);
  const board = await call("/leaderboard");
  check("leaderboard ranks", board.leaders.length > 0 && board.leaders[0].position === 1);
  const feed = await call("/feed");
  check("feed has items", feed.feed.length > 0);

  // ---- achievements ----
  const ach = await call("/achievements");
  check("achievements 700+ total", ach.total > 700);
  check("achievements earned count", ach.earned > 0, ach.earned);
  check("new categories present", ach.categories.some((c) => c.id === "missions") && ach.categories.some((c) => c.id === "rank"));

  // ---- persistence + logout ----
  const saved = JSON.parse(store["chimcode_v2"]);
  check("persisted to v2 storage", !!saved.accounts && saved.accounts.tester2);
  check("progress persisted", Object.keys(saved.accounts.tester2.progress).length >= 6,
    Object.keys(saved.accounts.tester2.progress).length);
  await call("/auth/logout", "POST");
  const loggedOut = await call("/me").then(() => null).catch((e) => e);
  check("logout clears the session", !!loggedOut && loggedOut.status === 401);

  console.log(failures ? `\n${failures} FAILURE(S)` : "\nALL LOCAL FLOW TESTS PASSED");
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error("crash", e); process.exit(1); });
