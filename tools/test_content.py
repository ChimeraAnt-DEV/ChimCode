#!/usr/bin/env python3
"""Content invariants for the curriculum, missions, rank and achievements."""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "server"))

from app import achievements as ach  # noqa: E402
from app import engine, missions, rank  # noqa: E402
from app.curriculum.registry import LANGUAGES, LESSON_INDEX, find_lesson  # noqa: E402


def main() -> int:
    failures: list[str] = []

    def check(name: str, condition: bool, detail: str = "") -> None:
        if condition:
            print("ok  ", name)
        else:
            failures.append(name + (": " + detail if detail else ""))
            print("FAIL", name, detail)

    check("16+ languages", len(LANGUAGES) >= 16, str(len(LANGUAGES)))
    check("700+ achievements", ach.TOTAL_ACHIEVEMENTS > 700, str(ach.TOTAL_ACHIEVEMENTS))
    check("mission catalogue", len(missions.MISSIONS) >= 12, str(len(missions.MISSIONS)))
    check("rank ladder", len(rank.RANKS) == 5 and all(
        rank.RANKS[i]["minPoints"] < rank.RANKS[i + 1]["minPoints"] for i in range(4)
    ))

    studio = [l for l in LESSON_INDEX.values() if l.id.startswith("studio-")]
    check("20 studio builds", len(studio) == 20, str(len(studio)))
    for lesson in studio:
        check(f"{lesson.id}: <=3 concept cards", len(lesson.teach or lesson.theory) <= 3,
              str(len(lesson.teach or lesson.theory)))
        check(f"{lesson.id}: has a preview", bool(lesson.preview and lesson.preview != "none"), lesson.preview)
        check(f"{lesson.id}: no quiz", lesson.quiz is None)
        report = engine.grade(lesson, lesson.solution)
        check(f"{lesson.id}: solution passes", report["passed"], f"score={report['score']}")

    for lesson_id, lesson in LESSON_INDEX.items():
        if not lesson.solution:
            continue
        report = engine.grade(lesson, lesson.solution)
        check(f"{lesson_id}: reference solution", report["passed"], f"score={report['score']}")

    active = missions.active_missions(20000)
    check("nine active missions", len(active) == 9, str(len(active)))
    check("three per cadence", all(sum(1 for m in active if m["cadence"] == c) == 3 for c in missions.CADENCES))

    data_file = ROOT / "frontend" / "data" / "chimdata.js"
    raw = data_file.read_text(encoding="utf-8")
    payload = json.loads(raw.removeprefix("window.CHIMDATA=").rstrip(";\n"))
    check("export has missions", len(payload.get("missions", [])) >= 12)
    check("export has rank", len(payload.get("rank", {}).get("ranks", [])) == 5)
    check("export uses icon names", all(
        isinstance(item.get("icon"), str) and not any(ord(ch) > 0x2500 for ch in item.get("icon", ""))
        for item in payload["achievements"][:200]
    ))

    if failures:
        print(f"\n{len(failures)} FAILURE(S)")
        for failure in failures:
            print(" -", failure)
        return 1
    print("\nALL CONTENT TESTS PASSED")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
