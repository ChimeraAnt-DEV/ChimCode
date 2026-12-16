# AGENTS.md

Repository-specific knowledge for ChimCode.

## What this is
A coding tutor that runs **with no server at all**. The web app is a static site;
`frontend/local.js` implements the whole API in the browser and persists to
`localStorage`. An optional Python/FastAPI server in `server/` adds shared
accounts and cloud sync. A native Android app bundles the web app so it is
offline out of the box.

The teaching model is build-first: at most three concept cards, then a real
project with a live preview (HTML/CSS/JS) or console (Python), hidden checks,
progressive hints, a challenge, and Mochi pointing at the failing line.

## Run it
```bash
# No server (default): just serve the static frontend
cd frontend && python3 -m http.server 8080

# Optional server
./run.sh                       # creates venv, installs deps, serves on :12000

# Tests
node tools/test_local_backend.js
python3 tools/test_content.py
python3 tools/test_server.py
python3 tools/check_assets.py
```
Env knobs (server only): `CHIMCODE_ENV`, `CHIMCODE_SECRET_KEY`,
`CHIMCODE_DATA_DIR`, `CHIMCODE_ORIGINS`, `CHIMCODE_SUPERDAY_COST`,
`CHIMCODE_JWT_HOURS`, `HOST`, `PORT`.

## Key facts
- **No build step** for the frontend. Edit `frontend/*.js` / `styles.css` directly.
- **All asset paths in `index.html` must be relative.** The Android app loads from
  `file:///android_asset/www/`, where absolute paths resolve to `file:///engine.js`
  and silently fail. Check with `tools/check_assets.py`.
- **Never use emoji as UI icons or currency.** Use `window.icon(name, size)` from
  `frontend/icons.js`. Data emits icon *names*; `tools/export_static_data.py` and
  `Achievement.public()` map categories/slots/languages to vector names.
- **Single source of truth:** curriculum, achievements, missions, rank and shop
  live in `server/app/`. Run `python3 tools/export_static_data.py` after changing
  them; it regenerates `frontend/data/chimdata.js`. Never hand-edit that file.
- **Two engines that must stay in sync:** `server/app/engine.py` and
  `frontend/engine.js`. `tools/test_local_backend.js` and
  `tools/test_content.py` grade every reference solution. When you change
  grading or mistake detection, change both.
- **Comment syntax is language-aware.** CSS `#hex` must never be treated as a
  Python comment; the analyzers take the language and only mask the right
  comment style. This bug used to hide every closing bracket in gradients.
- **The starter is real code.** `CodeEditor` writes `opts.starter` into the
  textarea. Do not go back to a placeholder-only editor; learners must be able
  to edit the scaffold.
- **Lesson pages do not show quizzes or solutions.** Studio lessons have no
  quiz. The solution exists only for ghost/walkthrough after a failed attempt.
- **Local accounts are v2.** State key `chimcode_v2`, sessions in the same
  object. Passwords use `frontend/crypto.js` (WebCrypto when available, pure-JS
  PBKDF2 on `file://` Android WebViews). Migration from `chimcode_local_v1` is
  in `local.js`.
- **Rank and missions are evidence-based.** `server/app/rank.py` and
  `frontend/local.js` share the ladder and weights. Missions rotate
  deterministically from the day index; the client and server must agree.
- **Cloud is deployable, not hosted by us.** Dockerfile, `render.yaml`,
  `fly.toml`, `Procfile`, `docs/CLOUD.md`. `CHIMCODE_ENV=production` refuses to
  boot without `CHIMCODE_SECRET_KEY`.
- **App icons are vector.** `frontend/assets/icon/icon.svg` (+ foreground and
  background) are rasterised by `make_icons.py` and
  `android/tools/make_android_icons.py` using `rsvg-convert` (or a compatible
  shim). The icon is a full-body Mochi thumbs-up.
- **Mochi is a character.** `frontend/bot.js` draws a head, visor, antenna, ear
  pods, torso, articulated arms and legs, and a real thumbs-up. Keep the canvas
  renderer; do not regress to rectangles.
- **Glass needs an opaque fallback.** Some Android WebViews ignore
  `backdrop-filter`; `styles.css` has `@supports not` and a solid base colour.
