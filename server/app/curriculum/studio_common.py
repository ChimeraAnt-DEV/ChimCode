"""Shared scaffolds for the studio lessons."""
from __future__ import annotations

from .schema import Lesson

HTML_STARTER = """<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <style>
    /* Build the styles here */
  </style>
</head>
<body>
  <!-- Build the interface here -->
</body>
</html>
"""

HTML_BLANK = """<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
</head>
<body>
  <!-- Rebuild the project from memory. Keep every requirement. -->
</body>
</html>
"""

JS_SCAFFOLD = """<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <style>
    :root { color-scheme: dark; }
    body { margin: 0; padding: 24px; background: #05070d; color: #eaf2ff; font-family: system-ui, sans-serif; }
    button { font: inherit; padding: 10px 14px; border-radius: 10px; border: 1px solid #2f7bff; background: #12213c; color: #fff; cursor: pointer; }
    li { margin: 6px 0; color: #9fb3d9; }
    canvas { border-radius: 14px; border: 1px solid #1d3357; background: #081120; }
  </style>
</head>
<body>
  <div id="app"></div>
  <canvas id="stage" width="420" height="220"></canvas>
  <script>
    window.addEventListener("error", function (event) {
      console.error(event.message);
    });
  </script>
  <script>
<!--USER_CODE-->
  </script>
</body>
</html>
"""

JS_BLANK = "// Rebuild the project from memory. Keep every requirement.\n"
PY_BLANK = "# Rebuild the project from memory. Keep every requirement.\n"


def lesson(**kw) -> Lesson:
    kw.setdefault("language", "htmlcss")
    kw.setdefault("track", "foundations")
    kw.setdefault("rank", "explorer")
    kw.setdefault("preview", "none")
    kw.setdefault("theory", kw.get("teach", []))
    kw.setdefault("task", kw.get("build", ""))
    kw.setdefault("build", kw.get("task", ""))
    return Lesson(**kw)
