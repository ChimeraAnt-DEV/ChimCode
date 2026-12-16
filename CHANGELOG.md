# Changelog

## 2.0.0 — 2026-12-16

ChimCode is no longer a read-a-card, answer-a-quiz shell. It is a build-first
coding tutor: three ideas at most, then a real project, with a live result and a
tutor that points at the exact line that needs work.

### Highlights

- Complete visual rebuild: black, blue and white glass, square rounded corners,
  widgets, responsive sidebar and bottom navigation, and an opaque fallback for
  Android WebViews that cannot blur.
- New gate and five-step setup, including a real three-task placement check.
- Real local accounts with PBKDF2-SHA256 passwords, multiple profiles per
  device, sign-out, password changes and profile customisation.
- 20 new studio builds (HTML/CSS, JavaScript, Python) with hidden checks,
  progressive hints, challenge mode and a live preview.
- HTML/CSS and JavaScript previews render in a sandboxed iframe; Python runs in
  a safe subset interpreter with a real console.
- Mochi is now a full 2D character with articulated limbs, expressions and a
  real thumbs-up. The app icon is full-body Mochi giving a thumbs-up.
- Smart rank: Explorer, Apprentice, Builder, Engineer, Architect, moved by
  evidence rather than time spent.
- Daily, weekly and season missions with measurable goals, plus 876 harder
  achievements.
- A deployable cloud service with accounts, rank, missions and merge-based sync,
  and an in-app Cloud screen to connect it.

### Added

- `server/app/curriculum/studio_*.py`: 20 build-first lessons across three
  tracks and three languages.
- `server/app/missions.py`: 15 mission templates, deterministic rotation.
- `server/app/rank.py`: five-rank ladder and evidence weights.
- `frontend/preview.js`: sandboxed HTML/CSS/JS preview with console capture and
  phone/tablet/full-width modes.
- `frontend/pysim.js`: safe Python subset interpreter for lesson output.
- `frontend/crypto.js`: PBKDF2-SHA256 with a WebCrypto fast path and a pure-JS
  fallback for `file://` Android WebViews.
- `frontend/views.js`, `frontend/ui.js`: dashboard, learn path, studio, missions,
  achievements, shop, community, profile and cloud views.
- Cloud API: `/api/missions`, `/api/missions/claim`, `/api/rank`,
  `/api/rank/calibrate`, `/api/events`, `/api/sync`, `/api/sync/export`,
  `/api/auth/password`.
- Mission, rank-event, mission-day, mission-week and mission-claim tables with
  idempotent SQLite migrations.
- Dockerfile, `.dockerignore`, `render.yaml`, `fly.toml`, `Procfile` and
  `docs/CLOUD.md`.
- `docs/DESIGN.md`, `docs/PLAN.md` and `docs/VERIFICATION.md`.
- `tools/test_content.py` and `tools/test_server.py`.

### Changed

- Curriculum source of truth now includes track, rank, preview type, teach
  cards, build brief and project metadata.
- Lessons no longer expose quiz questions or answer keys. Knowledge is checked
  by building.
- Achievements are harder: raised thresholds, removed participation badges, and
  new missions, rank and studio categories.
- `frontend/api.js` is local-first. A cloud server is used only when the learner
  explicitly connects one.
- The Android shell is edge-to-edge, feeds real insets into CSS, handles
  hardware back, and recovers from a WebView renderer crash.
- The app now targets version 2.0.0, versionCode 6.
- The PWA manifest uses relative asset paths and the new palette.

### Fixed

- CSS hex colours were being treated as Python comments during bracket
  analysis, which hid closing brackets in every gradient.
- Starter code was a placeholder instead of editable code.
- Cloud sign-in did not switch the main API session token.
- Any avatar could be set from the profile editor without owning it.
- Onboarding rewards could be claimed more than once.
- Resubmitting a finished lesson could downgrade `challenged` or `completed`
  status on the server.
- Leaderboard position overwrote the skill rank object.
- The profile HUD click fired twice.
- Stale web assets lingered in the APK after files were removed.
- The WebView was not explicitly allowed to read the bundled `file://` assets.
- A WebView renderer crash could abort the whole Android process.

### Verification

- `node tools/test_local_backend.js` — all local flow tests passed.
- `python3 tools/test_content.py` — all content tests passed.
- `python3 tools/test_server.py` — all real-HTTP server tests passed.
- `python3 tools/check_assets.py` — relative paths, no emoji icons, vector names.
- Browser walkthrough: sign-up, setup, placement, Python console, HTML preview,
  submission, rewards, mission claim, profile, shop, rank, cloud push/pull.
- Responsive checks at 390x844, 834x1112 and 1440x900.
- Android: builds, installs, launches as `topResumedActivity`, process stays
  alive on a Pixel 6 ATD profile.

### Known limitations

- The Pixel Tablet emulator could not complete in this test container. The
  default System UI ANRs under QEMU TCG; the ATD tablet profile exits during
  startup. The tablet layout was verified in Chromium at the Pixel Tablet
  viewport.
- The emulator's system WebView 113 renderer crashes under TCG even on a minimal
  page. Device screenshots are therefore black in that environment. This is a
  WebView/emulator limitation, not the app page.
- ChimCode does not host a 24/7 cloud instance for you. Deploy the included
  service to Docker, Render or Fly; the app connects to the URL you provide.
- The release APK is signed with a new release key. If an older ChimCode build
  was installed, uninstall it first; Android will reject an APK signed with a
  different key.
