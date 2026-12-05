# Weather Journal

A full-stack, secure personal weather journal web application. Users can register, log in, search real-time weather for any city (Open-Meteo API), and save private notes tied to their account. Each user's data is strictly isolated.

## Features
- User registration/login/logout with server-side sessions
- Password hashing with Argon2 (no plaintext passwords)
- Per-user private notes (CRUD) stored in SQLite via SQLAlchemy
- Real-time weather lookup via Open-Meteo (geocoding + forecast) through backend proxy
- Personal dashboard with stats and charts (Chart.js)
- CSRF protection for state-changing API requests
- CORS configured for frontend-backend separation
- Responsive, professional UI

## Tech Stack
- **Frontend:** HTML, CSS, Vanilla JavaScript, Chart.js (CDN)
- **Backend:** Python, Flask, Flask-SQLAlchemy, Flask-WTF (CSRF), Flask-Cors
- **Database:** SQLite (local/runtime; not committed)
- **Auth:** Argon2 password hashing, secure session cookies
- **External API:** [Open-Meteo](https://open-meteo.com/) (no API key required)

## Project Structure
```text
weather-journal/
  backend/
    app/
      __init__.py        # App factory, CORS, config
      auth.py            # Register/login/logout/me, session auth
      extensions.py      # db, csrf
      models.py          # User, WeatherNote (per-user ownership)
      routes.py          # Weather proxy + notes CRUD + stats (protected)
    requirements.txt
    run.py
    .env.example
  frontend/
    index.html           # Landing + auth
    dashboard.html       # Protected personal dashboard (client-side guard)
    config.js            # Set deployed backend API base URL here
    css/styles.css
    js/api.js            # API client (credentials + CSRF)
    js/auth.js
    js/dashboard.js
  .github/workflows/deploy-pages.yml
  .gitignore
  README.md
```

## Local Setup (Windows / PowerShell)

### 1. Backend
```powershell
cd backend
py -3 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
# Edit .env and set a strong FLASK_SECRET_KEY
$env:FLASK_DEBUG="true"
py run.py
```
Backend runs at `http://127.0.0.1:5000`.

### 2. Frontend
Serve the `frontend` folder (any static server). Example:
```powershell
cd ..\frontend
py -3 -m http.server 5500
```
Open `http://127.0.0.1:5500/index.html`.

> The frontend auto-detects localhost and uses `http://127.0.0.1:5000/api`. For production, set `window.WJ_API_BASE` in `frontend/config.js`.

## Security Notes (important)
- Passwords are **never** stored in plaintext (Argon2).
- Session cookies are `HttpOnly` and `SameSite=Lax` (set `SESSION_COOKIE_SECURE=true` in HTTPS production).
- All note/weather/stats endpoints require authentication.
- Every note query is scoped by `user_id` from the server-side session (not from client input).
- CSRF token is required for POST/PUT/DELETE API requests.
- SQLAlchemy ORM parameterizes queries (protects against SQL injection).
- API keys/secrets belong in `.env` (never committed). Open-Meteo requires no key.
- **Do NOT commit:** `.env`, `*.db`, `instance/`, real user data.

## Deployment

### Frontend (GitHub Pages)
1. Push this repo to GitHub (public).
2. In GitHub repo settings: **Pages > Build and deployment > Source: GitHub Actions**.
3. The included workflow deploys the `frontend/` folder on push to `main`.
4. Your site will be at: `https://<username>.github.io/<repo>/`.

### Backend (Render/Railway/Fly.io etc. with persistent disk or managed DB)
SQLite works for local/demo use. For public hosting, use a platform that supports Python + persistent storage (or switch `DATABASE_URL` to a managed DB).

Example (Render-style):
- Build: `pip install -r backend/requirements.txt`
- Start: `cd backend && gunicorn -w 2 -b 0.0.0.0:$PORT run:app`
- Env vars:
  - `FLASK_SECRET_KEY` = (long random value)
  - `DATABASE_URL` = `sqlite:////var/data/app.db` (on a persistent disk) or a managed DB URL
  - `CORS_ORIGINS` = `https://<username>.github.io`
  - `SESSION_COOKIE_SECURE` = `true`
  - `SESSION_COOKIE_SAMESITE` = `None` (required for cross-site cookie when frontend/backend are on different domains; use HTTPS)

After backend is live, set in `frontend/config.js`:
```js
window.WJ_API_BASE = "https://your-backend.example.com/api";
```
Commit and push to redeploy frontend.

## Manual Test Checklist
- [ ] User A registers and logs in
- [ ] User A creates a note
- [ ] User B registers and logs in; sees only their own (empty) notes
- [ ] User B cannot read/update/delete User A note IDs (returns 404)
- [ ] Unauthenticated requests to `/api/notes`, `/api/weather`, `/api/stats` return 401
- [ ] After logout, protected actions fail with 401
- [ ] Weather search returns real data from Open-Meteo
- [ ] `.env` and `*.db` are not tracked by git

## License
MIT (student project).
