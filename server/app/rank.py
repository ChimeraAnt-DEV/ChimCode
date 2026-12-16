"""Skill rank ladder and the evidence rules that move a learner through it.

Ranks are earned by demonstrated work, not by time spent. A learner can move
up quickly by passing hard material without hints, and can be recalibrated
down after sustained failure below their current tier.
"""
from __future__ import annotations

from typing import Any

RANKS: list[dict[str, Any]] = [
    {
        "id": "explorer",
        "name": "Explorer",
        "minPoints": 0,
        "color": "#5aa2ff",
        "icon": "compass",
        "blurb": "Learning the shape of code. Short builds, clear feedback.",
    },
    {
        "id": "apprentice",
        "name": "Apprentice",
        "minPoints": 150,
        "color": "#4fd8ff",
        "icon": "cap",
        "blurb": "Can build a small interface and reason about state.",
    },
    {
        "id": "builder",
        "name": "Builder",
        "minPoints": 450,
        "color": "#8b7bff",
        "icon": "layers",
        "blurb": "Ships multi-part projects and handles real constraints.",
    },
    {
        "id": "engineer",
        "name": "Engineer",
        "minPoints": 1000,
        "color": "#ffd166",
        "icon": "settings",
        "blurb": "Writes for other people: accessible, tested, maintainable.",
    },
    {
        "id": "architect",
        "name": "Architect",
        "minPoints": 2000,
        "color": "#ff8fab",
        "icon": "crown",
        "blurb": "Designs systems and teaches the ideas behind them.",
    },
]

RANK_INDEX = {r["id"]: r for r in RANKS}
RANK_ORDER = [r["id"] for r in RANKS]

LEVEL_WEIGHT = {
    "beginner": 10,
    "intermediate": 18,
    "advanced": 30,
    "expert": 45,
}

# A pass at or above the learner's tier is worth full credit. A pass below it
# is worth less, because it does not prove new ground.
BELOW_RANK_FACTOR = 0.35


def rank_for(points: float) -> dict[str, Any]:
    current = RANKS[0]
    for rank in RANKS:
        if points >= rank["minPoints"]:
            current = rank
    return current


def next_rank(points: float) -> dict[str, Any] | None:
    for rank in RANKS:
        if points < rank["minPoints"]:
            return rank
    return None


def evidence_points(
    level: str,
    score: int,
    hints_used: int = 0,
    attempts: int = 1,
    challenge: bool = False,
    at_rank_or_above: bool = True,
) -> int:
    """Points for one completed piece of work.

    A clean, high-score pass is worth the full weight. Hints and retries reduce
    it. Repeated failure followed by a pass adds a small resilience bonus.
    """
    base = LEVEL_WEIGHT.get(level, 10)
    quality = max(0.0, min(1.0, score / 100.0))
    hint_factor = 1.0 if hints_used == 0 else max(0.55, 1.0 - hints_used * 0.15)
    attempt_factor = 1.0 if attempts <= 1 else max(0.7, 1.0 - (attempts - 1) * 0.06)
    resilience = min(8, max(0, attempts - 1) * 2) if score >= 100 else 0
    value = base * quality * hint_factor * attempt_factor
    if challenge:
        value *= 1.35
    if not at_rank_or_above:
        value *= BELOW_RANK_FACTOR
    return int(round(value + resilience))


def progress_payload(points: float) -> dict[str, Any]:
    current = rank_for(points)
    nxt = next_rank(points)
    if nxt:
        span = nxt["minPoints"] - current["minPoints"]
        into = points - current["minPoints"]
        pct = 0 if span <= 0 else max(0, min(100, round((into / span) * 100)))
    else:
        pct = 100
    return {
        "points": points,
        "rank": current,
        "next": nxt,
        "progress": pct,
        "ranks": RANKS,
    }
