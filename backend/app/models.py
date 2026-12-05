from datetime import datetime
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from .extensions import db

ph = PasswordHasher()


class User(db.Model):
    __tablename__ = "users"
    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(50), unique=True, nullable=False, index=True)
    email = db.Column(db.String(120), unique=True, nullable=False, index=True)
    password_hash = db.Column(db.String(255), nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow, nullable=False)

    notes = db.relationship("WeatherNote", backref="user", lazy=True, cascade="all, delete-orphan")

    def set_password(self, password: str) -> None:
        self.password_hash = ph.hash(password)

    def check_password(self, password: str) -> bool:
        try:
            return ph.verify(self.password_hash, password)
        except VerifyMismatchError:
            return False
        except Exception:
            return False

    def to_safe_dict(self):
        return {"id": self.id, "username": self.username, "email": self.email}


class WeatherNote(db.Model):
    __tablename__ = "weather_notes"
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False, index=True)
    city = db.Column(db.String(100), nullable=False)
    country = db.Column(db.String(100), nullable=True)
    temperature_c = db.Column(db.Float, nullable=True)
    weather_desc = db.Column(db.String(120), nullable=True)
    wind_kph = db.Column(db.Float, nullable=True)
    note = db.Column(db.Text, nullable=False)
    mood = db.Column(db.String(30), nullable=True)
    created_at = db.Column(db.DateTime, default=datetime.utcnow, nullable=False)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    def to_dict(self):
        return {
            "id": self.id,
            "city": self.city,
            "country": self.country,
            "temperature_c": self.temperature_c,
            "weather_desc": self.weather_desc,
            "wind_kph": self.wind_kph,
            "note": self.note,
            "mood": self.mood,
            "created_at": self.created_at.isoformat() + "Z",
            "updated_at": self.updated_at.isoformat() + "Z",
        }
