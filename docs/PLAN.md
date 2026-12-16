# ChimCode v2 — Implementation Plan

The design is in `docs/DESIGN.md`. This plan is ordered so each phase leaves the app
runnable and testable.

## Phase 1 — Content model

1. Extend `Lesson` with `track`, `rank`, `preview`, `teach`, `build`, `preview_html`,
   `project`, and `skills`. Keep `public()`/`full()` backward compatible.
2. Add `server/app/curriculum/studio_lessons.py`: eight HTML/CSS builds, six JavaScript
   builds, six Python builds. Three concept cards maximum; hidden checks; no quiz.
3. Add `server/app/missions.py`: deterministic daily/weekly/season mission definitions
   with metric, target, reward and difficulty.
4. Add `server/app/rank.py`: rank ladder, thresholds, evidence weights, promotion and
   demotion rules.
5. Raise achievement thresholds, remove participation badges, add mission/rank/studio
   categories; keep the catalogue above 700.
6. Update `tools/export_static_data.py` to emit missions and rank metadata, and to keep
   mapping data to vector icon names.
7. Add content tests: every studio lesson has a passing solution, at most three teach
   cards, a preview type, and no quiz.

## Phase 2 — Offline backend v2

1. Rewrite `frontend/local.js` around a versioned state (`chimcode_v2`) with:
   - multiple local accounts, PBKDF2 password hashes, sessions
   - progress, rank evidence, missions, achievements, inventory, equipped, profile
   - mission evaluation and claiming
   - rank evaluation and history
   - sync snapshot export/import
2. Keep the existing endpoint shapes and add `/missions`, `/missions/claim`,
   `/rank`, `/rank/calibrate`, `/sync`, `/accounts`.
3. Migrate any `chimcode_local_v1` account into the new store without losing progress.
4. Extend `tools/test_local_backend.js` for accounts, rank, missions, previews and sync.

## Phase 3 — Design system and shell

1. Rewrite `frontend/index.html` with the new shell: rail/sidebar, HUD widgets, bottom
   navigation on phones, gate, setup, and app regions.
2. Rewrite `frontend/styles.css`:
   - black/blue/white tokens, square rounded corners, layered glass
   - opaque fallback behind `@supports not (backdrop-filter: blur(1px))`
   - safe-area padding, reduced-motion support, focus-visible rings
   - widgets, cards, mission rows, studio layout, preview frame, profile editor
3. Extend `frontend/icons.js` with the new UI icons (home, compass, map, play, cloud,
   wifi, shield, palette, ruler, check-circle, arrow, etc.).
4. Update `frontend/intro.js` for the new mark and colour system.

## Phase 4 — Mochi and the app icon

1. Rewrite `frontend/bot.js` as a full character renderer with bezier geometry,
   gradients, articulated limbs, expressions, poses and a thumbs-up.
2. Add a large "Mochi stage" mode for lessons and a compact HUD mode.
3. Draw `frontend/assets/icon/icon.svg` (full body, thumbs-up), regenerate PNG sizes and
   Android mipmaps.
4. Verify the icon renders at 16–512 px and inside the adaptive icon safe zone.

## Phase 5 — Views and learning experience

1. Gate: polished create-account and sign-in, validation, password strength, local and
   cloud modes, demo account.
2. Setup: goal, experience, interests, pace, then optional three-step calibration.
3. Dashboard: continue card, rank widget, daily missions, streak/activity widget,
   language progress, weekly chart.
4. Learn: rank-aware tracks, language detail, prerequisite locks, recommended next.
5. Studio lesson: teach cards (max 3), demo, build brief, editor, live preview, hidden
   checks, hints, Mochi help, challenge, completion.
6. Missions, achievements, shop, profile, cloud settings and account switching.
7. Profile customisation: avatar character, colour, frame, banner, effect, bio, handle,
   public/private, accent theme.

## Phase 6 — Live preview and Python console

1. `frontend/preview.js`: sandboxed iframe, debounced render, console capture, error
   overlay, device widths, reset.
2. `frontend/pysim.js`: safe subset interpreter for the Python lessons (values, print,
   f-strings, arithmetic, comparisons, if/elif/else, for/range, while, functions,
   lists/dicts, len/str/int/float, string methods). Step limit and clear errors.
3. Wire preview to the editor and to the lesson checks.

## Phase 7 — Cloud

1. Add `/api/missions`, `/api/missions/claim`, `/api/rank`, `/api/sync` to the server.
2. Add new tables/columns with an idempotent migration.
3. Harden: production secret requirement, auth rate limit, security headers, CORS
   allow-list, request size cap.
4. Add `Dockerfile`, `.dockerignore`, `render.yaml`, `fly.toml`, `Procfile`, and
   `docs/CLOUD.md` with one-command deploy steps and the honest hosting limitation.
5. In-app Cloud screen: URL, test, sign in/register, push, pull, disconnect.

## Phase 8 — Android

1. Update `MainActivity` for edge-to-edge, system bar colours, back navigation and
   safe-area handling; keep the native TTS bridge and server override.
2. Update theme/colours to the new palette.
3. Build the APK with the Statica toolchain.
4. Verify on a Pixel phone profile and a Pixel Tablet profile: install, launch,
   screenshots, UI tree, no crash blocks, interaction through sign-up and a lesson.

## Phase 9 — Verification and documentation

1. `node tools/test_local_backend.js` and new tests for rank, missions, preview and
   Python simulation.
2. Python tests for the exporter, studio lessons and server sync.
3. Browser walkthrough of sign-up → setup → lesson → preview → mission claim → profile.
4. Android phone and tablet evidence.
5. Update `README.md` and `AGENTS.md`; remove stale claims and document the cloud
   deploy path.
