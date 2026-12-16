"""HTML/CSS studio builds with a live preview."""
from __future__ import annotations

from .schema import Lesson, contains, regex
from .studio_common import HTML_BLANK, HTML_STARTER, lesson as _l

LESSONS: list[Lesson] = [
    _l(
        id="studio-html-card",
        title="Build a profile card",
        concept="Semantic HTML, classes, box model",
        level="beginner",
        track="foundations",
        rank="explorer",
        preview="html",
        minutes=12,
        project="Profile card",
        skills=["html", "css", "layout"],
        teach=[
            "HTML describes meaning. Use <article> for a self-contained card, <h1> for its title, and <p> for the bio.",
            "A class lets CSS target many elements. Add class=\"card\" to the article, then write .card { } in the style block.",
            "The box model is content, padding, border, then margin. Padding gives text room to breathe.",
        ],
        example='<article class="card">\n  <h1>Ada</h1>\n  <p>I build tools.</p>\n</article>',
        build="Build a profile card with an avatar block, a name, a role, and a short bio. Give the card rounded corners, padding, and a soft blue glow.",
        starter=HTML_STARTER,
        checks=[
            regex(r'class=["\'][^"\']*\bcard\b', "Give the card element a class named card."),
            contains("<h1", "Add an h1 with the person's name."),
            contains("<p", "Add a paragraph for the bio."),
            regex(r"border-radius\s*:", "Round the corners with border-radius."),
            regex(r"padding\s*:", "Give the card padding so the text is not cramped."),
            regex(r"box-shadow\s*:", "Add a soft box-shadow glow."),
            regex(r"<style[\s\S]*?\{[\s\S]*?\}", "Add a real style block with at least one rule."),
        ],
        hints=[
            "Start with the markup: article.card containing an avatar div, h1, role div, and p.",
            "In CSS, try background: linear-gradient(...), border: 1px solid rgba(...), and box-shadow with two layers.",
            "A radius around 18px and padding around 28px reads as a premium card.",
        ],
        challenge="Close the notes and rebuild the same card from a blank file.",
        challenge_starter=HTML_BLANK,
        solution="""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <style>
    body {
      margin: 0;
      min-height: 100vh;
      display: grid;
      place-items: center;
      background: radial-gradient(circle at 30% 20%, #10224a, #05070d 70%);
      font-family: system-ui, sans-serif;
      color: #eaf2ff;
    }
    .card {
      width: min(360px, 90vw);
      padding: 28px;
      border-radius: 18px;
      background: linear-gradient(160deg, rgba(24, 44, 84, .9), rgba(8, 14, 28, .92));
      border: 1px solid rgba(120, 170, 255, .25);
      box-shadow: 0 24px 60px rgba(0, 0, 0, .55), 0 0 40px rgba(47, 123, 255, .18);
      text-align: center;
    }
    .avatar {
      width: 84px;
      height: 84px;
      margin: 0 auto 16px;
      border-radius: 24px;
      background: linear-gradient(135deg, #2f7bff, #4fd8ff);
    }
    h1 { font-size: 24px; margin: 0 0 4px; }
    .role { color: #4fd8ff; font-size: 13px; letter-spacing: .08em; text-transform: uppercase; }
    p { color: #9fb3d9; line-height: 1.6; }
  </style>
</head>
<body>
  <article class="card">
    <div class="avatar" aria-hidden="true"></div>
    <h1>Ada Lovelace</h1>
    <div class="role">Systems thinker</div>
    <p>I build small tools that make hard ideas easier to see.</p>
  </article>
</body>
</html>""",
        tags=["studio", "html", "css"],
    ),
    _l(
        id="studio-html-grid",
        title="Build a responsive dashboard",
        concept="CSS grid, gap, media queries",
        level="beginner",
        track="foundations",
        rank="apprentice",
        preview="html",
        minutes=14,
        project="Responsive dashboard",
        skills=["css", "grid", "responsive"],
        teach=[
            "display: grid turns a container into rows and columns. grid-template-columns: 1fr 1fr makes two equal columns.",
            "gap sets the space between grid items, so you do not need margins on every panel.",
            "A media query applies CSS only when a condition is true. max-width: 700px is the usual phone breakpoint.",
        ],
        example=".dashboard { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; }",
        build="Build a two-panel dashboard that becomes one column below 700px. Use CSS grid, a gap, and rounded panels.",
        starter=HTML_STARTER,
        checks=[
            regex(r"display\s*:\s*grid", "Use display: grid on the dashboard."),
            regex(r"grid-template-columns\s*:", "Define the columns with grid-template-columns."),
            regex(r"gap\s*:", "Use gap for spacing between panels."),
            contains("@media", "Add a media query."),
            regex(r"max-width\s*:\s*700px", "Stack the panels below 700px."),
            contains("1fr", "Use fractional columns so the layout can flex."),
        ],
        hints=[
            "Wrap two <section class=\"panel\"> elements in <main class=\"dashboard\">.",
            "Set .dashboard to display: grid and grid-template-columns: 1fr 1fr.",
            "Inside @media (max-width: 700px), set grid-template-columns: 1fr.",
        ],
        challenge="Rebuild the dashboard from memory, then add a third panel that also stacks on phones.",
        challenge_starter=HTML_BLANK,
        solution="""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; padding: 24px; background: #05070d; color: #eaf2ff; font-family: system-ui, sans-serif; }
    .dashboard { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; }
    .panel { padding: 20px; border-radius: 16px; background: #0d1729; border: 1px solid #1d3357; }
    h2 { margin: 0 0 8px; font-size: 18px; }
    p { margin: 0; color: #9fb3d9; line-height: 1.5; }
    @media (max-width: 700px) {
      .dashboard { grid-template-columns: 1fr; }
    }
  </style>
</head>
<body>
  <main class="dashboard">
    <section class="panel"><h2>Progress</h2><p>Three lessons finished this week.</p></section>
    <section class="panel"><h2>Next up</h2><p>Build a responsive pricing table.</p></section>
  </main>
</body>
</html>""",
        tags=["studio", "css", "grid"],
    ),
    _l(
        id="studio-html-glass",
        title="Build a glass stats panel",
        concept="Glassmorphism, backdrop-filter, graceful fallback",
        level="intermediate",
        track="builder",
        rank="builder",
        preview="html",
        minutes=18,
        project="Glass stats panel",
        skills=["css", "glass", "compatibility"],
        teach=[
            "Glass needs three layers: a translucent background, a blurred backdrop, and a thin bright border.",
            "backdrop-filter: blur(18px) is the blur. Some Android WebViews ignore it, so always provide a solid fallback.",
            "@supports not (backdrop-filter: blur(1px)) lets you style only the browsers that cannot blur.",
        ],
        example=".glass { background: rgba(14, 26, 48, .7); backdrop-filter: blur(18px); border-radius: 18px; }",
        build="Build a stats panel with three numbers. It must use backdrop-filter, a translucent background, a glow, and an opaque fallback for browsers without backdrop-filter.",
        starter=HTML_STARTER,
        checks=[
            contains("backdrop-filter", "Use backdrop-filter for the glass blur."),
            contains("@supports not", "Add an @supports not fallback."),
            contains("rgba(", "Use a translucent rgba background."),
            regex(r"border-radius\s*:", "Round the panel corners."),
            regex(r"box-shadow\s*:", "Add a glow with box-shadow."),
            contains("linear-gradient", "Use a gradient to give the glass depth."),
        ],
        hints=[
            "Create a .glass panel and a .stat row inside it.",
            "Use background: linear-gradient(160deg, rgba(...), rgba(...)) plus backdrop-filter: blur(18px) saturate(140%).",
            "In the @supports block, set background to a solid dark colour so the panel stays readable.",
        ],
        challenge="Rebuild the panel from memory and make the fallback look intentional, not broken.",
        challenge_starter=HTML_BLANK,
        solution="""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <style>
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: radial-gradient(circle at 20% 10%, #123, #05070d 70%); font-family: system-ui, sans-serif; color: #eaf2ff; }
    .glass {
      width: min(420px, 90vw);
      padding: 26px;
      border-radius: 18px;
      border: 1px solid rgba(120, 170, 255, .28);
      background: linear-gradient(160deg, rgba(28, 52, 96, .72), rgba(8, 14, 28, .78));
      backdrop-filter: blur(18px) saturate(140%);
      -webkit-backdrop-filter: blur(18px) saturate(140%);
      box-shadow: 0 24px 60px rgba(0, 0, 0, .5), 0 0 40px rgba(47, 123, 255, .2);
    }
    @supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
      .glass { background: #0c1628; }
    }
    .stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; text-align: center; }
    strong { display: block; font-size: 26px; color: #4fd8ff; }
    span { color: #9fb3d9; font-size: 12px; letter-spacing: .08em; text-transform: uppercase; }
  </style>
</head>
<body>
  <section class="glass">
    <div class="stats">
      <div><strong>12</strong><span>Lessons</span></div>
      <div><strong>4</strong><span>Projects</span></div>
      <div><strong>7</strong><span>Streak</span></div>
    </div>
  </section>
</body>
</html>""",
        tags=["studio", "css", "glass"],
    ),
    _l(
        id="studio-html-nav",
        title="Build a sticky navigation bar",
        concept="Sticky positioning, flexbox, interaction states",
        level="intermediate",
        track="builder",
        rank="builder",
        preview="html",
        minutes=16,
        project="Sticky navigation",
        skills=["css", "flexbox", "accessibility"],
        teach=[
            "position: sticky keeps an element in flow until it reaches an offset, then pins it.",
            "Flexbox aligns a row: display: flex with justify-content: space-between pushes the logo and actions apart.",
            "Every clickable control needs a visible :focus-visible state, not just :hover.",
        ],
        example=".topbar { position: sticky; top: 0; display: flex; justify-content: space-between; }",
        build="Build a sticky top bar with a logo, three links, and a call-to-action button. Add hover and focus-visible states.",
        starter=HTML_STARTER,
        checks=[
            contains("<nav", "Use a nav element."),
            contains("position: sticky", "Make the bar sticky."),
            contains(":hover", "Add a hover state."),
            contains(":focus-visible", "Add a keyboard focus state."),
            contains("<button", "Include a real button, not a div."),
            regex(r"gap\s*:", "Use gap to space the navigation items."),
        ],
        hints=[
            "Wrap the nav in a header.topbar and give it position: sticky; top: 0.",
            "Use display: flex; align-items: center; gap: 18px on the nav.",
            "Add a:focus-visible { outline: 2px solid #4fd8ff; outline-offset: 3px; }.",
        ],
        challenge="Rebuild the bar from memory, then make it collapse the links into a menu on narrow screens.",
        challenge_starter=HTML_BLANK,
        solution="""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <style>
    body { margin: 0; background: #05070d; color: #eaf2ff; font-family: system-ui, sans-serif; }
    .topbar { position: sticky; top: 0; background: rgba(8, 16, 32, .88); backdrop-filter: blur(14px); border-bottom: 1px solid rgba(120, 170, 255, .18); }
    nav { display: flex; align-items: center; gap: 18px; padding: 14px 22px; }
    .logo { margin-right: auto; font-weight: 800; letter-spacing: -.02em; color: #eaf2ff; text-decoration: none; }
    a { color: #9fb3d9; text-decoration: none; }
    a:hover { color: #4fd8ff; }
    a:focus-visible, button:focus-visible { outline: 2px solid #4fd8ff; outline-offset: 3px; }
    button { padding: 10px 16px; border-radius: 10px; border: 1px solid #2f7bff; background: #12213c; color: #fff; font: inherit; cursor: pointer; }
    button:hover { background: #1b3560; }
    .hero { padding: 80px 22px; max-width: 760px; }
    h1 { font-size: clamp(2rem, 6vw, 4rem); margin: 0 0 12px; }
    p { color: #9fb3d9; line-height: 1.7; }
  </style>
</head>
<body>
  <header class="topbar">
    <nav aria-label="Main">
      <a class="logo" href="#">ChimCode</a>
      <a href="#work">Work</a>
      <a href="#studio">Studio</a>
      <a href="#about">About</a>
      <button>Start learning</button>
    </nav>
  </header>
  <main class="hero">
    <h1>Build things you can see.</h1>
    <p>Short lessons, real projects, and a tutor that points at the line that needs work.</p>
  </main>
</body>
</html>""",
        tags=["studio", "css", "nav"],
    ),
    _l(
        id="studio-html-form",
        title="Build an accessible sign-up form",
        concept="Labels, input types, validation states, grid",
        level="intermediate",
        track="builder",
        rank="engineer",
        preview="html",
        minutes=20,
        project="Sign-up form",
        skills=["html", "forms", "accessibility"],
        teach=[
            "A label must point at its input with for=\"id\". Clicking the label then focuses the field.",
            "type=\"email\" and type=\"password\" unlock the right keyboard and browser validation.",
            "input:invalid styles a field the browser knows is wrong. Do not rely on colour alone; add a message.",
        ],
        example='<label for="email">Email</label>\n<input id="email" type="email" required />',
        build="Build a sign-up form with labelled email and password fields, a submit button, a visible invalid state, and a grid layout.",
        starter=HTML_STARTER,
        checks=[
            contains("<form", "Wrap the fields in a form."),
            contains("<label", "Use real label elements."),
            contains('for="email"', "Connect the email label to its input."),
            contains('type="email"', "Use an email input type."),
            contains('type="password"', "Use a password input type."),
            contains(":invalid", "Style the invalid state."),
            regex(r"display\s*:\s*grid", "Lay the form out with grid."),
        ],
        hints=[
            "Each field is a div containing a label and an input with a matching id.",
            "Add required and minlength attributes to the password input.",
            "Use .form { display: grid; gap: 14px; } and input:invalid { border-color: #ff6b8a; }.",
        ],
        challenge="Rebuild the form from memory, then add a confirmation field that only becomes valid when both passwords match.",
        challenge_starter=HTML_BLANK,
        solution="""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <style>
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #05070d; color: #eaf2ff; font-family: system-ui, sans-serif; }
    .signup { display: grid; gap: 14px; width: min(380px, 90vw); padding: 26px; border-radius: 18px; background: #0d1729; border: 1px solid #1d3357; }
    h1 { margin: 0 0 6px; font-size: 24px; }
    .field { display: grid; gap: 6px; }
    label { color: #9fb3d9; font-size: 13px; }
    input { padding: 12px 14px; border-radius: 10px; border: 1px solid #28446f; background: #081120; color: #eaf2ff; font: inherit; }
    input:focus-visible { outline: 2px solid #4fd8ff; outline-offset: 2px; }
    input:invalid { border-color: #ff6b8a; }
    button { padding: 12px 16px; border-radius: 10px; border: 1px solid #2f7bff; background: #2f7bff; color: #fff; font: inherit; cursor: pointer; }
    small { color: #9fb3d9; }
  </style>
</head>
<body>
  <form class="signup" novalidate>
    <h1>Create your account</h1>
    <div class="field">
      <label for="email">Email</label>
      <input id="email" name="email" type="email" required placeholder="you@example.com" />
    </div>
    <div class="field">
      <label for="password">Password</label>
      <input id="password" name="password" type="password" required minlength="8" placeholder="At least 8 characters" />
      <small>Use a phrase you can remember, not a word.</small>
    </div>
    <button type="submit">Create account</button>
  </form>
</body>
</html>""",
        tags=["studio", "html", "forms"],
    ),
    _l(
        id="studio-html-motion",
        title="Build a motion-safe loader",
        concept="Keyframes, transform, reduced motion",
        level="advanced",
        track="professional",
        rank="engineer",
        preview="html",
        minutes=18,
        project="Motion-safe loader",
        skills=["css", "animation", "accessibility"],
        teach=[
            "@keyframes defines the poses; animation applies them with a duration and repeat count.",
            "Animate transform and opacity. They are cheap; width and top force the browser to re-layout.",
            "prefers-reduced-motion is a real user setting. Replace motion with a static state when it is on.",
        ],
        example="@keyframes pulse { 50% { transform: scale(1.08); } }\n.ring { animation: pulse 1.8s ease-in-out infinite; }",
        build="Build a loading ring with a keyframe animation, a transform, rounded geometry, and a reduced-motion fallback.",
        starter=HTML_STARTER,
        checks=[
            contains("@keyframes", "Define the animation with @keyframes."),
            contains("animation:", "Apply the animation."),
            contains("prefers-reduced-motion", "Respect reduced motion."),
            contains("transform", "Animate transform rather than layout properties."),
            regex(r"border-radius\s*:", "Give the loader rounded geometry."),
        ],
        hints=[
            "A ring can be a div with a border and border-top-color set to the accent.",
            "Rotate with transform: rotate(360deg) inside the keyframes.",
            "In the reduced-motion query, set animation: none and show a static state.",
        ],
        challenge="Rebuild the loader from memory, then add a progress label that updates without JavaScript.",
        challenge_starter=HTML_BLANK,
        solution="""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <style>
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #05070d; color: #eaf2ff; font-family: system-ui, sans-serif; }
    .loader { display: grid; justify-items: center; gap: 18px; }
    .ring { width: 74px; height: 74px; border-radius: 50%; border: 6px solid #16243d; border-top-color: #4fd8ff; animation: spin 1.1s linear infinite; }
    .label { color: #9fb3d9; font-size: 13px; letter-spacing: .08em; text-transform: uppercase; }
    @keyframes spin { to { transform: rotate(360deg); } }
    @media (prefers-reduced-motion: reduce) {
      .ring { animation: none; border-top-color: #4fd8ff; border-right-color: #4fd8ff; }
      .label::after { content: " - ready"; }
    }
  </style>
</head>
<body>
  <div class="loader">
    <div class="ring" role="status" aria-label="Loading"></div>
    <div class="label">Compiling</div>
  </div>
</body>
</html>""",
        tags=["studio", "css", "animation"],
    ),
    _l(
        id="studio-html-portfolio",
        title="Build a responsive portfolio",
        concept="Sections, clamp typography, responsive grid",
        level="advanced",
        track="professional",
        rank="architect",
        preview="html",
        minutes=28,
        project="Portfolio page",
        skills=["html", "css", "responsive", "accessibility"],
        teach=[
            "A page is a stack of landmark sections: header, main, section, footer. Screen readers navigate by them.",
            "clamp(min, preferred, max) scales type smoothly without a pile of breakpoints.",
            "Repeat a project card with a grid, then change the column count in one media query.",
        ],
        example="h1 { font-size: clamp(2rem, 6vw, 4rem); }\n.projects { display: grid; grid-template-columns: repeat(3, 1fr); }",
        build="Build a portfolio with a hero, three project cards in a grid, clamp typography, a labelled section, and a phone breakpoint.",
        starter=HTML_STARTER,
        checks=[
            contains("<section", "Use section elements for the page regions."),
            contains("aria-label", "Label at least one region for assistive tech."),
            contains("clamp(", "Use clamp() for fluid type."),
            regex(r"grid-template-columns\s*:", "Lay the projects out with grid columns."),
            contains("@media", "Add a responsive breakpoint."),
            regex(r"gap\s*:", "Use gap between cards."),
        ],
        hints=[
            "Use header, main, and footer, with sections inside main.",
            "Set .projects to repeat(3, 1fr) and switch to 1fr below 800px.",
            "Give the hero h1 a clamp() size and a max-width so the line length stays readable.",
        ],
        challenge="Rebuild the portfolio from memory, then add a fourth project and keep the grid balanced at every width.",
        challenge_starter=HTML_BLANK,
        solution="""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; background: #05070d; color: #eaf2ff; font-family: system-ui, sans-serif; }
    header, main, footer { padding: 22px; }
    .hero { max-width: 820px; padding: 70px 0 40px; }
    h1 { font-size: clamp(2rem, 6vw, 4rem); line-height: 1.05; margin: 0 0 14px; letter-spacing: -.03em; }
    p { color: #9fb3d9; line-height: 1.7; }
    .projects { display: grid; grid-template-columns: repeat(3, 1fr); gap: 18px; }
    .project { padding: 20px; border-radius: 16px; background: #0d1729; border: 1px solid #1d3357; }
    .project h2 { margin: 0 0 8px; font-size: 18px; }
    footer { color: #6f85ab; font-size: 13px; }
    @media (max-width: 800px) {
      .projects { grid-template-columns: 1fr; }
    }
  </style>
</head>
<body>
  <header><strong>Ada Lovelace</strong></header>
  <main>
    <section class="hero" aria-label="Introduction">
      <h1>I turn hard ideas into interfaces people can use.</h1>
      <p>Engineer, writer, and builder of small tools with sharp edges removed.</p>
    </section>
    <section class="projects" aria-label="Selected projects">
      <article class="project"><h2>Signal</h2><p>A calm dashboard for noisy systems.</p></article>
      <article class="project"><h2>Ledger</h2><p>Plain-language accounting for small teams.</p></article>
      <article class="project"><h2>Orbit</h2><p>A study planner that adapts to real weeks.</p></article>
    </section>
  </main>
  <footer>Built with HTML and CSS.</footer>
</body>
</html>""",
        tags=["studio", "html", "css", "portfolio"],
    ),
    _l(
        id="studio-html-theme",
        title="Build a themeable component",
        concept="CSS variables, data attributes, transitions",
        level="advanced",
        track="professional",
        rank="architect",
        preview="html",
        minutes=24,
        project="Theme switcher",
        skills=["css", "variables", "theming"],
        teach=[
            ":root holds design tokens. Components read them with var(--name), so one change updates the whole page.",
            "A data attribute on <html> is a clean theme switch: [data-theme=\"light\"] { ... }.",
            "Transition only the properties that change, such as background-color and color, to keep the switch smooth.",
        ],
        example=":root { --bg: #05070d; --text: #eaf2ff; }\nbody { background: var(--bg); color: var(--text); }",
        build="Build a card that uses CSS variables, switches themes through a data-theme attribute, and transitions its colours. Add a working toggle button.",
        starter=HTML_STARTER,
        checks=[
            contains(":root", "Define tokens on :root."),
            contains("var(--", "Use the tokens through var()."),
            contains("[data-theme", "Add a data-theme selector."),
            contains("calc(", "Use calc() somewhere in the sizing or spacing."),
            contains("transition:", "Transition the theme change."),
        ],
        hints=[
            "Define --bg, --panel, --text, and --accent on :root, then override them in [data-theme=\"light\"].",
            "Use var(--panel), var(--text), and calc(16px + 1vw) inside the card.",
            "Toggle document.documentElement.dataset.theme between dark and light.",
        ],
        challenge="Rebuild the theme system from memory, then add a third theme without duplicating component styles.",
        challenge_starter=HTML_BLANK,
        solution="""<!DOCTYPE html>
<html lang="en" data-theme="dark">
<head>
  <meta charset="UTF-8" />
  <style>
    :root { --bg: #05070d; --panel: #0d1729; --text: #eaf2ff; --muted: #9fb3d9; --accent: #2f7bff; }
    [data-theme="light"] { --bg: #f4f7ff; --panel: #ffffff; --text: #0a1020; --muted: #51627f; --accent: #155eef; }
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; gap: 18px; background: var(--bg); color: var(--text); font-family: system-ui, sans-serif; transition: background-color .3s ease, color .3s ease; }
    .card { width: min(380px, 90vw); padding: calc(16px + 1vw); border-radius: 18px; background: var(--panel); border: 1px solid var(--accent); transition: background-color .3s ease, border-color .3s ease; }
    h1 { margin: 0 0 8px; font-size: 22px; }
    p { color: var(--muted); line-height: 1.6; }
    button { padding: 10px 14px; border-radius: 10px; border: 1px solid var(--accent); background: transparent; color: var(--text); font: inherit; cursor: pointer; }
  </style>
</head>
<body>
  <section class="card">
    <h1>Theme tokens</h1>
    <p>One set of variables drives every surface in this card.</p>
  </section>
  <button id="toggle">Switch theme</button>
  <script>
    document.getElementById("toggle").addEventListener("click", function () {
      var root = document.documentElement;
      root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
    });
  </script>
</body>
</html>""",
        tags=["studio", "css", "theming"],
    ),
]
