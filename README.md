# ChimCode

### Read three ideas. Then build something real.

ChimCode is a coding tutor that runs **offline first**. The web app is a static
site. A JavaScript backend implements the whole API in the browser and persists
to `localStorage`. A native Android app bundles the same frontend, so it works
with no network and no server. An optional Python/FastAPI service adds shared
cloud accounts and sync.

The teaching loop is build-first: at most three short concept cards, then code.
HTML/CSS and JavaScript render in a live sandboxed preview. Python runs in a
safe subset interpreter with a real console. Mochi, the 2D tutor, points at the
exact line that needs work. Lessons never show the answer or a quiz key.

## Quick start

### Just open the web app

```bash
cd frontend
python3 -m http.server 8080
# open http://localhost:8080
```

No build step. No npm install. No server required. Everything saves on the
device.

### Optional cloud server

```bash
./run.sh
# serves the app and the REST API on http://localhost:12000
```

Or deploy the included service somewhere permanent. See
[`docs/CLOUD.md`](docs/CLOUD.md) for Docker, Render and Fly instructions.

```bash
docker build -t chimcode .
docker run -p 8000:8000 \
  -e CHIMCODE_ENV=production \
  -e CHIMCODE_SECRET_KEY="$(python3 -c 'import secrets;print(secrets.token_urlsafe(48))')" \
  -v chimcode_data:/data \
  chimcode
```

### Android

```bash
cd android
./gradlew assembleDebug
# android/app/build/outputs/apk/debug/app-debug.apk
```

The Gradle `copyWebAssets` task bundles `frontend/` into the APK at build time.
The app loads `file:///android_asset/www/index.html`, uses edge-to-edge safe
areas, and bridges Mochi's voice to native Android `TextToSpeech`.

## What is different

- **A live result, not a wall of text.** HTML/CSS and JS run in a sandboxed
  iframe. Python prints into a console. The preview updates as you type.
- **Three ideas, then build.** Studio lessons cap the concept cards at three and
  spend the rest of the time on a real project.
- **Hidden checks.** The lesson never lists the quiz answer or the solution.
  Feedback names the missing requirement. The ghost hint appears only after a
  failed attempt.
- **A rank that moves on evidence.** Explorer → Apprentice → Builder →
  Engineer → Architect. Clean passes at or above your tier earn the most.
  Hints and retries reduce the value. Repeated failure below your tier triggers
  a recalibration.
- **Missions with teeth.** Daily, weekly and season goals such as two passes at
  your rank, a hint-free pass, five fixed mistakes, ten preview runs, five
  challenges, or a five-day streak. Nothing completes by opening the app.
- **Hard achievements.** 876 deterministic badges. Per-lesson aces, challenges,
  clean runs, flawless runs, language breadth, rank, missions and studio builds.
- **Real local accounts.** PBKDF2-SHA256 password hashes, multiple profiles per
  device, sign-in and sign-out. No email required.
- **A cloud you can actually run.** A production-ready FastAPI service with
  Docker/Render/Fly configs, persistent storage, JWT sessions, rate limiting,
  security headers and a merge-based sync API.
- **Mochi is a character.** A canvas-drawn head, visor, antenna, articulated
  arms and legs, a real thumbs-up, blinking, waving, thinking and celebration.
  The app icon is a full-body thumbs-up Mochi, drawn as SVG and rasterised.

## The learning model

Each studio lesson has:

1. Up to three concept cards.
2. A demonstration, separate from the solution.
3. A build brief with hidden checks.
4. A starter file that is real, editable code.
5. Progressive hints, a challenge mode, and a narrated walkthrough.

A pass is worth Books and XP once. Re-running a finished lesson is free practice
and pays nothing. A challenge must be a real attempt, not the starter or the
example.

### Tracks

- **Foundations** — structure, styling, first interactions.
- **Builder** — multi-part projects, state, async work.
- **Professional** — accessibility, architecture, production habits.

The path shown to a learner depends on their rank. The Library still exposes
every language and every drill.

## Studio projects

| Track | HTML/CSS | JavaScript | Python |
| --- | --- | --- | --- |
| Foundations | Profile card, responsive dashboard | Data list, event counter | Receipt printer, grade calculator |
| Builder | Glass stats panel, sticky nav, accessible form | Task state, loading state | Inventory report, pricing toolkit |
| Professional | Motion-safe loader, portfolio, theme tokens | Animated canvas, persistent app | Order analyser, account class |

Plus the drill library across Python, C++, JavaScript, TypeScript, Java, C#,
Go, Rust, SQL, Bash, Kotlin, Swift, R, PHP and Lua.

