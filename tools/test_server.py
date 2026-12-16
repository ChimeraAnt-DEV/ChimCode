#!/usr/bin/env python3
"""End-to-end HTTP test against a real uvicorn process."""
from __future__ import annotations

import json
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "server"))
from app.curriculum.registry import find_lesson  # noqa: E402


def free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def main() -> int:
    failures: list[str] = []

    def check(name: str, condition: bool, detail: str = "") -> None:
        if condition:
            print("ok  ", name)
        else:
            failures.append(name + (": " + detail if detail else ""))
            print("FAIL", name, detail)

    port = free_port()
    data_dir = tempfile.mkdtemp(prefix="chimcode-test-")
    env = dict(os.environ)
    env.update({
        "CHIMCODE_DATA_DIR": data_dir,
        "CHIMCODE_SECRET_KEY": "test-only-secret-key-not-for-production",
        "CHIMCODE_ENV": "development",
    })
    proc = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(port)],
        cwd=ROOT / "server", env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
    )
    base = f"http://127.0.0.1:{port}/api"

    def call(path: str, method: str = "GET", body: dict | None = None, token: str = ""):
        data = json.dumps(body).encode() if body is not None else None
        req = urllib.request.Request(
            base + path, data=data, method=method,
            headers={"Content-Type": "application/json", **({"Authorization": "Bearer " + token} if token else {})},
        )
        try:
            with urllib.request.urlopen(req, timeout=15) as response:
                return response.status, json.loads(response.read()), dict(response.headers)
        except urllib.error.HTTPError as exc:
            return exc.code, json.loads(exc.read() or b"{}"), dict(exc.headers)

    try:
        healthy = False
        for _ in range(60):
            try:
                status, body, _ = call("/health")
                if status == 200 and body.get("status") == "ok":
                    healthy = True
                    break
            except Exception:
                pass
            time.sleep(0.25)
        check("server boots and reports health", healthy)
        if not healthy:
            raise RuntimeError("server did not boot")

        status, body, headers = call("/health")
        lower = {k.lower(): v for k, v in headers.items()}
        check("security headers", lower.get("x-content-type-options") == "nosniff" and
              lower.get("x-frame-options") == "DENY")
        check("achievement total 700+", body["achievements"] > 700)

        status, reg, _ = call("/auth/register", "POST", {
            "username": "http_test", "email": "http@example.com", "password": "ChimCode2026!",
        })
        check("register", status == 200 and reg.get("username") == "http_test", str(reg)[:120])
        token = reg.get("token", "")
        check("token issued", bool(token))

        status, dup, _ = call("/auth/register", "POST", {
            "username": "http_test", "email": "other@example.com", "password": "ChimCode2026!",
        })
        check("duplicate username rejected", status == 409)

        status, me, _ = call("/me", token=token)
        check("me", status == 200 and me["username"] == "http_test" and me["hasPassword"] is True)
        check("me exposes rank", me["rank"]["rank"]["id"] == "explorer")

        status, ob, _ = call("/onboarding", "POST", {
            "goal": "Websites", "experience": "some", "languages": ["htmlcss"],
            "hours": "30 minutes", "motivation": "build",
        }, token)
        check("onboarding", status == 200 and ob["rank"]["rank"]["name"] == "Apprentice", str(ob)[:160])
        status, ob2, _ = call("/onboarding", "POST", {
            "goal": "Websites", "experience": "some", "languages": ["htmlcss"],
            "hours": "30 minutes", "motivation": "build",
        }, token)
        check("onboarding cannot be farmed", ob2.get("books") == 0)

        status, cal, _ = call("/rank/calibrate", "POST", {"passed": 3, "total": 3, "experience": "some"}, token)
        check("calibration", status == 200 and cal["rank"]["points"] == 350, str(cal)[:120])

        status, missions, _ = call("/missions", token=token)
        check("missions active set", status == 200 and len(missions["missions"]) == 9)

        lesson = find_lesson("studio-html-card")
        status, report, _ = call("/submit", "POST", {"lesson_id": lesson.id, "code": lesson.solution}, token)
        check("studio submit passes", status == 200 and report["passed"] is True, str(report)[:120])
        check("submit returns rank", "rank" in report and report["rank"]["points"] > 350)
        check("achievement icon is a vector name", report["rewards"]["newAchievements"][0]["icon"] == "medal")

        status, missions, _ = call("/missions", token=token)
        claimable = [m for m in missions["missions"] if m["complete"] and not m["claimed"]]
        check("a mission becomes claimable", bool(claimable), str([(m["id"], m["progress"]) for m in missions["missions"]]))
        if claimable:
            status, claim, _ = call("/missions/claim", "POST", {"id": claimable[0]["id"]}, token)
            check("mission claim", status == 200 and claim["claimed"] is True)
            status, again, _ = call("/missions/claim", "POST", {"id": claimable[0]["id"]}, token)
            check("mission claim is idempotent-safe", status == 409)

        for _ in range(10):
            call("/events", "POST", {"kind": "preview_run", "amount": 1}, token)
        status, events, _ = call("/missions", token=token)
        check("events accepted", status == 200)

        status, rank, _ = call("/rank", token=token)
        check("rank endpoint", status == 200 and len(rank["ranks"]) == 5 and rank["history"])

        status, exported, _ = call("/sync/export", token=token)
        snapshot = exported.get("snapshot", {})
        check("sync export", status == 200 and "studio-html-card" in snapshot.get("progress", {}))
        snapshot["books"] = int(snapshot.get("books") or 0) + 25
        snapshot["profile"]["title"] = "Synced"
        status, synced, _ = call("/sync", "POST", {"snapshot": snapshot}, token)
        check("sync import", status == 200 and synced["me"]["title"] == "Synced")

        status, changed, _ = call("/auth/password", "POST", {
            "current": "ChimCode2026!", "next": "NewPassword2026!",
        }, token)
        check("password change", status == 200 and changed.get("ok") is True)
        status, bad, _ = call("/auth/login", "POST", {"username": "http_test", "password": "ChimCode2026!"})
        check("old password rejected", status == 401)
        status, good, _ = call("/auth/login", "POST", {"username": "http_test", "password": "NewPassword2026!"})
        check("new password works", status == 200)

        status, _, _ = call("/me", token="not-a-real-token")
        check("invalid token rejected", status == 401)

        status, _, _ = call("/me")
        check("missing token rejected", status == 401)
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=10)
        except subprocess.TimeoutExpired:
            proc.kill()
        shutil.rmtree(data_dir, ignore_errors=True)

    if failures:
        print(f"\n{len(failures)} FAILURE(S)")
        for failure in failures:
            print(" -", failure)
        return 1
    print("\nALL SERVER TESTS PASSED")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
