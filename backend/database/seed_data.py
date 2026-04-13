"""
Seed the database with sample data for Pune, India.
Includes 1 warehouse, 8 delivery locations, and 3 vehicles.
"""
from backend.database.database import SessionLocal, init_db
from backend.database.models import Warehouse, DeliveryLocation, Vehicle, User, Trip


def seed_database():
    """Populate database with sample data for demonstration."""
    init_db()
    db = SessionLocal()

    try:
        # Check if data already exists
        if db.query(Warehouse).count() > 0 and db.query(User).count() > 0:
            print("Database already seeded. Skipping...")
            return

        if db.query(User).count() == 0:
            driver1 = User(name="John Driver", role="driver", phone="1234567890", password="password")
            driver2 = User(name="Mike Driver", role="driver", phone="0987654321", password="password")
            manager1 = User(name="Alice Manager", role="manager", phone="1111111111", password="password")
            db.add_all([driver1, driver2, manager1])
            print("Users seeded successfully (2 drivers, 1 manager).")
            
        # --- Warehouse (Central Pune) ---
        if db.query(Warehouse).count() == 0:
            warehouse = Warehouse(
                name="Central Warehouse Pune",
                latitude=18.5204,
                longitude=73.8567,
            )
            db.add(warehouse)
            print("Database seeded successfully with Warehouse ONLY!")
            print(f"   Warehouse: Central Warehouse Pune")
            print(f"   (No dummy delivery locations or vehicles loaded)")

        db.commit()

    except Exception as e:
        db.rollback()
        print(f"Error seeding database: {e}")
        raise
    finally:
        db.close()


if __name__ == "__main__":
    seed_database()
