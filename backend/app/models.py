from sqlalchemy import Column, Integer, String, Text, ForeignKey
from sqlalchemy.orm import relationship
from .database import Base

class HCP(Base):
    __tablename__ = "hcps"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False)
    specialty = Column(String(100), nullable=False)
    hospital = Column(String(150), nullable=False)
    email = Column(String(100), unique=True, index=True, nullable=False)
    phone = Column(String(50), nullable=True)
    address = Column(String(200), nullable=True)
    preference_notes = Column(Text, nullable=True)

    # Relationships
    interactions = relationship("Interaction", back_populates="hcp", cascade="all, delete-orphan")
    tasks = relationship("Task", back_populates="hcp", cascade="all, delete-orphan")

class Interaction(Base):
    __tablename__ = "interactions"

    id = Column(Integer, primary_key=True, index=True)
    hcp_id = Column(Integer, ForeignKey("hcps.id"), nullable=False)
    interaction_type = Column(String(50), nullable=False)  # "In-Person", "Video Call", "Phone Call", "Email"
    date = Column(String(50), nullable=False)
    discussion_topics = Column(Text, nullable=False)  # JSON-serialized list of strings
    products_discussed = Column(Text, nullable=False)  # JSON-serialized list of strings
    notes = Column(Text, nullable=True)
    follow_up = Column(Text, nullable=True)

    # Relationships
    hcp = relationship("HCP", back_populates="interactions")

class Task(Base):
    __tablename__ = "tasks"

    id = Column(Integer, primary_key=True, index=True)
    hcp_id = Column(Integer, ForeignKey("hcps.id"), nullable=False)
    title = Column(String(150), nullable=False)
    due_date = Column(String(50), nullable=False)
    status = Column(String(50), default="Pending")  # "Pending", "Completed"
    notes = Column(Text, nullable=True)

    # Relationships
    hcp = relationship("HCP", back_populates="tasks")

class Product(Base):
    __tablename__ = "products"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), unique=True, nullable=False)
    category = Column(String(100), nullable=False)
    description = Column(Text, nullable=True)
