# ChimCode Cloud

ChimCode is offline-first. The Android app and the static web build work with no
server at all. A cloud instance is optional: it adds one account across devices,
a real REST API, and a place to push and pull progress.

## The honest limit

This repository ships a **deployable** service. It does **not** host a 24/7
instance for you. No provider account, payment method or domain exists in this
project, and a process started on a development machine would not survive it.
The deploy files below are the honest maximum: you run them on a provider you
control.

## What you get

- FastAPI + SQLite, with a persistent data directory
- Password hashing (PBKDF2-SHA256), JWT sessions, auth rate limiting
- Security headers, request-size cap, CORS allow-list
- Real accounts, onboarding, rank, missions, achievements, shop, social
- `GET /api/sync/export` and `POST /api/sync` for offline-to-cloud merges
- Dockerfile, Render blueprint, Fly config, Procfile

## Environment variables

| Variable | Required | Meaning |
| --- | --- | --- |
| `CHIMCODE_ENV` | yes in production | Set to `production`. The app refuses to boot without a secret in this mode. |
| `CHIMCODE_SECRET_KEY` | yes in production | Long random string used to sign JWTs. Generate with `python -c "import secrets; print(secrets.token_urlsafe(48))"`. |
| `CHIMCODE_DATA_DIR` | recommended | Directory that holds `chimcode.db`. Mount a persistent volume here. Defaults to `server/data`. |
| `CHIMCODE_ORIGINS` | optional | Comma-separated CORS allow-list. Defaults to `*`. Set your web origin in production. |
| `CHIMCODE_JWT_HOURS` | optional | Session lifetime in hours. Default `720`. |
| `CHIMCODE_SUPERDAY_COST` | optional | Books required for a Super Day. Default `250`. |
| `PORT` | optional | Port for the Procfile/uvicorn command. Default `8000`. |

## Option 1: Docker (any VPS, Fly, Railway, Render, your own box)

```bash
docker build -t chimcode .
docker run -d --name chimcode \
  -p 8000:8000 \
  -e CHIMCODE_ENV=production \
  -e CHIMCODE_SECRET_KEY="$(python3 -c 'import secrets;print(secrets.token_urlsafe(48))')" \
  -e CHIMCODE_DATA_DIR=/data \
  -v chimcode_data:/data \
  --restart unless-stopped \
  chimcode
```

Check it:

```bash
curl http://127.0.0.1:8000/api/health
```

The image runs as a non-root user and has a healthcheck. Put it behind HTTPS
(Caddy, nginx, Traefik, or the provider's TLS) before connecting the app.

## Option 2: Render

1. Push this repository to GitHub.
2. In Render, choose **New → Blueprint** and select the repository. Render reads
   `render.yaml`.
3. The blueprint sets `CHIMCODE_ENV=production`, generates
   `CHIMCODE_SECRET_KEY`, mounts a 1 GB disk at `/data`, and checks
   `/api/health`.
4. Wait for the deploy, then copy the service URL.

Render's free web services spin down when idle. For a genuinely always-on
instance, use a paid instance type. The blueprint uses `plan: starter` for that
reason. The disk is what keeps accounts and progress across deploys.

## Option 3: Fly.io

```bash
fly launch --no-deploy --copy-config
fly volumes create chimcode_data --size 1 --region iad
fly secrets set CHIMCODE_SECRET_KEY="$(python3 -c 'import secrets;print(secrets.token_urlsafe(48))')"
fly deploy
```

`fly.toml` sets `min_machines_running = 1` and `auto_stop_machines = "off"`, so
the machine stays awake. That is the configuration that actually gives you a
24/7 service. It costs money; check current Fly pricing.

## Connect the app

1. Open **Cloud** in the sidebar.
2. Paste the HTTPS URL of your instance.
3. Press **Test connection**. It calls `/api/health`.
4. Sign in, or create the cloud account.
5. Use **Push this device** to upload the local snapshot, or **Pull from cloud**
   to merge the server state back into this device.

Cloud mode is explicit. If the server becomes unreachable, the app falls back
to the offline account instead of trapping the learner on a broken screen.

## What sync merges

`POST /api/sync` is a merge, not a replace:

- best score per lesson is the maximum
- status prefers `challenged` over `completed` over `in_progress`
- achievements and inventory are unions
- stats take the maximum per key
- rank points take the maximum
- mission claims are inserted once
- profile fields use the values in the snapshot

That means a device that has been offline for a week can push without wiping
the work done on another device. It also means deletions do not propagate;
there are no destructive operations in the learner data model.

## Backups

The entire state is one SQLite file in `CHIMCODE_DATA_DIR`. Back it up on a
schedule:

```bash
sqlite3 /data/chimcode.db ".backup '/backups/chimcode-$(date +%F).db'"
```

Keep the backup outside the container and outside the provider's ephemeral
filesystem.

## Security notes

- Always use HTTPS. The app stores a JWT in local storage; plain HTTP exposes it.
- Set a strong `CHIMCODE_SECRET_KEY`. Rotating it invalidates every session.
- Set `CHIMCODE_ORIGINS` to your actual web origin in production.
- The auth endpoints are rate limited to 20 attempts per minute per IP/path.
- The service caps request bodies at 4 MB.
- SQLite is appropriate for a single instance and a small class. If you need
  multiple replicas, move to Postgres before scaling out.
- Preview code runs in a sandboxed iframe on the client. The server never
  executes learner code.

## Tests

```bash
node tools/test_local_backend.js
python3 tools/test_content.py
python3 tools/test_server.py
```

`test_server.py` starts a real uvicorn process on a free port with a temporary
data directory, exercises register → onboarding → rank → missions → submit →
claim → sync → password, and shuts it down.