- **Android is edge-to-edge.** `MainActivity` sets decor-fits-system-windows
  false, feeds real insets into `--safe-*`, and handles hardware back through
  `OnBackPressedDispatcher`.
- `frontend/api.js` is local-first. It only uses a cloud server when the learner
  explicitly connects one (or passes `?server=`). Do not auto-switch to a
  co-located server; local accounts must keep working.
- **876 achievements**: the catalogue is deterministic. If
  you change lesson counts or add languages, re-check the total stays > 700
  (and re-export).

## Layout
- `frontend/app.js` — boot, auth, setup/calibration, routing, HUD, Mochi dock
- `frontend/views.js` — dashboard, learn, studio, missions, achievements, shop,
  community, profile, cloud
- `frontend/local.js` — offline API: accounts, progress, rank, missions, sync
- `frontend/api.js` — local/cloud selection + explicit cloud actions
- `frontend/engine.js` — grading, mistake detection, ghost text, coaching
- `frontend/editor.js` — editor, markers, ghost text
- `frontend/preview.js` — sandboxed HTML/JS preview, console capture
- `frontend/pysim.js` — safe Python subset interpreter
- `frontend/crypto.js` — PBKDF2-SHA256 with a WebCrypto fast path
- `frontend/bot.js` — Mochi canvas character
- `frontend/ui.js` — toasts, modals, avatars, widgets
- `frontend/icons.js` — vector icon set
- `frontend/styles.css` — design system
- `frontend/data/chimdata.js` — generated content (do not edit by hand)
- `server/app/` — FastAPI routes, engine, rank, missions, content
- `server/app/curriculum/studio_*.py` — build-first studio lessons
- `tools/export_static_data.py` — content exporter
- `tools/test_local_backend.js` — headless offline tests
- `tools/test_content.py` — curriculum invariants + every solution
- `tools/test_server.py` — real uvicorn HTTP flow
- `android/` — native Android shell (Kotlin WebView + native TTS bridge)
- `docs/DESIGN.md`, `docs/PLAN.md`, `docs/CLOUD.md`

## Android
- The web app is copied into `android/app/src/main/assets/www` by a Gradle
  `Copy` task at build time (`copyWebAssets`), so the APK is fully offline.
- `MainActivity` loads `file:///android_asset/www/index.html` and injects a
  `window.mochiVoice` shim backed by Android `TextToSpeech` (via the `ChimVoice`
  JavaScript interface).
- The native ⚙ button opens an optional server override. The web app also has a
  Cloud screen; the native one is a fallback.
- Build with the committed Gradle wrapper; needs JDK 17+ and Android SDK 34.
  `android/local.properties` (`sdk.dir=...`) is gitignored.
- Release signing reads `CHIMCODE_KEYSTORE`, `CHIMCODE_KEYSTORE_PASSWORD`,
  `CHIMCODE_KEY_ALIAS`, `CHIMCODE_KEY_PASSWORD`; falls back to debug signing.
- Testing on a device: the Statica skill boots a headless emulator. Under TCG a
  cold boot can take 10–15 minutes. Start it detached with `setsid`, then poll
  `adb shell getprop sys.boot_completed`; do not run a blocking `up` under a
  short command timeout or the process group is killed.

## Environment note
The runtime may reset non-`/workspace` state between sessions. If `java` is
missing, install a portable JDK under `/workspace/.toolchain` (no sudo here).
For Android builds prefer `/workspace/.toolchain/android-sdk` so it survives
resets. `rsvg-convert` may be unavailable; a CairoSVG shim works for the icons.

## Conventions
- Lessons: add to the relevant `*_lessons.py`, then they appear via the registry.
  Each `Lesson` needs `checks` (`contains`/`regex`/`min_lines`/`balanced` from
  `curriculum/schema.py`). Studio lessons also need `teach` (<=3), `build`,
  `preview` (`html`/`js`/`console`), and optionally `preview_html`.
- Keep API responses camelCase for frontend fields, snake_case internally.
- Test with the full flow: register -> setup -> calibrate -> lesson -> preview ->
  mission claim -> profile -> cloud push/pull.

## Gotcha
A short-lived background server may still hold port 12000/12001 between runs.
Kill it with a targeted `pkill -f "uvicorn app.main"` before restarting.
