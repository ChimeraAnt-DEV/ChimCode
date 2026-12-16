"""All studio lessons, grouped by language family."""
from __future__ import annotations

from . import studio_html, studio_js, studio_py

LESSONS = studio_html.LESSONS + studio_js.LESSONS + studio_py.LESSONS
