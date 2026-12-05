from datetime import datetime
import requests
from flask import Blueprint, request, jsonify, session, abort
from flask_wtf.csrf import validate_csrf, CSRFError
from .extensions import db
from .models import WeatherNote
from .auth import login_required

api_bp = Blueprint("api", __name__)

WEATHER_CODE_MAP = {
    0: "Clear sky", 1: "Mainly clear", 2: "Partly cloudy", 3: "Overcast",
    45: "Fog", 48: "Depositing rime fog",
    51: "Light drizzle", 53: "Moderate drizzle", 55: "Dense drizzle",
    61: "Slight rain", 63: "Moderate rain", 65: "Heavy rain",
    71: "Slight snow", 73: "Moderate snow", 75: "Heavy snow",
    80: "Rain showers", 81: "Moderate rain showers", 82: "Violent rain showers",
    95: "Thunderstorm", 96: "Thunderstorm with hail", 99: "Thunderstorm with heavy hail",
}


def _csrf_check():
    # Enforce CSRF on state-changing requests for authenticated API usage.
    if request.method in ("POST", "PUT", "PATCH", "DELETE"):
        # Allow tests to explicitly disable CSRF enforcement.
        from flask import current_app
        if not current_app.config.get("WTF_CSRF_ENABLED", True):
            return None
        token = request.headers.get("X-CSRF-Token") or (request.get_json(silent=True) or {}).get("csrf_token")
        try:
            validate_csrf(token)
        except (CSRFError, Exception):
            return jsonify({"error": "Invalid or missing CSRF token."}), 400


@api_bp.before_request
def enforce_csrf_for_api():
    return _csrf_check()


def _note_owned_by_current(note_id: int):
    note = db.session.get(WeatherNote, note_id)
    if not note:
        return None, (jsonify({"error": "Note not found."}), 404)
    if note.user_id != request.current_user.id:
        # Do not leak existence of other users' records
        return None, (jsonify({"error": "Not found."}), 404)
    return note, None


@api_bp.get("/weather")
@login_required
def get_weather():
    city = (request.args.get("city") or "").strip()
    if not city:
        return jsonify({"error": "City parameter is required."}), 400
    if len(city) > 100:
        return jsonify({"error": "City name too long."}), 400

    try:
        geo_resp = requests.get(
            "https://geocoding-api.open-meteo.com/v1/search",
            params={"name": city, "count": 1, "language": "en", "format": "json"},
            timeout=8,
        )
        geo_resp.raise_for_status()
        geo = geo_resp.json()
    except requests.RequestException:
        return jsonify({"error": "Weather service unavailable (geocoding). Please try again."}), 502

    results = geo.get("results") or []
    if not results:
        return jsonify({"error": "City not found."}), 404

    place = results[0]
    lat = place.get("latitude")
    lon = place.get("longitude")
    try:
        w_resp = requests.get(
            "https://api.open-meteo.com/v1/forecast",
            params={
                "latitude": lat,
                "longitude": lon,
                "current": "temperature_2m,weather_code,wind_speed_10m,relative_humidity_2m",
                "timezone": "auto",
            },
            timeout=8,
        )
        w_resp.raise_for_status()
        weather = w_resp.json()
    except requests.RequestException:
        return jsonify({"error": "Weather service unavailable. Please try again."}), 502

    current = weather.get("current") or {}
    code = current.get("weather_code")
    return jsonify({
        "city": place.get("name"),
        "country": place.get("country"),
        "latitude": lat,
        "longitude": lon,
        "temperature_c": current.get("temperature_2m"),
        "humidity": current.get("relative_humidity_2m"),
        "wind_kph": current.get("wind_speed_10m"),
        "weather_code": code,
        "weather_desc": WEATHER_CODE_MAP.get(code, "Unknown"),
        "time": current.get("time"),
        "timezone": weather.get("timezone"),
    })


@api_bp.get("/notes")
@login_required
def list_notes():
    notes = (WeatherNote.query
             .filter_by(user_id=request.current_user.id)
             .order_by(WeatherNote.created_at.desc())
             .all())
    return jsonify({"notes": [n.to_dict() for n in notes]})


@api_bp.post("/notes")
@login_required
def create_note():
    data = request.get_json(silent=True) or {}
    city = (data.get("city") or "").strip()
    note_text = (data.get("note") or "").strip()
    mood = (data.get("mood") or "").strip() or None
    if not city or not note_text:
        return jsonify({"error": "City and note are required."}), 400
    if len(city) > 100 or len(note_text) > 2000 or (mood and len(mood) > 30):
        return jsonify({"error": "Input too long."}), 400

    def _num(val):
        if val is None or val == "":
            return None
        try:
            return float(val)
        except (TypeError, ValueError):
            return None

    note = WeatherNote(
        user_id=request.current_user.id,
        city=city,
        country=(data.get("country") or "").strip() or None,
        temperature_c=_num(data.get("temperature_c")),
        weather_desc=(data.get("weather_desc") or "").strip() or None,
        wind_kph=_num(data.get("wind_kph")),
        note=note_text,
        mood=mood,
    )
    db.session.add(note)
    db.session.commit()
    return jsonify({"message": "Note created.", "note": note.to_dict()}), 201


@api_bp.put("/notes/<int:note_id>")
@login_required
def update_note(note_id):
    note, err = _note_owned_by_current(note_id)
    if err:
        return err
    data = request.get_json(silent=True) or {}
    if "note" in data:
        note_text = (data.get("note") or "").strip()
        if not note_text:
            return jsonify({"error": "Note cannot be empty."}), 400
        if len(note_text) > 2000:
            return jsonify({"error": "Note too long."}), 400
        note.note = note_text
    if "mood" in data:
        mood = (data.get("mood") or "").strip() or None
        if mood and len(mood) > 30:
            return jsonify({"error": "Mood too long."}), 400
        note.mood = mood
    if "city" in data:
        city = (data.get("city") or "").strip()
        if not city:
            return jsonify({"error": "City cannot be empty."}), 400
        note.city = city[:100]
    note.updated_at = datetime.utcnow()
    db.session.commit()
    return jsonify({"message": "Note updated.", "note": note.to_dict()})


@api_bp.delete("/notes/<int:note_id>")
@login_required
def delete_note(note_id):
    note, err = _note_owned_by_current(note_id)
    if err:
        return err
    db.session.delete(note)
    db.session.commit()
    return jsonify({"message": "Note deleted."})


@api_bp.get("/stats")
@login_required
def stats():
    notes = WeatherNote.query.filter_by(user_id=request.current_user.id).all()
    by_city = {}
    by_mood = {}
    temps = []
    for n in notes:
        by_city[n.city] = by_city.get(n.city, 0) + 1
        mood = n.mood or "unspecified"
        by_mood[mood] = by_mood.get(mood, 0) + 1
        if n.temperature_c is not None:
            temps.append(n.temperature_c)
    avg_temp = round(sum(temps) / len(temps), 1) if temps else None
    return jsonify({
        "total_notes": len(notes),
        "avg_temperature_c": avg_temp,
        "by_city": by_city,
        "by_mood": by_mood,
    })
