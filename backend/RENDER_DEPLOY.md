# Render deployment notes

## Important (plan/SQLite)
- This project uses SQLite. Render's free web service filesystem is **ephemeral** (data can be lost on redeploy/restart).
- Render **Persistent Disk** keeps SQLite data, but disks require a **paid** instance type. I cannot start paid services for you.
- If you stay on free plan: app will work, but DB may reset. For a class demo this may be acceptable; mention it.

## Start command (from backend rootDir)
gunicorn run:app --bind 0.0.0.0:$PORT --workers 2

## Required env vars (set in Render Dashboard, do NOT commit secrets)
- FLASK_SECRET_KEY = (long random secret; Render can generate)
- DATABASE_URL = sqlite:////var/data/app.db   (when disk mounted at /var/data)
  - Free/no-disk fallback: sqlite:///app.db
- CORS_ORIGINS = https://berfinnmdt.github.io
- SESSION_COOKIE_SECURE = true
- SESSION_COOKIE_SAMESITE = None

## After deploy
1. Confirm https://<your-service>.onrender.com/api/health returns {"status":"ok"}
2. Set frontend/config.js -> window.WJ_API_BASE = "https://<your-service>.onrender.com/api";
3. Commit & push frontend/config.js so GitHub Pages redeploys.
