import unittest
import os
import json
from app.database import SessionLocal, Base, engine
from app import crud, schemas, models
from app.agent import run_langgraph_agent, get_hcp_profile, log_interaction

class TestCRMBackend(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        # Create database tables for testing
        Base.metadata.create_all(bind=engine)
        cls.db = SessionLocal()
        
        # Ensure we have at least one HCP seeded for tests
        if cls.db.query(models.HCP).first() is None:
            # Seed a mock product and HCP
            prod = models.Product(name="CardioPlus", category="Cardiology", description="Test product")
            cls.db.add(prod)
            cls.db.commit()
            
            hcp = models.HCP(
                name="Dr. Jane Smith",
                specialty="Cardiologist",
                hospital="St. Jude Cardiology Center",
                email="jane.smith@stjude.org",
                phone="+1 (555) 019-2834",
                address="Suite 400, 1200 Health Parkway, Boston, MA",
                preference_notes="Prefers in-person meetings."
            )
            cls.db.add(hcp)
            cls.db.commit()
            cls.db.refresh(hcp)
            cls.hcp_id = hcp.id
        else:
            cls.hcp_id = cls.db.query(models.HCP).first().id

    @classmethod
    def tearDownClass(cls):
        cls.db.close()

    def test_database_hcp_exists(self):
        """Verify that seed HCP can be queried."""
        hcp = crud.get_hcp(self.db, self.hcp_id)
        self.assertIsNotNone(hcp)
        self.assertEqual(hcp.name, "Dr. Jane Smith")

    def test_tool_get_hcp_profile(self):
        """Test the profile retrieval tool."""
        res_str = get_hcp_profile.invoke({"hcp_id": self.hcp_id})
        profile = json.loads(res_str)
        self.assertEqual(profile["id"], self.hcp_id)
        self.assertEqual(profile["name"], "Dr. Jane Smith")

    def test_tool_log_interaction(self):
        """Test the log interaction tool writes to DB."""
        # Clean current interactions for this HCP to get reliable counts
        self.db.query(models.Interaction).filter(models.Interaction.hcp_id == self.hcp_id).delete()
        self.db.commit()

        res_str = log_interaction.invoke({
            "hcp_id": self.hcp_id,
            "interaction_type": "Phone Call",
            "discussion_topics": ["Side Effects"],
            "products_discussed": ["CardioPlus"],
            "notes": "Discussed side effects with Dr. Smith.",
            "follow_up": "Send safety sheet."
        })
        
        res = json.loads(res_str)
        self.assertEqual(res["status"], "success")
        
        # Verify db insert
        inters = crud.get_interactions_by_hcp(self.db, self.hcp_id)
        self.assertEqual(len(inters), 1)
        self.assertEqual(inters[0].interaction_type, "Phone Call")
        self.assertIn("Side Effects", inters[0].discussion_topics)
        self.assertIn("CardioPlus", inters[0].products_discussed)

    def test_agent_chat_routing(self):
        """Test that the agent (or mock) handles log messages and returns trace steps."""
        response = run_langgraph_agent(
            message="Log a video call with Dr. Jane Smith regarding CardioPlus. Discussion topics: Pricing, Efficacy. Notes: Walked through the brochure. Follow up: send price sheet.",
            hcp_id=self.hcp_id,
            chat_history=[]
        )
        
        self.assertIsNotNone(response.reply)
        self.assertTrue(len(response.trace) > 0)
        
        # Verify trace contains agent and action nodes
        nodes = [step.node for step in response.trace]
        self.assertIn("agent", nodes)
        self.assertIn("action", nodes)
        
        # Check tool called was indeed log_interaction
        tools_called = [step.tool_called for step in response.trace if step.tool_called]
        self.assertIn("log_interaction", tools_called)
        
        # Verify updated_draft is returned
        self.assertIsNotNone(response.updated_draft)
        self.assertEqual(response.updated_draft["interaction_type"], "Video Call")
        self.assertIn("CardioPlus", response.updated_draft["products_discussed"])

if __name__ == "__main__":
    unittest.main()
