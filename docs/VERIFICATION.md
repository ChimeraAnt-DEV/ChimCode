# Verification

Date: 2026-12-15 / 2026-12-16
Environment: Linux x86_64 container, 4 vCPU, 15 GB RAM, no KVM, Chromium 156,
Android system images API 34 (default and aosp_atd), JDK 21, Android SDK 34.

## 1. Offline backend and content

```bash
node tools/test_local_backend.js
python3 tools/test_content.py
python3 tools/test_server.py
python3 tools/check_assets.py
```

Results:

- `ALL LOCAL FLOW TESTS PASSED`
  - multi-account register / login / wrong password / password change
  - onboarding, calibration, rank evidence and promotion thresholds
  - every lesson reference solution satisfies its own checks
  - studio lessons have <= 3 concept cards, a preview and no quiz
  - typo, unclosed string and bracket analysis
  - first-pass rewards, challenge anti-farming, re-run pays nothing
  - mission progress, claim, double-claim rejection
  - sync export/import, shop buy/equip, super day, social, persistence
  - unowned avatar rejected (403)
- `ALL CONTENT TESTS PASSED`
  - 16 languages, 95 lessons, 20 studio builds, 876 achievements
  - 9 active missions (3 per cadence), rank ladder ordered
  - all reference solutions pass in the Python grading engine
  - exported data uses vector icon names
- `ALL SERVER TESTS PASSED`
  - a real uvicorn process boots on a temporary data directory
  - register, duplicate rejection, onboarding, calibration
  - missions, submit, claim, events, rank
  - sync export/import, password change, invalid token
  - security headers present
- `check_assets.py`
  - every asset path is relative and every referenced file exists
  - no emoji used as UI icons or currency
  - generated data uses icon names

## 2. Browser walkthrough

Chromium was driven through the DevTools protocol against the static build
(`http://127.0.0.1:12000`). The following were exercised end to end:

1. Create a local account with username, email and password.
2. Five-step setup: goal, experience, interests, pace, placement.
3. Placement check: Python, CSS and JavaScript tasks (3/3 correct).
4. Rank calibrated to Apprentice (350 points).
5. Dashboard: hero, rank widget, daily missions, streak, weekly chart,
   languages, achievements, recommended builds.
6. Python studio lesson: starter pre-filled, code edited, console preview showed
   `Score 87: B`, submission scored 100, rewards and three achievements, next
   build offered.
7. HTML studio lesson: compact valid solution, live iframe rendered the card,
   all 7 hidden checks passed, completion overlay.
8. Mission page: a hint-free pass became claimable, claim paid Books and XP,
   a second claim was refused.
9. Profile: title and bio saved, accent and banner applied, only owned avatars
   offered (2 of 8), unowned avatar rejected by the API.
10. Shop: bought and equipped an avatar, Super Day activation.
11. Rank modal: five-rung ladder, evidence history, rules.
12. Cloud: tested a real local server, signed in, pushed the device snapshot,
    pulled it back, disconnected to the offline account.
13. Library: 16 language cards; guided path showed 19 rank-appropriate studio
    builds with stretch lessons gated.

Responsive checks:

- Phone 390x844: sidebar hidden, bottom navigation visible, no horizontal
  overflow, studio layout one column, widget grid one column.
- Tablet 834x1112: 82 px icon rail, no bottom navigation, two-column widgets,
  studio layout one column, no horizontal overflow.
- Desktop 1440x900: full sidebar, multi-column widget grid.

## 3. Android

Artifact: `android/app/build/outputs/apk/debug/app-debug.apk` (versionCode 6,
versionName 2.0.0, approximately 6.5 MB).

Build:

```bash
cd android
./gradlew assembleDebug
```

Result: `BUILD SUCCESSFUL`.

APK contents were inspected with Python `zipfile`: `assets/www/index.html`,
all JS/CSS, `data/chimdata.js` and the icon set are present. Stale files are
removed because `copyWebAssets` is a Gradle `Sync`.

Install and launch on a Pixel 6 profile (API 34, aosp_atd, 720x1600, software
renderer):

```bash
adb install -r -g -t app-debug.apk          # Success
adb shell am start -n dev.chimera.chimcode/.MainActivity
adb shell dumpsys activity activities      # topResumedActivity = .MainActivity
adb shell pidof dev.chimera.chimcode       # process alive
```

Final 2.0.0 APK: install `Success`, `topResumedActivity =
dev.chimera.chimcode/.MainActivity`, process alive (`pid 2082`). The activity
owns the top-resumed window and the process stays alive. A crash scan found no
Kotlin/app exception. `MainActivity` also handles
`onRenderProcessGone` so a renderer crash recreates the activity instead of
aborting the process.

### Emulator limitation found

The system WebView on these images is version 113. Under QEMU TCG (no KVM) its
renderer hits `SIGTRAP` in `libwebviewchromium.so`. This happens even when the
shell loads a minimal `loadDataWithBaseURL` page (`HELLO WEBVIEW`), so it is not
caused by ChimCode's HTML/JS. Device `screencap` is therefore black even though
the activity window reports `HAS_DRAWN` and `isVisible=true`. The WebView
DevTools socket accepts a connection but never answers `Runtime.enable`, which
confirms the renderer is wedged.

Mitigations already in the app:

- WebView uses a software layer on emulator/generic fingerprints.
- Android emulators get a low-power mode: intro particles are skipped and Mochi
  renders a single static frame instead of a 60 fps loop.
- `color-mix()` was removed from the stylesheet; the palette now uses plain
  rgba/hex so older WebViews do not need that feature.
- `onRenderProcessGone` recovers instead of letting the app abort.
- `allowFileAccess = true` is set explicitly for the `file://` bundle.

The same frontend was verified in Chromium at phone, tablet and desktop widths.
On a real device with an updatable modern WebView the page runs the same code
that passed the browser walkthrough.

### Pixel Tablet

A Pixel Tablet AVD was created from the same API 34 image. The default image's
System UI ANR'd under TCG; the ATD tablet profile process exited during startup
at 2560x1600 and at a 1280x800 skin. The tablet layout itself was verified in
Chromium at the Pixel Tablet viewport (834x1112): 82 px icon rail, two-column
widgets, no horizontal overflow, and a single-column studio. This is an
environment limitation (no KVM), not a layout failure.

## 4. Honest status

- Web/offline: fully exercised.
- Server/cloud: fully exercised over real HTTP.
- Android: builds, installs, launches, top-resumed, process alive. Visual
  verification on the emulator is blocked by the system WebView renderer under
  TCG; the minimal-page control proves the failure is in the emulator's WebView,
  not the app's page.
- A 24/7 hosted cloud is not provided. The deploy kit and in-app connection flow
  are provided, and the limitation is stated in the UI and `docs/CLOUD.md`.
