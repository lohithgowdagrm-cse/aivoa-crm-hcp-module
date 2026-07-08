from .database import engine, Base, SessionLocal
from . import models

def seed_db():
    # Create tables
    Base.metadata.create_all(bind=engine)
    
    db = SessionLocal()
    try:
        # Check if we already seeded
        if db.query(models.HCP).first() is not None:
            print("Database already seeded.")
            return

        print("Seeding database...")

        # 1. Seed Products
        products = [
            models.Product(name="CardioPlus", category="Cardiology", description="A premium blocker for high blood pressure and arrhythmia."),
            models.Product(name="LipiGuard", category="Cardiology", description="Statins designed to actively reduce LDL cholesterol levels."),
            models.Product(name="Oncaxil", category="Oncology", description="Advanced immunotherapy targeting metastatic lung cancer cells."),
            models.Product(name="NeuroRelief", category="Neurology", description="Therapy for migraine prevention and chronic headache relief."),
            models.Product(name="GlucoSteady", category="Endocrinology", description="Next-gen oral medication for type 2 diabetes management.")
        ]
        db.add_all(products)

        # 2. Seed HCPs
        hcps = [
            models.HCP(
                name="Dr. Jane Smith",
                specialty="Cardiologist",
                hospital="St. Jude Cardiology Center",
                email="jane.smith@stjude.org",
                phone="+1 (555) 019-2834",
                address="Suite 400, 1200 Health Parkway, Boston, MA",
                preference_notes="Prefers in-person meetings. Very interested in clinical trial results. Does not like morning calls."
            ),
            models.HCP(
                name="Dr. Robert Chen",
                specialty="Oncologist",
                hospital="Metro Cancer Center",
                email="r.chen@metrocancer.com",
                phone="+1 (555) 014-9988",
                address="Building B, 888 Medical Center Blvd, Chicago, IL",
                preference_notes="Prefers email correspondence or short video calls. Interested in patient copay programs."
            ),
            models.HCP(
                name="Dr. Sarah Jenkins",
                specialty="Neurologist",
                hospital="Neurological Science Institute",
                email="sjenkins@neurosurgery.inst",
                phone="+1 (555) 017-4321",
                address="Floor 12, 50 Skyview Way, San Francisco, CA",
                preference_notes="Focuses heavily on safety profiles and side effects. Always requests printed literature."
            ),
            models.HCP(
                name="Dr. Alan Ross",
                specialty="Endocrinist",
                hospital="Ross Endocrine Clinic",
                email="alan.ross@rossclinic.com",
                phone="+1 (555) 012-3456",
                address="77 Sugar Maple Ave, Seattle, WA",
                preference_notes="Interested in pediatric indications. Prefers dinner seminars or late afternoon meetings."
            )
        ]
        db.add_all(hcps)
        db.commit()

        # Fetch IDs to relate tables
        jane = db.query(models.HCP).filter(models.HCP.email == "jane.smith@stjude.org").first()
        robert = db.query(models.HCP).filter(models.HCP.email == "r.chen@metrocancer.com").first()

        # 3. Seed initial interactions
        interactions = [
            models.Interaction(
                hcp_id=jane.id,
                interaction_type="In-Person",
                date="2026-07-01",
                discussion_topics='["Clinical Trials", "Efficacy"]',
                products_discussed='["CardioPlus"]',
                notes="Met Dr. Smith during her clinic rounds. Discussed the Phase III trial results of CardioPlus. She was highly impressed by the 24-hour efficacy profile but raised questions about renal clearance details.",
                follow_up="Send PDF copy of the Phase III trial report by next week."
            ),
            models.Interaction(
                hcp_id=robert.id,
                interaction_type="Video Call",
                date="2026-07-03",
                discussion_topics='["Pricing", "Side Effects"]',
                products_discussed='["Oncaxil"]',
                notes="Conducted a brief Zoom call. Walked through the Oncaxil safety profile. Dr. Chen noted that he has 3 patients who might benefit from this therapy starting next month but wants to check their insurance copay eligibility first.",
                follow_up="Provide details of the co-pay card program and patient support services."
            )
        ]
        db.add_all(interactions)

        # 4. Seed initial tasks
        tasks = [
            models.Task(
                hcp_id=jane.id,
                title="Send CardioPlus trial report PDF",
                due_date="2026-07-10",
                status="Pending",
                notes="Dr. Smith wanted the renal clearance clinical data specifically."
            ),
            models.Task(
                hcp_id=robert.id,
                title="Send Oncaxil patient co-pay cards info",
                due_date="2026-07-12",
                status="Pending",
                notes="Email or text the links to the Patient Support portal."
            )
        ]
        db.add_all(tasks)
        db.commit()

        print("Database seeded successfully!")
    except Exception as e:
        db.rollback()
        print(f"Error seeding database: {e}")
        raise e
    finally:
        db.close()

if __name__ == "__main__":
    seed_db()
