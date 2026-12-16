"""Runtime configuration for the ChimCode server."""
from __future__ import annotations

import os
import secrets
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = Path(os.environ.get("CHIMCODE_DATA_DIR", BASE_DIR / "data"))
DATA_DIR.mkdir(parents=True, exist_ok=True)

DB_PATH = DATA_DIR / "chimcode.db"

ENV = os.environ.get("CHIMCODE_ENV", "development").lower()
IS_PRODUCTION = ENV in ("production", "prod")

# A random secret is convenient for local runs, but sessions would reset on
# restart and an ephemeral key is not acceptable for a real deployment.
_SECRET = os.environ.get("CHIMCODE_SECRET_KEY")
if IS_PRODUCTION and not _SECRET:
    raise RuntimeError("CHIMCODE_SECRET_KEY must be set when CHIMCODE_ENV=production")
SECRET_KEY = _SECRET or secrets.token_urlsafe(48)
JWT_ALGORITHM = "HS256"
JWT_EXPIRE_HOURS = int(os.environ.get("CHIMCODE_JWT_HOURS", "720"))

# The frontend is served from this same process, so same-origin by default.
ALLOWED_ORIGINS = os.environ.get("CHIMCODE_ORIGINS", "*").split(",")

ONLINE_WINDOW_SECONDS = 90
SUPER_DAY_COST = int(os.environ.get("CHIMCODE_SUPERDAY_COST", "250"))
