# ChimCode v2 — Product and Technical Design

Date: 2026-12-15
Status: implemented 2026-12-16

## Intent

ChimCode should feel like a real coding school in your pocket, not a shell around a
text box. The learner reads at most three short ideas, then builds something they can
see. Mochi coaches the build, points at the exact line that is wrong, and explains why.
Progress is earned through hard, specific work rather than tapping through lessons.

Audience: absolute beginners, people who know some code, and working professionals.
The same language track is taught at different depth for each group.

## Goals

- Teach by building. Every studio lesson: three concept cards at most, then code.
- Show real output. HTML/CSS and JavaScript run in a sandboxed live preview. Python
  prints into a safe console simulator.
- Never hand over the answer. Lessons do not display quiz questions or solutions;
  checks are hidden and feedback names the requirement, not the code.
- Adapt to the learner. A rank engine uses evidence (difficulty passed, hints, attempts,
  improvement after failure) to promote, hold, or demote the learner and to choose the
  next lessons.
- Make mastery hard. Missions and achievements require sustained, verifiable work.
- Real accounts. Password-hashed local accounts with multi-account support, plus real
  server accounts when a cloud instance is configured.
- Cloud that is actually deployable. A production-ready FastAPI service with Docker,
  persistent storage, health checks and a sync API. The app connects to any instance.
- Premium UI. Black, blue and white glassmorphic surfaces, square rounded corners,
  widgets, real profile customisation, and an opaque fallback so glass looks correct on
  every Android WebView.
- Offline first. The Android app must work with no network and no server.

## Non-goals

- Executing learner code on the server. Previews run client-side in a sandboxed iframe.
- Hosting a 24/7 cloud on the user's behalf. That needs an account, a payment method and
  a provider; this project ships the deployable service and one-command deploy configs.
- iOS. There is no Linux build path.
- Social feeds built on fake activity presented as real users. Seed profiles stay clearly
  labelled as demo data.

## Anti-goals

- Confetti for showing up. Rewards must correspond to work.
- Dumping the answer into the lesson text or a visible "quiz answer" list.
- Emoji as icons or currency.
- A glass UI that turns into flat grey cards when `backdrop-filter` is missing.

## Approaches considered

1. **Incremental patching.** Keep the existing 1,500-line view layer and add features.
   Lowest risk, but the information architecture is the problem: lessons are read-then-answer,
   the UI is a card grid, and Mochi is decorative. Rejected.
2. **Frontend rewrite with a stable API contract.** Replace the view layer, design system,
   curriculum and character; keep the backend path and offline storage. Chosen.
3. **Native Android rewrite.** Better platform feel, but throws away the offline web app,
   the optional server and the single content pipeline, and cannot be verified here.
   Rejected.

## Architecture

```
server/app/curriculum/*.py   content source of truth
        │  tools/export_static_data.py
        ▼
frontend/data/chimdata.js    generated, read by the offline engine
        │
frontend/*.js                no build step, relative asset paths
        │
        ├── ChimLocal           accounts, progress, missions, rank (localStorage)
        └── ChimAPI ── HTTP ──► FastAPI (optional cloud) + SQLite/Postgres volume
```

The frontend remains a static site. Android bundles `frontend/` into the APK. All asset
paths stay relative.

## Curriculum v2

A lesson is a **studio**: three concept cards, a demonstration, a build brief, a starter
file, hidden checks, progressive hints, a challenge, and an optional live preview.

- `track`: `foundations` | `builder` | `professional`
- `rank`: minimum rank that should see it in the main path
- `preview`: `html` | `js` | `console` | `none`
- `teach`: at most three items
- `build`: what to make, in one or two sentences
- `checks`: hidden; feedback says what is missing, never the exact code
- `solution`: used only by the ghost/walkthrough after a failed attempt, never shown
  in the lesson body

Existing drill lessons remain available in the library. The guided path is made of new
studio lessons: eight HTML/CSS builds, six JavaScript builds, six Python builds, plus
rank-appropriate drills. HTML/CSS lessons render in a device-framed preview; JavaScript
runs in the sandbox with a captured console; Python runs in a subset interpreter that
supports the constructs the lessons teach.

Lesson pages do not include the quick-check quiz. Knowledge checks are folded into the
build and the challenge, so the learner demonstrates understanding by making something
work.

## Rank engine

Ranks: Explorer, Apprentice, Builder, Engineer, Architect.

- Self-report sets the starting point: Beginner → Explorer, Some code → Apprentice,
  Professional → Engineer.
- Optional calibration: three short builds of increasing difficulty refine the start.
- Evidence events: lesson passes (weighted by difficulty), no-hint completions,
  challenge wins, failed attempts followed by improvement, and repeated failure on
  material below the learner's rank.
- Promotion requires both points and demonstrated accuracy at the next tier.
- Demotion is rare and requires sustained failure below rank plus inactivity; it is
  framed as "recalibrating", not punishment.
- The rank chooses the visible track and the recommended next lesson.

## Missions and achievements

- Daily (3), weekly (3) and season (3) missions with explicit, measurable goals such as
  "pass two Builder lessons with no hints", "fix five flagged mistakes", "build three
  live previews", "hold a five-day streak".
- Rewards: Books, XP and exclusive cosmetics. Claiming is explicit.
- Achievements keep the deterministic 700+ catalogue but thresholds are raised and
  participation badges are removed. New categories: missions, rank, studio builds,
  no-hint mastery, language breadth.

## Mochi

Mochi is drawn as a single 2D vector-style character on canvas: rounded head with a
visor, antenna, ear pods, torso with a glowing core, articulated arms and legs, and a
three-finger hand. Poses: idle, wave, thumbs-up, think, celebrate, sad. Idle motion is a
slow float with blinking and antenna sway. State changes are animated, not swapped
between rectangles. The renderer pauses off-screen and caps device pixel ratio.

The app icon is a full-body Mochi giving a thumbs-up, drawn as SVG and rasterised for
web and Android.

## Accounts and cloud

Local accounts use PBKDF2-SHA256 through WebCrypto, a random salt, and a session token.
Multiple accounts can exist on one device; sign-out returns to the gate.

The server is a real account service: password hashing, JWT sessions, rate limiting,
health checks, CORS allow-list, security headers, persistent SQLite (or a mounted
volume), and Docker/Render/Fly deploy files. `POST /api/sync` merges an offline
snapshot into the account (max scores, union of achievements and inventory, latest
profile). The app exposes a Cloud screen where the learner pastes their instance URL,
tests it, signs in, and syncs.

What cannot be delivered here: a running 24/7 instance. No provider account or
credentials exist in this environment, and a process started here would not survive.
The deploy kit is the honest maximum, and the UI says so.

## Android

- Edge-to-edge, black system bars, safe-area padding, hardware back support.
- CSS glass uses `backdrop-filter` with `-webkit-` prefix and an opaque gradient fallback
  behind `@supports not`.
- Bundled assets, no network required; server override remains optional.
- Verified on a Pixel phone profile and a Pixel Tablet profile with Statica.

## Verification

- Node tests for accounts, rank, missions, previews and the local API.
- Python tests for the server sync and content export.
- Browser walkthrough of the web app.
- APK build, install, launch, screenshots, UI tree and crash scan on phone and tablet.
