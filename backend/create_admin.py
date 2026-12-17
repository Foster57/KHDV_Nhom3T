
from pathlib import Path
from getpass import getpass

from dotenv import load_dotenv

# Load environment variables before importing application settings
BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")

from pwdlib import PasswordHash

from app.core.config import validate_config
from app.db.session import Base, engine, SessionLocal
from app.models import User


def main():
    print("=" * 55)
    print(" CUSTOMER JOURNEY INTELLIGENCE PLATFORM")
    print(" CREATE FIRST ADMIN ACCOUNT")
    print("=" * 55)

    validate_config()
    Base.metadata.create_all(bind=engine)

    db = SessionLocal()

    try:
        # Only allow creating the first admin through this script
        existing_admin = db.query(User).filter(
            User.role == "admin"
        ).first()

        if existing_admin:
            print("\nAn admin account already exists.")
            return

        email = input("\nAdmin email: ").strip().lower()
        full_name = input("Full name: ").strip()

        if not email or not full_name:
            print("Email and full name are required.")
            return

        existing_user = db.query(User).filter(
            User.email == email
        ).first()

        if existing_user:
            print("This email is already registered.")
            return

        password = getpass("Password (minimum 12 characters): ")
        confirm_password = getpass("Confirm password: ")

        if len(password) < 12:
            print("Password must contain at least 12 characters.")
            return

        if password != confirm_password:
            print("Passwords do not match.")
            return

        password_hasher = PasswordHash.recommended()

        admin = User(
            email=email,
            full_name=full_name,
            hashed_password=password_hasher.hash(password),
            role="admin",
            is_active=True,
        )

        db.add(admin)
        db.commit()

        print("\nAdmin account created successfully!")
        print(f"Email: {email}")
        print("Role: admin")

    except Exception:
        db.rollback()
        raise

    finally:
        db.close()


if __name__ == "__main__":
    main()
