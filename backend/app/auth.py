import re
from functools import wraps
from flask import Blueprint, request, session, jsonify, current_app
from sqlalchemy.exc import IntegrityError
from flask_wtf.csrf import validate_csrf, CSRFError
from .extensions import db, csrf
from .models import User

auth_bp = Blueprint("auth", __name__)


@auth_bp.before_request
def enforce_csrf_for_auth():
    if request.method in ("POST", "PUT", "PATCH", "DELETE"):
        if not current_app.config.get("WTF_CSRF_ENABLED", True):
            return None
        token = request.headers.get("X-CSRF-Token") or (request.get_json(silent=True) or {}).get("csrf_token")
        try:
            validate_csrf(token)
        except (CSRFError, Exception):
            return jsonify({"error": "Invalid or missing CSRF token."}), 400

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
USERNAME_RE = re.compile(r"^[a-zA-Z0-9_]{3,30}$")


def get_current_user():
    uid = session.get("user_id")
    if not uid:
        return None
    return db.session.get(User, uid)


def login_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        user = get_current_user()
        if not user:
            return jsonify({"error": "Authentication required"}), 401
        request.current_user = user
        return fn(*args, **kwargs)
    return wrapper


def _validate_password(password: str):
    if not isinstance(password, str) or len(password) < 8:
        return "Password must be at least 8 characters."
    if not re.search(r"[A-Za-z]", password) or not re.search(r"\d", password):
        return "Password must contain at least one letter and one number."
    return None


@auth_bp.post("/register")
def register():
    data = request.get_json(silent=True) or {}
    username = (data.get("username") or "").strip()
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""

    if not USERNAME_RE.match(username):
        return jsonify({"error": "Username must be 3-30 chars (letters, numbers, underscore)."}), 400
    if not EMAIL_RE.match(email):
        return jsonify({"error": "Invalid email address."}), 400
    pw_err = _validate_password(password)
    if pw_err:
        return jsonify({"error": pw_err}), 400

    user = User(username=username, email=email)
    user.set_password(password)
    db.session.add(user)
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return jsonify({"error": "Username or email already exists."}), 409

    session.clear()
    session["user_id"] = user.id
    session.permanent = True
    return jsonify({"message": "Registered successfully.", "user": user.to_safe_dict()}), 201


@auth_bp.post("/login")
def login():
    data = request.get_json(silent=True) or {}
    identifier = (data.get("identifier") or "").strip().lower()
    password = data.get("password") or ""
    if not identifier or not password:
        return jsonify({"error": "Identifier and password are required."}), 400

    user = User.query.filter((User.email == identifier) | (User.username == identifier)).first()
    if not user or not user.check_password(password):
        return jsonify({"error": "Invalid credentials."}), 401

    session.clear()
    session["user_id"] = user.id
    session.permanent = True
    return jsonify({"message": "Logged in.", "user": user.to_safe_dict()}), 200


@auth_bp.post("/logout")
def logout():
    session.clear()
    return jsonify({"message": "Logged out."}), 200


@auth_bp.get("/me")
def me():
    user = get_current_user()
    if not user:
        return jsonify({"authenticated": False}), 200
    return jsonify({"authenticated": True, "user": user.to_safe_dict()}), 200


@auth_bp.get("/csrf-token")
def csrf_token():
    # Generate/return token for SPA to send in X-CSRF-Token header
    from flask_wtf.csrf import generate_csrf
    token = generate_csrf()
    return jsonify({"csrf_token": token}), 200
