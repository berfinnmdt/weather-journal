import os
from datetime import timedelta
from flask import Flask
from dotenv import load_dotenv
from .extensions import db, csrf
from .routes import api_bp
from .auth import auth_bp


def create_app(test_config=None):
    load_dotenv()
    app = Flask(__name__, static_folder=None)

    app.config["SECRET_KEY"] = os.environ.get("FLASK_SECRET_KEY", "dev-insecure-change-me")
    db_url = os.environ.get("DATABASE_URL", "sqlite:///app.db")
    # Ensure directory exists for absolute sqlite paths (e.g. /var/data/app.db on Render disk)
    if db_url.startswith("sqlite:////"):
        db_path = db_url.replace("sqlite:////", "/", 1)
        db_dir = os.path.dirname(db_path)
        if db_dir:
            os.makedirs(db_dir, exist_ok=True)
    app.config["SQLALCHEMY_DATABASE_URI"] = db_url
    app.config["SQLALCHEMY_TRACK_MODIFICATIONS"] = False
    app.config["JSON_SORT_KEYS"] = False
    app.config["PERMANENT_SESSION_LIFETIME"] = timedelta(hours=8)
    app.config["SESSION_COOKIE_HTTPONLY"] = True
    samesite = os.environ.get("SESSION_COOKIE_SAMESITE", "Lax")
    app.config["SESSION_COOKIE_SAMESITE"] = samesite
    app.config["SESSION_COOKIE_SECURE"] = os.environ.get("SESSION_COOKIE_SECURE", "false").lower() == "true"
    # Cross-site cookies (GitHub Pages -> separate backend) require SameSite=None; Secure
    if samesite.lower() == "none":
        app.config["SESSION_COOKIE_SAMESITE"] = "None"
    app.config["WTF_CSRF_TIME_LIMIT"] = None
    app.config["WTF_CSRF_CHECK_DEFAULT"] = False  # we enforce manually for API JSON

    if test_config:
        app.config.update(test_config)

    db.init_app(app)
    csrf.init_app(app)

    from flask_cors import CORS
    origins = os.environ.get("CORS_ORIGINS", "http://localhost:5500,http://127.0.0.1:5500")
    origin_list = [o.strip() for o in origins.split(",") if o.strip()]
    CORS(
        app,
        resources={r"/api/*": {"origins": origin_list}},
        supports_credentials=True,
        allow_headers=["Content-Type", "X-CSRF-Token"],
        methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    )

    app.register_blueprint(auth_bp, url_prefix="/api/auth")
    app.register_blueprint(api_bp, url_prefix="/api")

    @app.get("/api/health")
    def health():
        return {"status": "ok"}

    with app.app_context():
        db.create_all()

    return app
