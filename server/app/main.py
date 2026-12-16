"""ChimCode API and static frontend host.

A single FastAPI application serves the JSON API under /api and the
premium single-page frontend from ../frontend.
"""
from __future__ import annotations

import json
import time
from pathlib import Path
from typing import Any

from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from . import achievements as ach
from . import engine
from . import missions as mission_defs
from . import rank as rank_defs
from . import shop
from .config import ALLOWED_ORIGINS, ONLINE_WINDOW_SECONDS, SUPER_DAY_COST
from .curriculum.registry import LANGUAGES, LESSON_INDEX, catalogue, find_lesson
from .database import db, init_db
from .security import create_token, decode_token, hash_password, verify_password

app = FastAPI(title="ChimCode API", version="2.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

FRONTEND_DIR = Path(__file__).resolve().parent.parent.parent / "frontend"
now = lambda: int(time.time())


# A tiny in-process rate limiter is enough for a single-instance deployment.
_AUTH_HITS: dict[tuple[str, str], list[float]] = {}


@app.middleware("http")
async def _guard(request: Request, call_next):
    length = int(request.headers.get("content-length") or 0)
    if length > 4 * 1024 * 1024:
        return JSONResponse({"detail": "Request too large."}, status_code=413)
    if request.url.path in ("/api/auth/register", "/api/auth/login", "/api/auth/password"):
        key = (request.client.host if request.client else "unknown", request.url.path)
        window = time.time() - 60
        hits = [t for t in _AUTH_HITS.get(key, []) if t > window]
        if len(hits) >= 20:
            return JSONResponse({"detail": "Too many attempts. Try again in a minute."}, status_code=429)
        hits.append(time.time())
        _AUTH_HITS[key] = hits
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    return response


@app.on_event("startup")
def _startup() -> None:
    init_db()


# --------------------------------------------------------------------- models
class RegisterIn(BaseModel):
    username: str = Field(min_length=3, max_length=20)
    email: str = Field(default="", max_length=120)
    password: str = Field(min_length=8, max_length=128)


class LoginIn(BaseModel):
    username: str
    password: str


class PasswordIn(BaseModel):
    current: str
    next: str = Field(min_length=8, max_length=128)


class ProfileIn(BaseModel):
    pfp: str | None = None
    pfp_color: str | None = None
    bio: str | None = None
    is_public: bool | None = None
    accent: str | None = None
    banner: str | None = None
    title: str | None = None


class OnboardingIn(BaseModel):
    goal: str
    experience: str
    languages: list[str] = []
    hours: str
    motivation: str


class CalibrateIn(BaseModel):
    passed: int = 0
    total: int = 3
    experience: str = "beginner"


class MissionClaimIn(BaseModel):
    id: str


class EventIn(BaseModel):
    kind: str
    amount: int = 1
    lesson_id: str = ""


class SyncIn(BaseModel):
    snapshot: dict[str, Any]


class SubmitIn(BaseModel):
    lesson_id: str
    code: str
    hints_used: int = 0
    quiz_correct: int = 0


class BotIn(BaseModel):
    lesson_id: str
    code: str = ""
    question: str = ""


class QuizIn(BaseModel):
    lesson_id: str
    option: int


# --------------------------------------------------------------------- helpers
def current_user(authorization: str = Header(default="")) -> dict[str, Any]:
    token = authorization.removeprefix("Bearer ").strip()
    payload = decode_token(token) if token else None
    if not payload:
        raise HTTPException(status_code=401, detail="Not authenticated")
    with db() as conn:
        row = conn.execute("SELECT * FROM users WHERE id = ?", (int(payload["sub"]),)).fetchone()
    if not row:
        raise HTTPException(status_code=401, detail="Unknown user")
    return dict(row)


def optional_user(authorization: str = Header(default="")) -> dict[str, Any] | None:
    try:
        return current_user(authorization)
    except HTTPException:
        return None


def touch(user_id: int) -> None:
    with db() as conn:
        conn.execute("UPDATE users SET last_seen = ? WHERE id = ?", (now(), user_id))


def bump_stat(conn, user_id: int, key: str, amount: int = 1) -> None:
    conn.execute(
        "INSERT INTO stats (user_id, key, value) VALUES (?, ?, ?) "
        "ON CONFLICT(user_id, key) DO UPDATE SET value = value + excluded.value",
        (user_id, key, amount),
    )


def add_books(conn, user_id: int, amount: int) -> None:
    conn.execute("UPDATE users SET books = books + ? WHERE id = ?", (amount, user_id))
    if amount > 0:
        bump_stat(conn, user_id, "books_earned", amount)
    elif amount < 0:
        bump_stat(conn, user_id, "books_spent", -amount)


def log_activity(conn, user_id: int, kind: str, detail: str = "") -> None:
    conn.execute(
        "INSERT INTO activity (user_id, kind, detail, created_at) VALUES (?, ?, ?, ?)",
        (user_id, kind, detail, now()),
    )


# --------------------------------------------------------------------- rank
def _rank_index(rank_id: str) -> int:
    try:
        return rank_defs.RANK_ORDER.index(rank_id)
    except ValueError:
        return 0


def rank_payload(conn, user: dict[str, Any]) -> dict[str, Any]:
    points = int(user.get("skill_points") or 0)
    current = rank_defs.rank_for(points)
    nxt = rank_defs.next_rank(points)
    if nxt:
        span = nxt["minPoints"] - current["minPoints"]
        pct = 100 if span <= 0 else max(0, min(100, round(((points - current["minPoints"]) / span) * 100)))
    else:
        pct = 100
    history = [
        dict(r) for r in conn.execute(
            "SELECT points, lesson_id, title, kind, created_at FROM rank_events "
            "WHERE user_id = ? ORDER BY id DESC LIMIT 20",
            (user["id"],),
        ).fetchall()
    ]
    calibration = None
    raw = user.get("calibration") or ""
    if raw:
        try:
            calibration = json.loads(raw)
        except (TypeError, ValueError):
            calibration = None
    return {
        "points": points,
        "rank": current,
        "next": nxt,
        "progress": pct,
        "ranks": rank_defs.RANKS,
        "history": history,
        "results": [],
        "demotions": 0,
        "calibration": calibration,
    }


def award_rank(conn, user: dict[str, Any], lesson, report: dict[str, Any],
               hints_used: int, attempts: int, challenge: bool, first_pass: bool) -> dict[str, Any]:
    if not first_pass:
        return {"awarded": 0, "rank": rank_payload(conn, user)}
    at_rank = _rank_index(getattr(lesson, "rank", "explorer")) >= _rank_index(user.get("skill_rank") or "explorer")
    points = rank_defs.evidence_points(
        lesson.level, int(report.get("score") or 0), hints_used, attempts, challenge, at_rank
    )
    before = user.get("skill_rank") or "explorer"
    conn.execute("UPDATE users SET skill_points = skill_points + ? WHERE id = ?", (points, user["id"]))
    conn.execute(
        "INSERT INTO rank_events (user_id, points, lesson_id, title, kind, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        (user["id"], points, lesson.id, lesson.title, "challenge" if challenge else "lesson", now()),
    )
    fresh = conn.execute("SELECT * FROM users WHERE id = ?", (user["id"],)).fetchone()
    new_rank = rank_defs.rank_for(int(fresh["skill_points"])).copy()
    conn.execute("UPDATE users SET skill_rank = ? WHERE id = ?", (new_rank["id"], user["id"]))
    if new_rank["id"] != before:
        up = _rank_index(new_rank["id"]) > _rank_index(before)
        log_activity(conn, user["id"], "rank", ("reached " if up else "recalibrated to ") + new_rank["name"])
    return {"awarded": points, "rank": rank_payload(conn, dict(fresh))}


# --------------------------------------------------------------------- missions
def day_index() -> int:
    return int(time.time() // 86400)


def period_key(cadence: str) -> str:
    if cadence == "daily":
        return "d:" + time.strftime("%Y-%m-%d", time.gmtime())
    if cadence == "weekly":
        return "w:" + time.strftime("%G-W%V", time.gmtime())
    return "s:" + str(day_index() // 90)


def bump_counter(conn, user_id: int, period: str, metric: str, amount: int = 1) -> None:
    conn.execute(
        "INSERT INTO mission_counters (user_id, period, metric, value) VALUES (?, ?, ?, ?) "
        "ON CONFLICT(user_id, period, metric) DO UPDATE SET value = value + excluded.value",
        (user_id, period, metric, amount),
    )


def mission_progress(conn, user: dict[str, Any], mission: dict[str, Any], period: str) -> int:
    metric = mission["metric"]
    rows = [
        dict(r) for r in conn.execute(
            "SELECT lesson_id, language, status, best_score, no_hints, updated_at "
            "FROM lesson_progress WHERE user_id = ?",
            (user["id"],),
        ).fetchall()
    ]
    stats = stats_dict(conn, user["id"])
    today_start = day_index() * 86400
    week_start = today_start - time.gmtime().tm_wday * 86400
    rank_now = _rank_index(user.get("skill_rank") or "explorer")

    if metric == "streak":
        return int(user.get("streak") or 0)
    if metric == "rank_points":
        return int(user.get("skill_points") or 0)
    if metric == "achievements":
        return conn.execute("SELECT COUNT(*) c FROM achievements WHERE user_id = ?", (user["id"],)).fetchone()["c"]
    if metric == "challenges_completed":
        return sum(1 for r in rows if r["status"] == "challenged")
    if metric in ("studio_builds", "studio_langs", "studio_nohint"):
        studio = [r for r in rows if r["lesson_id"].startswith("studio-") and r["status"] in ("completed", "challenged")]
        if metric == "studio_builds":
            return len(studio)
        if metric == "studio_langs":
            return len({r["language"] for r in studio})
        return sum(1 for r in studio if r["no_hints"])
    if metric in ("preview_runs", "mistakes_fixed", "lines_passed"):
        return int(stats.get(metric, 0))
    if metric == "mission_days":
        return conn.execute("SELECT COUNT(*) c FROM mission_days WHERE user_id = ?", (user["id"],)).fetchone()["c"]
    if metric == "mission_weeks":
        return conn.execute("SELECT COUNT(*) c FROM mission_weeks WHERE user_id = ?", (user["id"],)).fetchone()["c"]
    if metric == "lessons_at_rank":
        count = 0
        for r in rows:
            lesson = LESSON_INDEX.get(r["lesson_id"])
            if lesson and r["updated_at"] >= today_start and _rank_index(lesson.rank) >= rank_now:
                count += 1
        return count
    if metric == "nohint_today":
        return sum(1 for r in rows if r["updated_at"] >= today_start and r["no_hints"])
    if metric == "challenges_today":
        return sum(1 for r in rows if r["updated_at"] >= today_start and r["status"] == "challenged")
    if metric == "minutes_week":
        return sum(
            LESSON_INDEX[r["lesson_id"]].minutes
            for r in rows
            if r["updated_at"] >= week_start and r["lesson_id"] in LESSON_INDEX
            and r["status"] in ("completed", "challenged")
        )
    if metric == "languages_week":
        return len({r["language"] for r in rows if r["updated_at"] >= week_start and r["status"] in ("completed", "challenged")})
    if metric == "hard_lessons_week":
        return sum(
            1 for r in rows
            if r["updated_at"] >= week_start and r["lesson_id"] in LESSON_INDEX
            and LESSON_INDEX[r["lesson_id"]].level in ("advanced", "expert")
            and r["status"] in ("completed", "challenged")
        )
    if metric == "perfect_nohint_week":
        return sum(1 for r in rows if r["updated_at"] >= week_start and r["best_score"] >= 100 and r["no_hints"])
    row = conn.execute(
        "SELECT value FROM mission_counters WHERE user_id = ? AND period = ? AND metric = ?",
        (user["id"], period, metric),
    ).fetchone()
    return int(row["value"]) if row else 0


def missions_payload(conn, user: dict[str, Any]) -> dict[str, Any]:
    active = mission_defs.active_missions(day_index())
    out: list[dict[str, Any]] = []
    counts = {"daily": 0, "weekly": 0, "season": 0, "claimable": 0}
    for m in active:
        period = period_key(m["cadence"])
        claimed = conn.execute(
            "SELECT 1 FROM mission_claims WHERE user_id = ? AND mission_id = ? AND period = ?",
            (user["id"], m["id"], period),
        ).fetchone() is not None
        raw = mission_progress(conn, user, m, period)
        complete = raw >= m["target"]
        counts[m["cadence"]] += 1
        if complete and not claimed:
            counts["claimable"] += 1
        out.append({**m, "progress": min(raw, m["target"]), "raw": raw,
                    "complete": complete, "claimed": claimed, "period": period})
    return {"missions": out, "counts": counts, "rank": rank_payload(conn, user)}


def onboarding_dict(conn, user_id: int) -> dict[str, Any]:
    row = conn.execute("SELECT * FROM onboarding WHERE user_id = ?", (user_id,)).fetchone()
    if not row:
        return {"completed": False}
    return {
        "completed": bool(row["completed_at"]),
        "goal": row["goal"],
        "experience": row["experience"],
        "languages": [x for x in (row["languages"] or "").split(",") if x],
        "hours": row["hours"],
        "motivation": row["motivation"],
    }


def progress_dict(conn, user_id: int) -> dict[str, Any]:
    rows = conn.execute("SELECT * FROM lesson_progress WHERE user_id = ?", (user_id,)).fetchall()
    return {
        r["lesson_id"]: {
            "lesson_id": r["lesson_id"], "language": r["language"], "status": r["status"],
            "best_score": r["best_score"], "no_hints": r["no_hints"],
            "attempts": r["attempts"], "updated_at": r["updated_at"],
        }
        for r in rows
    }


def snapshot_for_user(conn, user: dict[str, Any]) -> dict[str, Any]:
    uid = user["id"]
    equipped = {r["slot"]: r["item_id"] for r in conn.execute("SELECT slot, item_id FROM equipped WHERE user_id = ?", (uid,)).fetchall()}
    achievements = {r["achievement_id"]: r["earned_at"] for r in conn.execute("SELECT achievement_id, earned_at FROM achievements WHERE user_id = ?", (uid,)).fetchall()}
    inventory = [r["item_id"] for r in conn.execute("SELECT item_id FROM inventory WHERE user_id = ?", (uid,)).fetchall()]
    active = missions_payload(conn, user)["missions"]
    missions: dict[str, Any] = {}
    for m in active:
        entry = missions.setdefault(m["period"], {
            "cadence": m["cadence"], "key": m["period"], "active": [],
            "progress": {}, "claimed": {}, "languages": [],
        })
        entry["active"].append(m["id"])
        entry["progress"][m["id"]] = m["progress"]
        if m["claimed"]:
            entry["claimed"][m["id"]] = now()
    active_days = [
        r["key"].replace("_active_day_", "")
        for r in conn.execute("SELECT key FROM stats WHERE user_id = ? AND key LIKE '_active_day_%'", (uid,)).fetchall()
    ]
    return {
        "version": 2,
        "username": user["username"],
        "profile": {
            "pfp": user["pfp"], "pfpColor": user["pfp_color"], "bio": user["bio"],
            "public": bool(user["is_public"]), "accent": user.get("accent") or "blue",
            "banner": user.get("banner") or "grid", "title": user.get("title") or "",
        },
        "books": user["books"], "xp": user["xp"], "streak": user["streak"],
        "streakDay": user["streak_day"], "activeDays": active_days,
        "superUntil": user["super_until"], "progress": progress_dict(conn, uid),
        "achievements": achievements, "inventory": inventory, "equipped": equipped,
        "stats": stats_dict(conn, uid), "rank": {
            "points": int(user.get("skill_points") or 0),
            "id": user.get("skill_rank") or "explorer",
            "history": rank_payload(conn, user)["history"],
            "calibration": rank_payload(conn, user)["calibration"],
        },
        "missions": missions,
        "onboarded": onboarding_dict(conn, uid)["completed"],
        "onboarding": onboarding_dict(conn, uid),
        "createdAt": user["created_at"],
    }


def merge_snapshot(conn, user: dict[str, Any], snap: dict[str, Any]) -> None:
    uid = user["id"]
    if not isinstance(snap, dict):
        raise HTTPException(400, "Invalid snapshot")
    profile = snap.get("profile") or {}
    conn.execute(
        "UPDATE users SET pfp = COALESCE(?, pfp), pfp_color = COALESCE(?, pfp_color), "
        "bio = COALESCE(?, bio), is_public = COALESCE(?, is_public), "
        "accent = COALESCE(?, accent), banner = COALESCE(?, banner), title = COALESCE(?, title) WHERE id = ?",
        (profile.get("pfp"), profile.get("pfpColor"), profile.get("bio"),
         None if profile.get("public") is None else int(bool(profile["public"])),
         profile.get("accent"), profile.get("banner"), profile.get("title"), uid),
    )
    conn.execute(
        "UPDATE users SET books = MAX(books, ?), xp = MAX(xp, ?), streak = MAX(streak, ?), "
        "super_until = MAX(super_until, ?) WHERE id = ?",
        (int(snap.get("books") or 0), int(snap.get("xp") or 0),
         int(snap.get("streak") or 0), int(snap.get("superUntil") or 0), uid),
    )
    for lid, p in (snap.get("progress") or {}).items():
        if lid not in LESSON_INDEX:
            continue
        conn.execute(
            "INSERT INTO lesson_progress (user_id, lesson_id, language, status, best_score, no_hints, attempts, updated_at) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(user_id, lesson_id) DO UPDATE SET "
            "best_score = MAX(best_score, excluded.best_score), "
            "no_hints = MAX(no_hints, excluded.no_hints), attempts = MAX(attempts, excluded.attempts), "
            "status = CASE WHEN status = 'challenged' OR excluded.status = 'challenged' THEN 'challenged' "
            "WHEN status = 'completed' OR excluded.status = 'completed' THEN 'completed' ELSE 'in_progress' END, "
            "updated_at = MAX(updated_at, excluded.updated_at)",
            (uid, lid, p.get("language") or LESSON_INDEX[lid].language, p.get("status") or "in_progress",
             int(p.get("best_score") or 0), int(p.get("no_hints") or 0), int(p.get("attempts") or 0),
             int(p.get("updated_at") or now())),
        )
    for aid, ts in (snap.get("achievements") or {}).items():
        if aid in ach.ACHIEVEMENT_INDEX:
            conn.execute("INSERT OR IGNORE INTO achievements (user_id, achievement_id, earned_at) VALUES (?, ?, ?)",
                         (uid, aid, int(ts or now())))
    for item in snap.get("inventory") or []:
        if item in shop.ITEM_INDEX:
            conn.execute("INSERT OR IGNORE INTO inventory (user_id, item_id, owned_at) VALUES (?, ?, ?)",
                         (uid, item, now()))
    for slot, item in (snap.get("equipped") or {}).items():
        if slot in shop.SLOTS and item in shop.ITEM_INDEX:
            conn.execute("INSERT INTO equipped (user_id, slot, item_id) VALUES (?, ?, ?) "
                         "ON CONFLICT(user_id, slot) DO UPDATE SET item_id = excluded.item_id", (uid, slot, item))
    for key, value in (snap.get("stats") or {}).items():
        if key.startswith("_active_day_"):
            continue
        conn.execute("INSERT INTO stats (user_id, key, value) VALUES (?, ?, ?) "
                     "ON CONFLICT(user_id, key) DO UPDATE SET value = MAX(value, excluded.value)",
                     (uid, key, int(value or 0)))
    rank = snap.get("rank") or {}
    points = int(rank.get("points") or 0)
    if points:
        conn.execute("UPDATE users SET skill_points = MAX(skill_points, ?) WHERE id = ?", (points, uid))
        fresh = conn.execute("SELECT skill_points FROM users WHERE id = ?", (uid,)).fetchone()
        conn.execute("UPDATE users SET skill_rank = ? WHERE id = ?",
                     (rank_defs.rank_for(int(fresh["skill_points"]))["id"], uid))
    for period, entry in (snap.get("missions") or {}).items():
        for mid, ts in (entry.get("claimed") or {}).items():
            if mid in mission_defs.MISSION_INDEX:
                conn.execute("INSERT OR IGNORE INTO mission_claims (user_id, mission_id, period, claimed_at) "
                             "VALUES (?, ?, ?, ?)", (uid, mid, period, int(ts or now())))
    for day in snap.get("activeDays") or []:
        conn.execute("INSERT OR IGNORE INTO stats (user_id, key, value) VALUES (?, ?, 1)",
                     (uid, "_active_day_" + str(day)))
    ob = snap.get("onboarding") or {}
    if ob.get("completed") or snap.get("onboarded"):
        conn.execute(
            "INSERT INTO onboarding (user_id, goal, experience, languages, hours, motivation, completed_at) "
            "VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET "
            "goal = COALESCE(NULLIF(excluded.goal, ''), goal), "
            "experience = COALESCE(NULLIF(excluded.experience, ''), experience), "
            "languages = COALESCE(NULLIF(excluded.languages, ''), languages), "
            "hours = COALESCE(NULLIF(excluded.hours, ''), hours), "
            "motivation = COALESCE(NULLIF(excluded.motivation, ''), motivation), "
            "completed_at = MAX(completed_at, excluded.completed_at)",
            (uid, ob.get("goal", ""), ob.get("experience", ""),
             ",".join(ob.get("languages") or []), ob.get("hours", ""), ob.get("motivation", ""), now()),
        )


def grant_achievement(conn, user_id: int, achievement_id: str) -> bool:
    if achievement_id not in ach.ACHIEVEMENT_INDEX:
        return False
    cur = conn.execute(
        "INSERT OR IGNORE INTO achievements (user_id, achievement_id, earned_at) VALUES (?, ?, ?)",
        (user_id, achievement_id, now()),
    )
    if cur.rowcount:
        bump_stat(conn, user_id, "achievements_earned", 1)
        item = ach.ACHIEVEMENT_INDEX[achievement_id]
        add_books(conn, user_id, ach.RARITY_POINTS[item.rarity] // 5)
        return True
    return False


def stats_dict(conn, user_id: int) -> dict[str, int]:
    rows = conn.execute("SELECT key, value FROM stats WHERE user_id = ?", (user_id,)).fetchall()
    return {r["key"]: r["value"] for r in rows}


def user_stats(conn, user_id: int) -> dict[str, int]:
    """Aggregate every metric the achievement engine can read."""
    s = stats_dict(conn, user_id)
    s.setdefault("xp", 0)
    s.setdefault("books_earned", 0)
    s.setdefault("books_spent", 0)

    progress = conn.execute(
        "SELECT lesson_id, language, status, best_score, no_hints FROM lesson_progress WHERE user_id = ?",
        (user_id,),
    ).fetchall()
    completed = [p for p in progress if p["status"] == "completed"]
    s["lessons_completed"] = len(completed)
    s["perfect_scores"] = sum(1 for p in completed if p["best_score"] >= 100)
    s["minutes"] = sum(
        LESSON_INDEX[p["lesson_id"]].minutes for p in completed if p["lesson_id"] in LESSON_INDEX
    )
    s["languages_started"] = len({p["language"] for p in progress})
    s["challenges_completed"] = sum(1 for p in progress if p["status"] == "challenged")
    s["hints_used"] = s.get("hints_used", 0)
    s["bot_helps"] = s.get("bot_helps", 0)
    s["super_days"] = s.get("super_days", 0)

    per_lang: dict[str, int] = {}
    aces_per_lang: dict[str, int] = {}
    chal_per_lang: dict[str, int] = {}
    mastered_per_lang: dict[str, int] = {}
    nohint_per_lang: dict[str, int] = {}
    for p in completed:
        lang = p["language"]
        per_lang[lang] = per_lang.get(lang, 0) + 1
        if p["best_score"] >= 100:
            aces_per_lang[lang] = aces_per_lang.get(lang, 0) + 1
        if p["status"] == "challenged":
            chal_per_lang[lang] = chal_per_lang.get(lang, 0) + 1
        if p["best_score"] >= 100 and p["status"] == "challenged":
            mastered_per_lang[lang] = mastered_per_lang.get(lang, 0) + 1
        if p["no_hints"]:
            nohint_per_lang[lang] = nohint_per_lang.get(lang, 0) + 1
    per_lang_level: dict[str, int] = {}
    aces_lang_level: dict[str, int] = {}
    chal_lang_level: dict[str, int] = {}
    for p in completed:
        lesson = LESSON_INDEX.get(p["lesson_id"])
        if lesson:
            key = f"{lesson.language}:{lesson.level}"
            per_lang_level[key] = per_lang_level.get(key, 0) + 1
            if p["best_score"] >= 100:
                aces_lang_level[key] = aces_lang_level.get(key, 0) + 1
            if p["status"] == "challenged":
                chal_lang_level[key] = chal_lang_level.get(key, 0) + 1

    friends = conn.execute("SELECT COUNT(*) c FROM friendships WHERE user_id = ?", (user_id,)).fetchone()["c"]
    followers = conn.execute("SELECT COUNT(*) c FROM follows WHERE followee_id = ?", (user_id,)).fetchone()["c"]
    following = conn.execute("SELECT COUNT(*) c FROM follows WHERE follower_id = ?", (user_id,)).fetchone()["c"]
    s["friends"] = friends
    s["followers"] = followers
    s["following"] = following
    owned_rows = conn.execute(
        "SELECT item_id FROM inventory WHERE user_id = ?", (user_id,)
    ).fetchall()
    s["cosmetics_owned"] = sum(
        1 for row in owned_rows
        if shop.ITEM_INDEX.get(row["item_id"]) and shop.ITEM_INDEX[row["item_id"]].price > 0
    )
    user_row = conn.execute("SELECT streak, skill_points, is_public FROM users WHERE id = ?", (user_id,)).fetchone()
    s["streak"] = user_row["streak"]
    s["rank_points"] = user_row["skill_points"]
    s["is_public"] = user_row["is_public"]
    s["missions_claimed"] = s.get("missions_claimed", 0)
    s["mission_days"] = conn.execute(
        "SELECT COUNT(*) c FROM mission_days WHERE user_id = ?", (user_id,)
    ).fetchone()["c"]
    s["mission_weeks"] = conn.execute(
        "SELECT COUNT(*) c FROM mission_weeks WHERE user_id = ?", (user_id,)
    ).fetchone()["c"]
    studio = [
        p for p in progress
        if p["lesson_id"].startswith("studio-") and p["status"] in ("completed", "challenged")
    ]
    s["studio_builds"] = len(studio)
    s["studio_langs"] = len({p["language"] for p in studio})
    s["studio_nohint"] = sum(1 for p in studio if p["no_hints"])
    s["preview_runs"] = s.get("preview_runs", 0)
    s["mistakes_fixed"] = s.get("mistakes_fixed", 0)
    s["lines_passed"] = s.get("lines_passed", 0)
    s["_per_lang"] = per_lang
    s["_aces_per_lang"] = aces_per_lang
    s["_chal_per_lang"] = chal_per_lang
    s["_mastered_per_lang"] = mastered_per_lang
    s["_nohint_per_lang"] = nohint_per_lang
    s["_per_lang_level"] = per_lang_level
    s["_aces_per_lang_level"] = aces_lang_level
    s["_chal_per_lang_level"] = chal_lang_level
    return s


def metric_value(metric: str, scope: str, stats: dict[str, int], conn, user_id: int) -> float:
    if metric == "completed_lesson":
        row = conn.execute(
            "SELECT status FROM lesson_progress WHERE user_id = ? AND lesson_id = ?",
            (user_id, scope),
        ).fetchone()
        return 1 if row and row["status"] == "completed" else 0
    if metric == "aced_lesson":
        row = conn.execute(
            "SELECT best_score FROM lesson_progress WHERE user_id = ? AND lesson_id = ?",
            (user_id, scope),
        ).fetchone()
        return 1 if row and row["best_score"] >= 100 else 0
    if metric == "challenged_lesson":
        row = conn.execute(
            "SELECT status FROM lesson_progress WHERE user_id = ? AND lesson_id = ?",
            (user_id, scope),
        ).fetchone()
        return 1 if row and row["status"] == "challenged" else 0
    if metric == "no_hint_lesson":
        row = conn.execute(
            "SELECT no_hints FROM lesson_progress WHERE user_id = ? AND lesson_id = ?",
            (user_id, scope),
        ).fetchone()
        return 1 if row and row["no_hints"] else 0
    if metric == "mastered_lesson":
        row = conn.execute(
            "SELECT best_score, status FROM lesson_progress WHERE user_id = ? AND lesson_id = ?",
            (user_id, scope),
        ).fetchone()
        return 1 if row and row["best_score"] >= 100 and row["status"] == "challenged" else 0
    if metric == "first_try_lesson":
        row = conn.execute(
            "SELECT attempts FROM lesson_progress WHERE user_id = ? AND lesson_id = ?",
            (user_id, scope),
        ).fetchone()
        return 1 if row and row["attempts"] == 1 and row["best_score"] > 0 else 0
    if metric == "perfect_nohint_lesson":
        row = conn.execute(
            "SELECT best_score, no_hints FROM lesson_progress WHERE user_id = ? AND lesson_id = ?",
            (user_id, scope),
        ).fetchone()
        return 1 if row and row["best_score"] >= 100 and row["no_hints"] else 0
    if metric == "lessons_in":
        return stats.get("_per_lang", {}).get(scope, 0)
    if metric == "aces_in":
        return stats.get("_aces_per_lang", {}).get(scope, 0)
    if metric == "challenges_in":
        return stats.get("_chal_per_lang", {}).get(scope, 0)
    if metric == "mastered_in":
        return stats.get("_mastered_per_lang", {}).get(scope, 0)
    if metric == "nohint_in":
        return stats.get("_nohint_per_lang", {}).get(scope, 0)
    if metric == "lessons_in_level":
        return stats.get("_per_lang_level", {}).get(scope, 0)
    if metric == "aces_in_level":
        return stats.get("_aces_per_lang_level", {}).get(scope, 0)
    if metric == "challenges_in_level":
        return stats.get("_chal_per_lang_level", {}).get(scope, 0)
    if metric == "min_lessons_all_langs":
        per_lang = stats.get("_per_lang", {})
        return min((per_lang.get(l, 0) for l in LANGUAGES), default=0)
    if metric == "langs_with_ten":
        per_lang = stats.get("_per_lang", {})
        return sum(1 for l in LANGUAGES if per_lang.get(l, 0) >= 10)
    if metric == "active_days":
        return stats.get("_active_days", 0)
    if metric == "is_public":
        return stats.get("is_public", 0)
    return stats.get(metric, 0)


def evaluate_achievements(conn, user_id: int) -> list[dict[str, Any]]:
    stats = user_stats(conn, user_id)
    user = conn.execute("SELECT is_public FROM users WHERE id = ?", (user_id,)).fetchone()
    stats["is_public"] = user["is_public"] if user else 0
    newly: list[dict[str, Any]] = []
    for item in ach.ACHIEVEMENTS:
        value = metric_value(item.metric, item.scope, stats, conn, user_id)
        if value >= item.target:
            if grant_achievement(conn, user_id, item.id):
                newly.append(item.public())
    return newly


def public_user(conn, user: dict[str, Any], viewer_id: int | None = None) -> dict[str, Any]:
    equipped = {
        r["slot"]: r["item_id"]
        for r in conn.execute("SELECT slot, item_id FROM equipped WHERE user_id = ?", (user["id"],)).fetchall()
    }
    for slot in shop.SLOTS:
        equipped.setdefault(slot, next((i.id for i in shop.ITEMS if i.slot == slot and "starter" in i.tags), ""))
    earned = conn.execute("SELECT COUNT(*) c FROM achievements WHERE user_id = ?", (user["id"],)).fetchone()["c"]
    online = (now() - user["last_seen"]) <= ONLINE_WINDOW_SECONDS
    is_self = viewer_id == user["id"]
    active_days = [
        r["key"].replace("_active_day_", "")
        for r in conn.execute(
            "SELECT key FROM stats WHERE user_id = ? AND key LIKE '_active_day_%'", (user["id"],)
        ).fetchall()
    ]
    try:
        settings = json.loads(user.get("settings") or "{}")
    except (TypeError, ValueError):
        settings = {}
    rank = rank_payload(conn, user)
    mission_counts = missions_payload(conn, user)["counts"] if is_self else {}
    onboarding = onboarding_dict(conn, user["id"])
    return {
        "id": user["id"],
        "username": user["username"],
        "email": user.get("email", "") if is_self else "",
        "pfp": user["pfp"],
        "pfpColor": user["pfp_color"],
        "bio": user["bio"] if (is_self or user["is_public"]) else "",
        "books": user["books"] if is_self else None,
        "xp": user["xp"],
        "streak": user["streak"],
        "activeDays": active_days,
        "streakDay": user.get("streak_day") or "",
        "achievements": earned,
        "online": online,
        "public": bool(user["is_public"]),
        "superUntil": user["super_until"],
        "superActive": user["super_until"] > now(),
        "equipped": equipped,
        "joined": user["created_at"],
        "rank": rank,
        "rankId": rank["rank"]["id"],
        "rankPoints": rank["points"],
        "accent": user.get("accent") or "blue",
        "banner": user.get("banner") or "grid",
        "title": user.get("title") or "",
        "settings": settings,
        "missions": mission_counts,
        "onboarded": onboarding.get("completed", False),
        "onboarding": onboarding,
        "hasPassword": True,
        "legacy": False,
        "inventory": [
            r["item_id"] for r in conn.execute(
                "SELECT item_id FROM inventory WHERE user_id = ?", (user["id"],)
            ).fetchall()
        ] if is_self else [],
    }


def public_item_map() -> dict[str, dict[str, Any]]:
    return {i.id: i.public() for i in shop.ITEMS}


def check_daily_streak(conn, user_id: int) -> int:
    """Advance the streak at most once per calendar day when the user shows up."""
    row = conn.execute("SELECT streak, streak_day FROM users WHERE id = ?", (user_id,)).fetchone()
    today = time.strftime("%Y-%m-%d", time.localtime())
    streak = row["streak"]
    last = row["streak_day"] or ""
    if last == today:
        return streak
    yesterday = time.strftime("%Y-%m-%d", time.localtime(now() - 86400))
    if last == "":
        streak = max(streak, 1)
    elif last == yesterday:
        streak += 1
    else:
        streak = 1
    conn.execute("UPDATE users SET streak = ?, streak_day = ? WHERE id = ?", (streak, today, user_id))
    return streak


def record_active_day(conn, user_id: int) -> None:
    """Count each distinct calendar day the user showed up on."""
    today = time.strftime("%Y-%m-%d", time.localtime())
    key = "_active_day_" + today
    existing = conn.execute(
        "SELECT 1 FROM stats WHERE user_id = ? AND key = ?", (user_id, key)
    ).fetchone()
    if existing:
        return
    conn.execute(
        "INSERT OR IGNORE INTO stats (user_id, key, value) VALUES (?, ?, 1)", (user_id, key)
    )
    bump_stat(conn, user_id, "active_days", 1)


# --------------------------------------------------------------------- auth
@app.post("/api/auth/register")
def register(body: RegisterIn):
    username = body.username.strip()
    email = body.email.strip().lower()
    if not username.replace("_", "").isalnum():
        raise HTTPException(400, "Username may only contain letters, numbers and underscores.")
    if email and ("@" not in email or "." not in email):
        raise HTTPException(400, "Please enter a valid email address, or leave it blank.")
    with db() as conn:
        exists = conn.execute(
            "SELECT 1 FROM users WHERE username = ? OR email = ?", (username, email)
        ).fetchone()
        if exists:
            raise HTTPException(409, "That username or email is already taken.")
        cur = conn.execute(
            "INSERT INTO users (username, email, password_hash, created_at, last_seen) VALUES (?, ?, ?, ?, ?)",
            (username, email or f"{username}@local.chimcode", hash_password(body.password), now(), now()),
        )
        uid = cur.lastrowid
        for item in shop.STARTER_ITEMS:
            conn.execute(
                "INSERT OR IGNORE INTO inventory (user_id, item_id, owned_at) VALUES (?, ?, ?)",
                (uid, item, now()),
            )
        conn.execute(
            "INSERT INTO stats (user_id, key, value) VALUES (?, 'books_earned', 120) ON CONFLICT DO NOTHING",
            (uid,),
        )
        log_activity(conn, uid, "joined", "created an account")
    return {"token": create_token(uid, username), "username": username}


@app.post("/api/auth/login")
def login(body: LoginIn):
    with db() as conn:
        row = conn.execute(
            "SELECT * FROM users WHERE username = ? OR email = ?",
            (body.username.strip(), body.username.strip().lower()),
        ).fetchone()
        if not row or not verify_password(body.password, row["password_hash"]):
            raise HTTPException(401, "Incorrect username or password.")
        conn.execute("UPDATE users SET last_seen = ? WHERE id = ?", (now(), row["id"]))
    return {"token": create_token(row["id"], row["username"]), "username": row["username"]}


@app.get("/api/me")
def me(user: dict = Depends(current_user)):
    touch(user["id"])
    with db() as conn:
        check_daily_streak(conn, user["id"])
        record_active_day(conn, user["id"])
        fresh = conn.execute("SELECT * FROM users WHERE id = ?", (user["id"],)).fetchone()
        return public_user(conn, dict(fresh), user["id"])


@app.post("/api/heartbeat")
def heartbeat(user: dict = Depends(current_user)):
    touch(user["id"])
    return {"online": True}


# --------------------------------------------------------------------- content
@app.get("/api/catalogue")
def get_catalogue():
    return {
        "languages": catalogue(),
        "achievementTotal": ach.TOTAL_ACHIEVEMENTS,
        "achievementCategories": ach.categories(),
    }


@app.get("/api/languages/{lang_id}")
def get_language(lang_id: str):
    lang = LANGUAGES.get(lang_id)
    if not lang:
        raise HTTPException(404, "Unknown language")
    return lang.public()


@app.get("/api/lessons/{lesson_id}")
def get_lesson(lesson_id: str, user: dict = Depends(current_user)):
    lesson = find_lesson(lesson_id)
    if not lesson:
        raise HTTPException(404, "Unknown lesson")
    with db() as conn:
        row = conn.execute(
            "SELECT status, best_score FROM lesson_progress WHERE user_id = ? AND lesson_id = ?",
            (user["id"], lesson_id),
        ).fetchone()
        super_active = conn.execute("SELECT super_until FROM users WHERE id = ?", (user["id"],)).fetchone()[
            "super_until"
        ] > now()
    data = lesson.full()
    data["progress"] = {"status": row["status"], "bestScore": row["best_score"]} if row else None
    data["superDay"] = super_active
    if super_active:
        data["superPlan"] = engine.superday_plan(lesson)
    return data


# --------------------------------------------------------------------- learning
@app.post("/api/submit")
def submit(body: SubmitIn, user: dict = Depends(current_user)):
    lesson = find_lesson(body.lesson_id)
    if not lesson:
        raise HTTPException(404, "Unknown lesson")
    report = engine.grade(lesson, body.code)
    rewards = {"books": 0, "xp": 0, "newAchievements": []}

    with db() as conn:
        touch(user["id"])
        status = "completed" if report["passed"] else "in_progress"
        prev = conn.execute(
            "SELECT status, best_score, attempts FROM lesson_progress WHERE user_id = ? AND lesson_id = ?",
            (user["id"], lesson.id),
        ).fetchone()
        first_pass = report["passed"] and (not prev or prev["status"] not in ("completed", "challenged"))
        best = max(report["score"], prev["best_score"] if prev else 0)
        no_hints = 0 if body.hints_used else (1 if report["passed"] else 0)
        attempts = (prev["attempts"] if prev else 0) + 1
        conn.execute(
            "INSERT INTO lesson_progress (user_id, lesson_id, language, status, best_score, no_hints, attempts, updated_at) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(user_id, lesson_id) DO UPDATE SET "
            "status = CASE WHEN status = 'challenged' THEN 'challenged' "
            "WHEN status = 'completed' OR excluded.status = 'completed' THEN 'completed' "
            "ELSE 'in_progress' END, best_score = MAX(best_score, excluded.best_score), "
            "no_hints = MAX(no_hints, excluded.no_hints), "
            "attempts = attempts + 1, updated_at = excluded.updated_at",
            (user["id"], lesson.id, lesson.language, status, best, no_hints, attempts, now()),
        )
        if body.hints_used:
            bump_stat(conn, user["id"], "hints_used", body.hints_used)
        else:
            bump_stat(conn, user["id"], "no_hint_lessons", 1)
        if body.quiz_correct:
            bump_stat(conn, user["id"], "quiz_correct", body.quiz_correct)
        hour = time.localtime().tm_hour
        if hour >= 0 and hour < 5:
            bump_stat(conn, user["id"], "night_sessions", 1)
        elif hour < 7:
            bump_stat(conn, user["id"], "morning_sessions", 1)

        if first_pass:
            gained_books = 20 + lesson.minutes
            gained_xp = 50 + lesson.minutes * 5
            add_books(conn, user["id"], gained_books)
            conn.execute("UPDATE users SET xp = xp + ? WHERE id = ?", (gained_xp, user["id"]))
            bump_stat(conn, user["id"], "xp", gained_xp)
            bump_stat(conn, user["id"], "lessons_completed", 1)
            bump_stat(conn, user["id"], "lines_passed", len([l for l in body.code.splitlines() if l.strip()]))
            if report["score"] >= 100:
                bump_stat(conn, user["id"], "perfect_scores", 1)
            rewards["books"] = gained_books
            rewards["xp"] = gained_xp
            log_activity(conn, user["id"], "lesson", f"completed {lesson.title}")
        elif report["passed"]:
            rewards["repeated"] = True

        rank_result = award_rank(conn, user, lesson, report, body.hints_used, attempts, False, first_pass)
        rewards["newAchievements"] = evaluate_achievements(conn, user["id"])
        fresh = conn.execute("SELECT * FROM users WHERE id = ?", (user["id"],)).fetchone()
        rank = rank_payload(conn, dict(fresh))
        missions = missions_payload(conn, dict(fresh))

    return {**report, "rewards": rewards, "rank": rank, "missions": missions}


@app.post("/api/analyze")
def analyze_only(body: BotIn, user: dict = Depends(current_user)):
    """Static analysis only: no progress, rewards or side effects."""
    lesson = find_lesson(body.lesson_id)
    if not lesson:
        raise HTTPException(404, "Unknown lesson")
    return engine.grade(lesson, body.code)


def _normalise(code: str) -> str:
    return " ".join(str(code or "").replace("\r\n", "\n").split())


def _challenge_valid(lesson, code: str) -> bool:
    """A challenge must be a real attempt, not the starter or the example."""
    norm = _normalise(code)
    if not norm:
        return False
    for scaffold in (lesson.challenge_starter, lesson.example, lesson.starter):
        if scaffold and norm == _normalise(scaffold):
            return False
    return True


@app.post("/api/challenge")
def challenge(body: SubmitIn, user: dict = Depends(current_user)):
    lesson = find_lesson(body.lesson_id)
    if not lesson:
        raise HTTPException(404, "Unknown lesson")
    report = engine.grade(lesson, body.code)
    valid = _challenge_valid(lesson, body.code)
    rewards = {"books": 0, "xp": 0, "repeated": False, "needsChange": False, "newAchievements": []}
    with db() as conn:
        touch(user["id"])
        prev = conn.execute(
            "SELECT status, best_score, no_hints, attempts FROM lesson_progress WHERE user_id = ? AND lesson_id = ?",
            (user["id"], lesson.id),
        ).fetchone()
        already_paid = bool(prev and prev["status"] == "challenged")
        attempts = (prev["attempts"] if prev else 0) + 1
        no_hints = (prev["no_hints"] if prev else 0) or (1 if report["passed"] and not body.hints_used else 0)
        if report["passed"] and valid:
            conn.execute(
                "INSERT INTO lesson_progress (user_id, lesson_id, language, status, best_score, no_hints, attempts, updated_at) "
                "VALUES (?, ?, ?, 'challenged', ?, ?, ?, ?) ON CONFLICT(user_id, lesson_id) DO UPDATE SET "
                "status = 'challenged', best_score = MAX(best_score, excluded.best_score), "
                "no_hints = MAX(no_hints, excluded.no_hints), attempts = MAX(attempts, excluded.attempts), "
                "updated_at = excluded.updated_at",
                (user["id"], lesson.id, lesson.language, report["score"], no_hints, attempts, now()),
            )
            if already_paid:
                rewards["repeated"] = True
            else:
                rewards["books"] = 45
                rewards["xp"] = 120
                add_books(conn, user["id"], 45)
                conn.execute("UPDATE users SET xp = xp + 120 WHERE id = ?", (user["id"],))
                bump_stat(conn, user["id"], "xp", 120)
                bump_stat(conn, user["id"], "challenges_completed", 1)
                bump_stat(conn, user["id"], "lines_passed", len([l for l in body.code.splitlines() if l.strip()]))
                log_activity(conn, user["id"], "challenge", f"beat the challenge for {lesson.title}")
            first_pass = not already_paid
        elif report["passed"] and not valid:
            rewards["needsChange"] = True
            first_pass = False
        else:
            first_pass = False
        award_rank(conn, user, lesson, report, body.hints_used, attempts, True, first_pass)
        rewards["newAchievements"] = evaluate_achievements(conn, user["id"])
        fresh = conn.execute("SELECT * FROM users WHERE id = ?", (user["id"],)).fetchone()
        rank = rank_payload(conn, dict(fresh))
        missions = missions_payload(conn, dict(fresh))
    return {**report, "rewards": rewards, "rank": rank, "missions": missions}


@app.post("/api/quiz")
def quiz(body: QuizIn, user: dict = Depends(current_user)):
    lesson = find_lesson(body.lesson_id)
    if not lesson or not lesson.quiz:
        raise HTTPException(404, "No quiz for this lesson")
    correct = body.option == lesson.quiz.answer
    with db() as conn:
        touch(user["id"])
        if correct:
            bump_stat(conn, user["id"], "quiz_correct", 1)
            add_books(conn, user["id"], 5)
            conn.execute("UPDATE users SET xp = xp + 15 WHERE id = ?", (user["id"],))
            bump_stat(conn, user["id"], "xp", 15)
        newly = evaluate_achievements(conn, user["id"])
    return {"correct": correct, "answer": lesson.quiz.answer, "explanation": lesson.quiz.explanation,
            "newAchievements": newly}


@app.post("/api/bot/help")
def bot_help(body: BotIn, user: dict = Depends(current_user)):
    lesson = find_lesson(body.lesson_id)
    if not lesson:
        raise HTTPException(404, "Unknown lesson")
    with db() as conn:
        touch(user["id"])
        bump_stat(conn, user["id"], "bot_helps", 1)
        newly = evaluate_achievements(conn, user["id"])
    reply = engine.bot_explain(lesson, body.code, body.question)
    reply["newAchievements"] = newly
    return reply


@app.get("/api/bot/walkthrough/{lesson_id}")
def bot_walkthrough(lesson_id: str, user: dict = Depends(current_user)):
    lesson = find_lesson(lesson_id)
    if not lesson:
        raise HTTPException(404, "Unknown lesson")
    return engine.walkthrough(lesson)


# --------------------------------------------------------------------- super day
@app.post("/api/superday/buy")
def buy_superday(user: dict = Depends(current_user)):
    with db() as conn:
        row = conn.execute("SELECT books, super_until FROM users WHERE id = ?", (user["id"],)).fetchone()
        if row["super_until"] > now():
            return {"active": True, "until": row["super_until"], "message": "A Super Day is already running."}
        if row["books"] < SUPER_DAY_COST:
            raise HTTPException(400, f"Super Days cost {SUPER_DAY_COST} Books.")
        conn.execute("UPDATE users SET books = books - ?, super_until = ? WHERE id = ?",
                     (SUPER_DAY_COST, now() + 86400, user["id"]))
        bump_stat(conn, user["id"], "books_spent", SUPER_DAY_COST)
        bump_stat(conn, user["id"], "super_days", 1)
        log_activity(conn, user["id"], "superday", "activated a Super Day")
        newly = evaluate_achievements(conn, user["id"])
    return {"active": True, "until": now() + 86400, "newAchievements": newly}


@app.post("/api/superday/log")
def log_superday(body: dict, user: dict = Depends(current_user)):
    minutes = int(body.get("minutes", 0))
    with db() as conn:
        bump_stat(conn, user["id"], "super_minutes", minutes)
        newly = evaluate_achievements(conn, user["id"])
    return {"newAchievements": newly}


# --------------------------------------------------------------------- progress
@app.get("/api/progress")
def progress(user: dict = Depends(current_user)):
    with db() as conn:
        rows = conn.execute(
            "SELECT lesson_id, language, status, best_score, updated_at FROM lesson_progress WHERE user_id = ?",
            (user["id"],),
        ).fetchall()
        earned = {r["achievement_id"] for r in conn.execute(
            "SELECT achievement_id FROM achievements WHERE user_id = ?", (user["id"],)).fetchall()}
        stats = user_stats(conn, user["id"])
    return {
        "progress": [dict(r) for r in rows],
        "earned": sorted(earned),
        "stats": {k: v for k, v in stats.items() if not k.startswith("_")},
    }


@app.get("/api/achievements")
def achievements(user: dict = Depends(current_user)):
    with db() as conn:
        rows = conn.execute(
            "SELECT achievement_id, earned_at FROM achievements WHERE user_id = ?", (user["id"],)
        ).fetchall()
    earned = {r["achievement_id"]: r["earned_at"] for r in rows}
    items = []
    for item in ach.ACHIEVEMENTS:
        data = item.public()
        data["earned"] = item.id in earned
        data["earnedAt"] = earned.get(item.id)
        items.append(data)
    return {"total": ach.TOTAL_ACHIEVEMENTS, "earned": len(earned), "categories": ach.categories(), "achievements": items}


# --------------------------------------------------------------------- shop
@app.get("/api/shop")
def get_shop(user: dict = Depends(current_user)):
    with db() as conn:
        owned = {r["item_id"] for r in conn.execute(
            "SELECT item_id FROM inventory WHERE user_id = ?", (user["id"],)).fetchall()}
        equipped = {r["slot"]: r["item_id"] for r in conn.execute(
            "SELECT slot, item_id FROM equipped WHERE user_id = ?", (user["id"],)).fetchall()}
        books = conn.execute("SELECT books FROM users WHERE id = ?", (user["id"],)).fetchone()["books"]
    payload = shop.shop_payload()
    for item in payload["items"]:
        item["owned"] = item["id"] in owned or item["price"] == 0
        item["equipped"] = equipped.get(item["slot"]) == item["id"]
    for slot in shop.SLOTS:
        equipped.setdefault(slot, next((i.id for i in shop.ITEMS if i.slot == slot and "starter" in i.tags), ""))
    return {**payload, "owned": sorted(owned), "equipped": equipped, "books": books,
            "superDayCost": SUPER_DAY_COST}


@app.post("/api/shop/buy/{item_id}")
def buy_item(item_id: str, user: dict = Depends(current_user)):
    item = shop.ITEM_INDEX.get(item_id)
    if not item:
        raise HTTPException(404, "Unknown item")
    with db() as conn:
        owned = conn.execute(
            "SELECT 1 FROM inventory WHERE user_id = ? AND item_id = ?", (user["id"], item_id)
        ).fetchone()
        if owned or item.price == 0:
            conn.execute("INSERT OR IGNORE INTO inventory (user_id, item_id, owned_at) VALUES (?, ?, ?)",
                         (user["id"], item_id, now()))
            return {"owned": True, "message": "Already yours."}
        books = conn.execute("SELECT books FROM users WHERE id = ?", (user["id"],)).fetchone()["books"]
        if books < item.price:
            raise HTTPException(400, "Not enough Books.")
        conn.execute("UPDATE users SET books = books - ? WHERE id = ?", (item.price, user["id"]))
        conn.execute("INSERT INTO inventory (user_id, item_id, owned_at) VALUES (?, ?, ?)",
                     (user["id"], item_id, now()))
        bump_stat(conn, user["id"], "books_spent", item.price)
        newly = evaluate_achievements(conn, user["id"])
    return {"owned": True, "books": books - item.price, "newAchievements": newly}


@app.post("/api/shop/equip/{item_id}")
def equip_item(item_id: str, user: dict = Depends(current_user)):
    item = shop.ITEM_INDEX.get(item_id)
    if not item:
        raise HTTPException(404, "Unknown item")
    with db() as conn:
        owned = conn.execute(
            "SELECT 1 FROM inventory WHERE user_id = ? AND item_id = ?", (user["id"], item_id)
        ).fetchone()
        if not owned and item.price > 0:
            raise HTTPException(403, "You do not own this item.")
        conn.execute(
            "INSERT INTO equipped (user_id, slot, item_id) VALUES (?, ?, ?) "
            "ON CONFLICT(user_id, slot) DO UPDATE SET item_id = excluded.item_id",
            (user["id"], item.slot, item_id),
        )
    return {"equipped": {item.slot: item_id}}


@app.post("/api/shop/unequip/{slot}")
def unequip_item(slot: str, user: dict = Depends(current_user)):
    if slot not in shop.SLOTS:
        raise HTTPException(404, "Unknown slot")
    with db() as conn:
        conn.execute("DELETE FROM equipped WHERE user_id = ? AND slot = ?", (user["id"], slot))
    return {"ok": True}


# --------------------------------------------------------------------- profile
@app.post("/api/profile")
def update_profile(body: ProfileIn, user: dict = Depends(current_user)):
    with db() as conn:
        fields, values = [], []
        if body.pfp is not None:
            item = shop.ITEM_INDEX.get(body.pfp)
            owned = conn.execute(
                "SELECT 1 FROM inventory WHERE user_id = ? AND item_id = ?", (user["id"], body.pfp)
            ).fetchone()
            if item and item.price > 0 and not owned:
                raise HTTPException(403, "You do not own that avatar.")
            fields.append("pfp = ?"); values.append(body.pfp)
        if body.pfp_color is not None:
            fields.append("pfp_color = ?"); values.append(body.pfp_color)
        if body.bio is not None:
            fields.append("bio = ?"); values.append(body.bio[:280])
        if body.is_public is not None:
            fields.append("is_public = ?"); values.append(1 if body.is_public else 0)
        if body.accent is not None:
            fields.append("accent = ?"); values.append(body.accent[:24])
        if body.banner is not None:
            fields.append("banner = ?"); values.append(body.banner[:32])
        if body.title is not None:
            fields.append("title = ?"); values.append(body.title[:40])
        if fields:
            values.append(user["id"])
            conn.execute(f"UPDATE users SET {', '.join(fields)} WHERE id = ?", values)
            bump_stat(conn, user["id"], "profile_edits", 1)
            newly = evaluate_achievements(conn, user["id"])
        else:
            newly = []
        row = conn.execute("SELECT * FROM users WHERE id = ?", (user["id"],)).fetchone()
        result = public_user(conn, dict(row), user["id"])
    return {**result, "newAchievements": newly}


@app.post("/api/username")
def change_username(body: dict, user: dict = Depends(current_user)):
    new_name = str(body.get("username", "")).strip()
    if len(new_name) < 3 or len(new_name) > 20 or not new_name.replace("_", "").isalnum():
        raise HTTPException(400, "Usernames are 3-20 letters, numbers or underscores.")
    with db() as conn:
        taken = conn.execute("SELECT 1 FROM users WHERE username = ? AND id != ?", (new_name, user["id"])).fetchone()
        if taken:
            raise HTTPException(409, "That username is already taken.")
        conn.execute("UPDATE users SET username = ? WHERE id = ?", (new_name, user["id"]))
        row = conn.execute("SELECT * FROM users WHERE id = ?", (user["id"],)).fetchone()
        result = public_user(conn, dict(row), user["id"])
    return {**result, "token": create_token(user["id"], new_name)}


@app.post("/api/onboarding")
def onboarding(body: OnboardingIn, user: dict = Depends(current_user)):
    with db() as conn:
        existing = conn.execute(
            "SELECT completed_at FROM onboarding WHERE user_id = ?", (user["id"],)
        ).fetchone()
        first_time = not existing or not existing["completed_at"]
        conn.execute(
            "INSERT INTO onboarding (user_id, goal, experience, languages, hours, motivation, completed_at) "
            "VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET goal = excluded.goal, "
            "experience = excluded.experience, languages = excluded.languages, hours = excluded.hours, "
            "motivation = excluded.motivation, completed_at = excluded.completed_at",
            (user["id"], body.goal, body.experience, ",".join(body.languages), body.hours, body.motivation, now()),
        )
        fresh = conn.execute("SELECT * FROM users WHERE id = ?", (user["id"],)).fetchone()
        if int(fresh["skill_points"] or 0) == 0 and not fresh["calibration"]:
            points = 450 if body.experience == "professional" else 150 if body.experience == "some" else 0
            conn.execute("UPDATE users SET skill_points = ?, skill_rank = ? WHERE id = ?",
                         (points, rank_defs.rank_for(points)["id"], user["id"]))
        if first_time:
            add_books(conn, user["id"], 50)
            conn.execute("UPDATE users SET xp = xp + 30 WHERE id = ?", (user["id"],))
            bump_stat(conn, user["id"], "xp", 30)
        newly = evaluate_achievements(conn, user["id"])
        fresh = conn.execute("SELECT * FROM users WHERE id = ?", (user["id"],)).fetchone()
        me = public_user(conn, dict(fresh), user["id"])
    return {"ok": True, "books": 50 if first_time else 0, "newAchievements": newly,
            "rank": me["rank"], "me": me}


@app.get("/api/onboarding")
def get_onboarding(user: dict = Depends(current_user)):
    with db() as conn:
        row = conn.execute("SELECT * FROM onboarding WHERE user_id = ?", (user["id"],)).fetchone()
    if not row:
        return {"completed": False}
    data = dict(row)
    data["languages"] = [l for l in data["languages"].split(",") if l]
    data["completed"] = data["completed_at"] > 0
    return data


@app.post("/api/auth/password")
def change_password(body: PasswordIn, user: dict = Depends(current_user)):
    if not verify_password(body.current, user["password_hash"]):
        raise HTTPException(401, "Current password is incorrect.")
    with db() as conn:
        conn.execute("UPDATE users SET password_hash = ? WHERE id = ?", (hash_password(body.next), user["id"]))
    return {"ok": True}


# --------------------------------------------------------------------- rank / missions
@app.get("/api/rank")
def get_rank(user: dict = Depends(current_user)):
    with db() as conn:
        fresh = conn.execute("SELECT * FROM users WHERE id = ?", (user["id"],)).fetchone()
        return {**rank_payload(conn, dict(fresh)), "me": public_user(conn, dict(fresh), user["id"])}


@app.post("/api/rank/calibrate")
def calibrate_rank(body: CalibrateIn, user: dict = Depends(current_user)):
    passed = max(0, min(3, body.passed))
    base = 450 if body.experience == "professional" else 150 if body.experience == "some" else 0
    points = base + passed * 50 + (50 if passed == 3 else 0)
    with db() as conn:
        conn.execute(
            "UPDATE users SET skill_points = MAX(skill_points, ?), skill_rank = ?, calibration = ? WHERE id = ?",
            (points, rank_defs.rank_for(points)["id"], json.dumps({"passed": passed, "total": 3, "experience": body.experience}), user["id"]),
        )
        newly = evaluate_achievements(conn, user["id"])
        fresh = conn.execute("SELECT * FROM users WHERE id = ?", (user["id"],)).fetchone()
        return {"rank": rank_payload(conn, dict(fresh)), "newAchievements": newly,
                "me": public_user(conn, dict(fresh), user["id"])}


@app.get("/api/missions")
def get_missions(user: dict = Depends(current_user)):
    with db() as conn:
        fresh = conn.execute("SELECT * FROM users WHERE id = ?", (user["id"],)).fetchone()
        return missions_payload(conn, dict(fresh))


@app.post("/api/missions/claim")
def claim_mission(body: MissionClaimIn, user: dict = Depends(current_user)):
    with db() as conn:
        fresh = conn.execute("SELECT * FROM users WHERE id = ?", (user["id"],)).fetchone()
        current = dict(fresh)
        payload = missions_payload(conn, current)
        mission = next((m for m in payload["missions"] if m["id"] == body.id), None)
        if not mission:
            raise HTTPException(404, "That mission is not active.")
        if mission["claimed"]:
            raise HTTPException(409, "Mission already claimed.")
        if mission["progress"] < mission["target"]:
            raise HTTPException(400, "Mission is not complete yet.")
        period = mission["period"]
        conn.execute(
            "INSERT OR IGNORE INTO mission_claims (user_id, mission_id, period, claimed_at) VALUES (?, ?, ?, ?)",
            (user["id"], mission["id"], period, now()),
        )
        add_books(conn, user["id"], mission["books"])
        conn.execute("UPDATE users SET xp = xp + ? WHERE id = ?", (mission["xp"], user["id"]))
        bump_stat(conn, user["id"], "xp", mission["xp"])
        bump_stat(conn, user["id"], "missions_claimed", 1)
        conn.execute("INSERT OR IGNORE INTO mission_days (user_id, day) VALUES (?, ?)",
                     (user["id"], time.strftime("%Y-%m-%d", time.gmtime())))
        if mission["cadence"] == "weekly":
            weekly = [m for m in missions_payload(conn, current)["missions"] if m["cadence"] == "weekly"]
            if weekly and all(m["claimed"] for m in weekly):
                conn.execute("INSERT OR IGNORE INTO mission_weeks (user_id, week) VALUES (?, ?)",
                             (user["id"], time.strftime("%G-W%V", time.gmtime())))
        log_activity(conn, user["id"], "mission", f"claimed {mission['title']}")
        newly = evaluate_achievements(conn, user["id"])
        fresh = conn.execute("SELECT * FROM users WHERE id = ?", (user["id"],)).fetchone()
        return {"claimed": True, "books": mission["books"], "xp": mission["xp"],
                "newAchievements": newly, "missions": missions_payload(conn, dict(fresh)),
                "me": public_user(conn, dict(fresh), user["id"])}


@app.post("/api/events")
def track_event(body: EventIn, user: dict = Depends(current_user)):
    amount = max(0, body.amount)
    kind = body.kind
    if kind not in ("preview_run", "mistake_fixed", "line_passed", "challenge_win", "lesson_minutes"):
        raise HTTPException(400, "Unknown event kind.")
    with db() as conn:
        fresh = conn.execute("SELECT * FROM users WHERE id = ?", (user["id"],)).fetchone()
        current = dict(fresh)
        if kind == "preview_run":
            bump_stat(conn, user["id"], "preview_runs", amount)
            for cadence in mission_defs.CADENCES:
                bump_counter(conn, user["id"], period_key(cadence), "preview_runs", amount)
        elif kind == "mistake_fixed":
            bump_stat(conn, user["id"], "mistakes_fixed", amount)
            for cadence in mission_defs.CADENCES:
                bump_counter(conn, user["id"], period_key(cadence), "mistakes_fixed", amount)
        elif kind == "line_passed":
            bump_stat(conn, user["id"], "lines_passed", amount)
            for cadence in mission_defs.CADENCES:
                bump_counter(conn, user["id"], period_key(cadence), "lines_passed", amount)
        elif kind == "challenge_win":
            bump_counter(conn, user["id"], period_key("daily"), "challenges_today", amount)
        elif kind == "lesson_minutes":
            bump_counter(conn, user["id"], period_key("weekly"), "minutes_week", amount)
        newly = evaluate_achievements(conn, user["id"])
        fresh = conn.execute("SELECT * FROM users WHERE id = ?", (user["id"],)).fetchone()
        return {"ok": True, "newAchievements": newly,
                "missions": missions_payload(conn, dict(fresh)),
                "me": public_user(conn, dict(fresh), user["id"])}


# --------------------------------------------------------------------- sync
@app.get("/api/sync/export")
def export_sync(user: dict = Depends(current_user)):
    with db() as conn:
        fresh = conn.execute("SELECT * FROM users WHERE id = ?", (user["id"],)).fetchone()
        return {"snapshot": snapshot_for_user(conn, dict(fresh))}


@app.post("/api/sync")
def sync_in(body: SyncIn, user: dict = Depends(current_user)):
    with db() as conn:
        fresh = conn.execute("SELECT * FROM users WHERE id = ?", (user["id"],)).fetchone()
        merge_snapshot(conn, dict(fresh), body.snapshot)
        fresh = conn.execute("SELECT * FROM users WHERE id = ?", (user["id"],)).fetchone()
        return {"me": public_user(conn, dict(fresh), user["id"])}


# --------------------------------------------------------------------- social
@app.get("/api/users")
def list_users(user: dict = Depends(current_user)):
    with db() as conn:
        rows = conn.execute(
            "SELECT * FROM users WHERE id != ? AND is_public = 1 ORDER BY last_seen DESC LIMIT 60",
            (user["id"],),
        ).fetchall()
        out = []
        for row in rows:
            out.append(public_user(conn, dict(row), user["id"]))
        me_friends = {r["friend_id"] for r in conn.execute(
            "SELECT friend_id FROM friendships WHERE user_id = ?", (user["id"],)).fetchall()}
        me_follows = {r["followee_id"] for r in conn.execute(
            "SELECT followee_id FROM follows WHERE follower_id = ?", (user["id"],)).fetchall()}
    for item in out:
        item["isFriend"] = item["id"] in me_friends
        item["isFollowing"] = item["id"] in me_follows
    return {"users": out}


@app.get("/api/users/{username}")
def get_user(username: str, viewer: dict = Depends(optional_user)):
    with db() as conn:
        row = conn.execute("SELECT * FROM users WHERE username = ?", (username,)).fetchone()
        if not row:
            raise HTTPException(404, "User not found")
        user = dict(row)
        if not user["is_public"] and (not viewer or viewer["id"] != user["id"]):
            raise HTTPException(403, "This profile is private.")
        profile = public_user(conn, user, viewer["id"] if viewer else None)
        earned = conn.execute(
            "SELECT achievement_id, earned_at FROM achievements WHERE user_id = ? ORDER BY earned_at DESC",
            (user["id"],),
        ).fetchall()
        profile["achievementList"] = [
            {**ach.ACHIEVEMENT_INDEX[r["achievement_id"]].public(), "earnedAt": r["earned_at"]}
            for r in earned if r["achievement_id"] in ach.ACHIEVEMENT_INDEX
        ]
        profile["progress"] = [dict(r) for r in conn.execute(
            "SELECT lesson_id, language, status, best_score FROM lesson_progress WHERE user_id = ?",
            (user["id"],)).fetchall()]
        profile["followers"] = conn.execute(
            "SELECT COUNT(*) c FROM follows WHERE followee_id = ?", (user["id"],)).fetchone()["c"]
        profile["following"] = conn.execute(
            "SELECT COUNT(*) c FROM follows WHERE follower_id = ?", (user["id"],)).fetchone()["c"]
        if viewer:
            profile["isFollowing"] = bool(conn.execute(
                "SELECT 1 FROM follows WHERE follower_id = ? AND followee_id = ?",
                (viewer["id"], user["id"])).fetchone())
            profile["isFriend"] = bool(conn.execute(
                "SELECT 1 FROM friendships WHERE user_id = ? AND friend_id = ?",
                (viewer["id"], user["id"])).fetchone())
    return profile


@app.post("/api/follow/{username}")
def follow(username: str, user: dict = Depends(current_user)):
    with db() as conn:
        target = conn.execute("SELECT id FROM users WHERE username = ?", (username,)).fetchone()
        if not target or target["id"] == user["id"]:
            raise HTTPException(404, "User not found")
        existing = conn.execute(
            "SELECT 1 FROM follows WHERE follower_id = ? AND followee_id = ?", (user["id"], target["id"])
        ).fetchone()
        if existing:
            conn.execute("DELETE FROM follows WHERE follower_id = ? AND followee_id = ?",
                         (user["id"], target["id"]))
            state = False
        else:
            conn.execute("INSERT INTO follows (follower_id, followee_id, created_at) VALUES (?, ?, ?)",
                         (user["id"], target["id"], now()))
            state = True
        evaluate_achievements(conn, user["id"])
    return {"following": state}


@app.post("/api/friends/{username}")
def toggle_friend(username: str, user: dict = Depends(current_user)):
    with db() as conn:
        target = conn.execute("SELECT id FROM users WHERE username = ?", (username,)).fetchone()
        if not target or target["id"] == user["id"]:
            raise HTTPException(404, "User not found")
        existing = conn.execute(
            "SELECT 1 FROM friendships WHERE user_id = ? AND friend_id = ?", (user["id"], target["id"])
        ).fetchone()
        if existing:
            conn.execute("DELETE FROM friendships WHERE (user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?)",
                         (user["id"], target["id"], target["id"], user["id"]))
            state = False
        else:
            conn.execute("INSERT OR IGNORE INTO friendships (user_id, friend_id, created_at) VALUES (?, ?, ?)",
                         (user["id"], target["id"], now()))
            conn.execute("INSERT OR IGNORE INTO friendships (user_id, friend_id, created_at) VALUES (?, ?, ?)",
                         (target["id"], user["id"], now()))
            state = True
        evaluate_achievements(conn, user["id"])
    return {"friends": state}


@app.get("/api/leaderboard")
def leaderboard(user: dict = Depends(current_user)):
    with db() as conn:
        rows = conn.execute(
            "SELECT u.*, (SELECT COUNT(*) FROM achievements a WHERE a.user_id = u.id) AS ach_count "
            "FROM users u WHERE u.is_public = 1 ORDER BY u.xp DESC LIMIT 25"
        ).fetchall()
        out = []
        for i, row in enumerate(rows, start=1):
            data = public_user(conn, dict(row), user["id"])
            data["position"] = i
            data["achievements"] = row["ach_count"]
            out.append(data)
    return {"leaders": out}


@app.get("/api/feed")
def feed(user: dict = Depends(current_user)):
    with db() as conn:
        rows = conn.execute(
            "SELECT a.*, u.username, u.pfp, u.pfp_color FROM activity a JOIN users u ON u.id = a.user_id "
            "WHERE u.is_public = 1 ORDER BY a.created_at DESC LIMIT 40"
        ).fetchall()
    return {"feed": [dict(r) for r in rows]}


@app.get("/api/health")
def health():
    return {"status": "ok", "version": 2, "achievements": ach.TOTAL_ACHIEVEMENTS,
            "languages": len(LANGUAGES), "lessons": len(LESSON_INDEX)}


# --------------------------------------------------------------------- frontend
if FRONTEND_DIR.exists():
    @app.get("/")
    def index():
        return FileResponse(FRONTEND_DIR / "index.html")

    app.mount("/", StaticFiles(directory=FRONTEND_DIR, html=True), name="frontend")