## Missions and rank

Missions rotate deterministically per day, week and season, so the client and
the server agree on the active set. Goals are measured against real work:
lesson passes, hint use, preview runs, mistakes fixed, lines passed, challenges,
streak, languages touched, and rank points.

Rank points come from `evidence_points()` in `server/app/rank.py` (mirrored in
`frontend/local.js`). A clean pass at or above your rank is worth full weight.
A challenge adds 35%. Below-rank work is discounted. The client also records a
small growth bonus when a failed attempt improves, and can recalibrate down
after sustained failure below the current tier.

## Accounts and sync

- Local accounts: PBKDF2-SHA256 with a random salt and 60,000 iterations. The
  pure-JS fallback runs on `file://` Android WebViews where `crypto.subtle` is
  unavailable.
- Server accounts: the same model, plus JWT sessions.
- Sync: `GET /api/sync/export` and `POST /api/sync`. Merges keep the best score,
  prefer challenged/completed status, union achievements and inventory, take
  max stats and rank points, and insert mission claims once.
- Cloud mode is explicit. If the server disappears, the app falls back to the
  offline account.

**The project does not host a 24/7 instance for you.** It ships the deployable
service and the one-command configs. `docs/CLOUD.md` explains the trade-offs.

## UI

Black, blue and white glass. Square rounded corners. Opaque fallback behind
`@supports not (backdrop-filter: blur(1px))` so old Android WebViews never turn
the panels into flat grey cards. Widgets for rank, missions, streak, weekly
activity, languages and achievements. Responsive from a 390 px phone to a
desktop. Safe-area padding for notches and gesture bars.

## Testing

```bash
node tools/test_local_backend.js   # offline accounts, rank, missions, grading, sync
python3 tools/test_content.py      # curriculum invariants and every solution
python3 tools/test_server.py       # real uvicorn process, HTTP flow
python3 tools/check_assets.py      # Android asset paths must be relative
```

The local suite covers every reference solution, the anti-farming rules, rank
evidence, mission claims, sync merges and multi-account sign-in. The server suite
starts a real uvicorn process on a temporary data directory.

## Project layout

```
frontend/
  app.js          boot, auth, setup, routing, HUD, Mochi dock
  views.js        dashboard, learn, studio, missions, achievements, shop, profile, cloud
  local.js        the whole offline API: accounts, rank, missions, sync
  api.js          local/cloud selection and cloud actions
  engine.js       grading, mistake detection, ghost text, coaching
  editor.js       code editor, markers, ghost text
  preview.js      sandboxed HTML/JS preview + console capture
  pysim.js        safe Python subset interpreter
  crypto.js       PBKDF2-SHA256 with a WebCrypto fast path
  bot.js          Mochi, the 2D character
  ui.js           toasts, modals, formatting, avatars, widgets
  icons.js        vector icon set (no emoji)
  styles.css      the design system
  data/chimdata.js generated content (do not edit by hand)
server/app/
  main.py         FastAPI routes, auth, rank, missions, sync
  curriculum/     lesson content, including studio_lessons
  achievements.py 876 deterministic badges
  missions.py     daily/weekly/season catalogue
  rank.py         rank ladder and evidence weights
  engine.py       Python grading engine
tools/
  export_static_data.py  regenerate chimdata.js
  test_local_backend.js  offline flow tests
  test_content.py        content invariants
  test_server.py         real HTTP tests
android/          native Android shell (Kotlin WebView + TTS bridge)
docs/             design, plan and cloud deployment
```

## Configuration

Server:

| Variable | Default | Meaning |
| --- | --- | --- |
| `CHIMCODE_ENV` | `development` | `production` requires a secret. |
| `CHIMCODE_SECRET_KEY` | random | JWT signing key. Required in production. |
| `CHIMCODE_DATA_DIR` | `server/data` | SQLite location. Mount a volume in production. |
| `CHIMCODE_ORIGINS` | `*` | CORS allow-list. |
| `CHIMCODE_JWT_HOURS` | `720` | Session lifetime. |
| `CHIMCODE_SUPERDAY_COST` | `250` | Books for a Super Day. |

Frontend: open the **Cloud** screen to set a server URL, test it, sign in and
sync. Nothing else is required.

## Content pipeline

`server/app/` is the single source of truth for lessons, achievements, missions,
rank and the shop. After changing content:

```bash
python3 tools/export_static_data.py
node tools/test_local_backend.js
python3 tools/test_content.py
```

The exporter writes `frontend/data/chimdata.js`, which the offline engine reads.
Never hand-edit that file.

## License

MIT. See `LICENSE`.
