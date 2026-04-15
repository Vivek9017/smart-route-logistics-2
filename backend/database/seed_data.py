"""
Seed the database with essential data only.
Only seeds the warehouse location (Pune, India). No dummy users or data.
"""
from backend.database.database import SessionLocal, init_db
from backend.database.models import Warehouse


def seed_database():
    """Populate database with the warehouse location only."""
    init_db()
    db = SessionLocal()

    try:
        if db.query(Warehouse).count() > 0:
            print("Warehouse already exists. Skipping seed.")
            return

        warehouse = Warehouse(
            name="Central Warehouse Pune",
            latitude=18.5204,
            longitude=73.8567,
        )
        db.add(warehouse)
        db.commit()
        print("✅ Warehouse seeded: Central Warehouse Pune")

    except Exception as e:
        db.rollback()
        print(f"Error seeding database: {e}")
        raise
    finally:
        db.close()


if __name__ == "__main__":
    seed_database()
