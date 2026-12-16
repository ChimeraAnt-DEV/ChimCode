"""Daily, weekly and season missions.

Missions are generated from a fixed catalogue and rotated deterministically by
period, so the client and the server always agree on the active set. Goals are
specific and measurable; none of them can be completed by opening the app.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any


@dataclass
class Mission:
    id: str
    title: str
    description: str
    cadence: str          # daily | weekly | season
    metric: str
    target: int
    books: int
    xp: int
    difficulty: str       # explorer | apprentice | builder | engineer | architect
    icon: str

    def public(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "title": self.title,
            "description": self.description,
            "cadence": self.cadence,
            "metric": self.metric,
            "target": self.target,
            "books": self.books,
            "xp": self.xp,
            "difficulty": self.difficulty,
            "icon": self.icon,
        }


MISSIONS: list[Mission] = [
    # ---------------------------------------------------------------- daily
    Mission(
        "daily-two-at-rank", "Two lessons, no warm-up",
        "Complete two lessons at or above your current rank.",
        "daily", "lessons_at_rank", 2, 30, 60, "builder", "target",
    ),
    Mission(
        "daily-nohint", "Unassisted pass",
        "Pass one lesson without using a hint.",
        "daily", "nohint_today", 1, 25, 50, "builder", "shield",
    ),
    Mission(
        "daily-fixes", "Clean the red lines",
        "Fix five mistakes Mochi flags in the editor.",
        "daily", "mistakes_fixed", 5, 20, 40, "explorer", "alert",
    ),
    Mission(
        "daily-preview", "Ship a preview",
        "Run the live preview after ten real edits.",
        "daily", "preview_runs", 10, 20, 40, "explorer", "play",
    ),
    Mission(
        "daily-challenge", "One hard thing",
        "Win a challenge, not just the lesson.",
        "daily", "challenges_today", 1, 35, 80, "engineer", "puzzle",
    ),
    Mission(
        "daily-lines", "Forty real lines",
        "Get forty lines of code through the hidden checks.",
        "daily", "lines_passed", 40, 25, 50, "builder", "code",
    ),
    # ---------------------------------------------------------------- weekly
    Mission(
        "weekly-streak", "Five days deep",
        "Hold a five-day learning streak.",
        "weekly", "streak", 5, 120, 250, "builder", "flame",
    ),
    Mission(
        "weekly-breadth", "Two languages",
        "Complete lessons in two different languages this week.",
        "weekly", "languages_week", 2, 100, 220, "builder", "globe",
    ),
    Mission(
        "weekly-hard", "Engineer's week",
        "Pass three lessons at Engineer or above.",
        "weekly", "hard_lessons_week", 3, 180, 400, "engineer", "rocket",
    ),
    Mission(
        "weekly-mastery", "Flawless twice",
        "Complete two lessons at 100% with no hints.",
        "weekly", "perfect_nohint_week", 2, 150, 320, "engineer", "medal",
    ),
    Mission(
        "weekly-time", "Ninety focused minutes",
        "Spend ninety minutes inside lessons this week.",
        "weekly", "minutes_week", 90, 120, 260, "builder", "timer",
    ),
    # ---------------------------------------------------------------- season
    Mission(
        "season-rank", "Earn the title",
        "Reach Builder rank: 450 rank points.",
        "season", "rank_points", 450, 400, 1000, "builder", "crown",
    ),
    Mission(
        "season-studio", "Six studio builds",
        "Complete six studio builds from the guided path.",
        "season", "studio_builds", 6, 350, 900, "builder", "layers",
    ),
    Mission(
        "season-badges", "Fifteen badges",
        "Earn fifteen achievements.",
        "season", "achievements", 15, 300, 800, "builder", "trophy",
    ),
    Mission(
        "season-challenge", "Five challenges",
        "Win five lesson challenges.",
        "season", "challenges_completed", 5, 400, 1000, "engineer", "puzzle",
    ),
]

MISSION_INDEX = {m.id: m for m in MISSIONS}
CADENCES = ("daily", "weekly", "season")
PER_CADENCE = 3


def active_missions(day_index: int | None = None) -> list[dict[str, Any]]:
    """Pick three missions per cadence using a stable rotation.

    The client uses the same seeds, so the two sides always agree on the
    active set for a given day.
    """
    import time

    day = int(day_index if day_index is not None else time.time() // 86400)
    seeds = {"daily": day, "weekly": day // 7, "season": day // 90}
    out: list[dict[str, Any]] = []
    for offset, cadence in enumerate(CADENCES):
        pool = [m for m in MISSIONS if m.cadence == cadence]
        if not pool:
            continue
        start = (seeds[cadence] * (offset + 3)) % len(pool)
        picked = [pool[(start + i) % len(pool)] for i in range(min(PER_CADENCE, len(pool)))]
        out.extend(m.public() for m in picked)
    return out


def all_public() -> list[dict[str, Any]]:
    return [m.public() for m in MISSIONS]
