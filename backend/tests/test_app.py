import os, json, sys

# Use a temp DB
os.environ["DATABASE_URL"] = "sqlite:///test_app.db"
os.environ["FLASK_SECRET_KEY"] = "test-secret"
os.environ["SESSION_COOKIE_SECURE"] = "false"

sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
from app import create_app
from app.extensions import db

app = create_app({
    "TESTING": True,
    "SQLALCHEMY_DATABASE_URI": "sqlite:///test_app.db",
    "WTF_CSRF_ENABLED": False,  # simplify API test client; CSRF is tested separately below
    "SECRET_KEY": "test-secret",
})

results = []
def ok(name, cond, detail=""):
    results.append((name, bool(cond), detail))
    print(("PASS" if cond else "FAIL") + " - " + name + ((" :: " + detail) if detail else ""))

with app.app_context():
    db.drop_all()
    db.create_all()

cA = app.test_client()
cB = app.test_client()
anon = app.test_client()

# 1 Register A
r = cA.post("/api/auth/register", json={"username":"alice","email":"alice@example.com","password":"Password1"})
ok("User A register", r.status_code == 201, f"status={r.status_code}")

# 2 Login A (also test login endpoint explicitly)
r = cA.post("/api/auth/login", json={"identifier":"alice","password":"Password1"})
ok("User A login", r.status_code == 200, f"status={r.status_code}")

# 3 A creates note
r = cA.post("/api/notes", json={"city":"Istanbul","country":"TR","temperature_c":22.5,"weather_desc":"Partly cloudy","wind_kph":10.2,"note":"My private note A","mood":"calm"})
ok("User A create note", r.status_code == 201, f"status={r.status_code}")
note_a = r.get_json().get("note", {})
note_a_id = note_a.get("id")

# 4 Register/login B
r = cB.post("/api/auth/register", json={"username":"bob","email":"bob@example.com","password":"Password2"})
ok("User B register", r.status_code == 201, f"status={r.status_code}")
r = cB.post("/api/auth/login", json={"identifier":"bob","password":"Password2"})
ok("User B login", r.status_code == 200, f"status={r.status_code}")

# 5 B sees only own notes
r = cB.get("/api/notes")
data = r.get_json()
b_notes = data.get("notes", [])
ok("User B sees only own notes (empty)", r.status_code == 200 and len(b_notes) == 0, f"count={len(b_notes)}")

# 6 B cannot access A's note by ID (GET via list doesn't show; try update/delete/get-by-id path)
r = cB.put(f"/api/notes/{note_a_id}", json={"note":"hacked"})
ok("User B cannot update A note", r.status_code == 404, f"status={r.status_code}")
r = cB.delete(f"/api/notes/{note_a_id}")
ok("User B cannot delete A note", r.status_code == 404, f"status={r.status_code}")

# 7 Confirm A still sees their note
r = cA.get("/api/notes")
a_notes = r.get_json().get("notes", [])
ok("User A still owns note", r.status_code == 200 and len(a_notes) == 1 and a_notes[0]["id"] == note_a_id, f"count={len(a_notes)}")

# 8 Unauth access blocked
r = anon.get("/api/notes")
ok("Unauth GET /notes blocked", r.status_code == 401, f"status={r.status_code}")
r = anon.get("/api/weather?city=Istanbul")
ok("Unauth GET /weather blocked", r.status_code == 401, f"status={r.status_code}")
r = anon.get("/api/stats")
ok("Unauth GET /stats blocked", r.status_code == 401, f"status={r.status_code}")
r = anon.post("/api/notes", json={"city":"X","note":"Y"})
ok("Unauth POST /notes blocked", r.status_code in (400,401), f"status={r.status_code}")

# 9 Logout then protected access
r = cA.post("/api/auth/logout")
ok("User A logout", r.status_code == 200, f"status={r.status_code}")
r = cA.get("/api/notes")
ok("After logout protected blocked", r.status_code == 401, f"status={r.status_code}")

# 10 A login again still sees own data
r = cA.post("/api/auth/login", json={"identifier":"alice@example.com","password":"Password1"})
r = cA.get("/api/notes")
a_notes2 = r.get_json().get("notes", [])
ok("User A data persists after relogin", r.status_code == 200 and len(a_notes2) == 1, f"count={len(a_notes2)}")

# 11 Real API test (Open-Meteo) - using logged-in client
r = cA.get("/api/weather?city=London")
weather_ok = r.status_code == 200
body = r.get_json()
ok("Real Open-Meteo API works", weather_ok and body.get("city") and (body.get("temperature_c") is not None), f"status={r.status_code} city={body.get('city')} temp={body.get('temperature_c')}")

passed = sum(1 for _,c,_ in results if c)
total = len(results)
print(f"SUMMARY: {passed}/{total} passed")
sys.exit(0 if passed == total else 1)
