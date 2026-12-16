"""Lesson schema and helpers shared by every language module."""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any


def _default_track(level: str) -> str:
    return {
        "beginner": "foundations",
        "intermediate": "builder",
        "advanced": "professional",
        "expert": "professional",
    }.get(level, "foundations")


def _default_rank(level: str) -> str:
    return {
        "beginner": "explorer",
        "intermediate": "builder",
        "advanced": "engineer",
        "expert": "architect",
    }.get(level, "explorer")


@dataclass
class Quiz:
    question: str
    options: list[str]
    answer: int
    explanation: str = ""


@dataclass
class Lesson:
    id: str
    language: str
    title: str
    concept: str
    level: str  # beginner | intermediate | advanced | expert
    minutes: int
    theory: list[str]
    example: str
    task: str
    starter: str
    checks: list[dict[str, Any]]
    hints: list[str] = field(default_factory=list)
    quiz: Quiz | None = None
    challenge: str = ""
    challenge_starter: str = ""
    # A known-correct solution. Used for the "type this next" hint and the
    # narrated walkthrough, so those never point at code that fails the task.
    solution: str = ""
    tags: list[str] = field(default_factory=list)
    # Studio lessons are build-first: at most three concept cards, then code.
    track: str = ""            # foundations | builder | professional
    rank: str = "explorer"     # explorer | apprentice | builder | engineer | architect
    preview: str = "none"      # html | js | console | none
    preview_html: str = ""     # scaffold for js previews; <!--USER_CODE--> marks the slot
    teach: list[str] = field(default_factory=list)
    build: str = ""
    project: str = ""
    skills: list[str] = field(default_factory=list)

    def public(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "language": self.language,
            "title": self.title,
            "concept": self.concept,
            "level": self.level,
            "minutes": self.minutes,
            "theory": self.theory,
            "example": self.example,
            "task": self.task,
            "starter": self.starter,
            "hints": self.hints,
            "challenge": self.challenge,
            "challengeStarter": self.challenge_starter,
            "solution": self.solution,
            "tags": self.tags,
            "track": self.track or _default_track(self.level),
            "rank": self.rank or _default_rank(self.level),
            "preview": self.preview,
            "previewHtml": self.preview_html,
            "teach": self.teach or self.theory[:3],
            "build": self.build or self.task,
            "project": self.project,
            "skills": self.skills,
        }

    def full(self) -> dict[str, Any]:
        data = self.public()
        data["checks"] = self.checks
        # Knowledge checks are the build itself. Quiz questions are never
        # exposed to the lesson UI, so the learner cannot read the answer key.
        return data


@dataclass
class Language:
    id: str
    name: str
    tagline: str
    icon: str
    color: str
    blurb: str
    lessons: list[Lesson] = field(default_factory=list)

    def public(self, include_lessons: bool = True) -> dict[str, Any]:
        data = {
            "id": self.id,
            "name": self.name,
            "tagline": self.tagline,
            "icon": self.icon,
            "color": self.color,
            "blurb": self.blurb,
            "lessonCount": len(self.lessons),
            "levels": sorted({lesson.level for lesson in self.lessons}),
        }
        if include_lessons:
            data["lessons"] = [lesson.public() for lesson in self.lessons]
        return data


def contains(value: str, message: str) -> dict[str, Any]:
    return {"type": "contains", "value": value, "message": message}


def regex(pattern: str, message: str) -> dict[str, Any]:
    return {"type": "regex", "value": pattern, "message": message}


def not_contains(value: str, message: str) -> dict[str, Any]:
    return {"type": "not_contains", "value": value, "message": message}


def balanced(message: str) -> dict[str, Any]:
    return {"type": "balanced", "value": "", "message": message}


def min_lines(count: int, message: str) -> dict[str, Any]:
    return {"type": "min_lines", "value": count, "message": message}
