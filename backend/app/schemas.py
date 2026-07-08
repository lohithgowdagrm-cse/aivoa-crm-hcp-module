import json
from pydantic import BaseModel, EmailStr, model_validator
from typing import List, Optional

# --- Product Schemas ---
class ProductBase(BaseModel):
    name: str
    category: str
    description: Optional[str] = None

class ProductCreate(ProductBase):
    pass

class Product(ProductBase):
    id: int

    class Config:
        from_attributes = True


# --- Task Schemas ---
class TaskBase(BaseModel):
    hcp_id: int
    title: str
    due_date: str
    status: str = "Pending"
    notes: Optional[str] = None

class TaskCreate(TaskBase):
    pass

class Task(TaskBase):
    id: int

    class Config:
        from_attributes = True


# --- Interaction Schemas ---
class InteractionBase(BaseModel):
    hcp_id: int
    interaction_type: str  # "In-Person", "Video Call", "Phone Call", "Email"
    date: str
    discussion_topics: List[str]
    products_discussed: List[str]
    notes: Optional[str] = None
    follow_up: Optional[str] = None

class InteractionCreate(InteractionBase):
    pass

class Interaction(BaseModel):
    id: int
    hcp_id: int
    interaction_type: str
    date: str
    discussion_topics: List[str]  # Parsed list
    products_discussed: List[str]  # Parsed list
    notes: Optional[str] = None
    follow_up: Optional[str] = None

    class Config:
        from_attributes = True

    @model_validator(mode='before')
    @classmethod
    def parse_json_fields(cls, data: any) -> any:
        # If it is a SQLAlchemy model object (not a dictionary)
        if not isinstance(data, dict):
            out = {}
            for col in ['id', 'hcp_id', 'interaction_type', 'date', 'notes', 'follow_up']:
                out[col] = getattr(data, col, None)
            
            topics = getattr(data, 'discussion_topics', '[]')
            if isinstance(topics, str):
                try:
                    out['discussion_topics'] = json.loads(topics)
                except Exception:
                    out['discussion_topics'] = []
            else:
                out['discussion_topics'] = topics
                
            prods = getattr(data, 'products_discussed', '[]')
            if isinstance(prods, str):
                try:
                    out['products_discussed'] = json.loads(prods)
                except Exception:
                    out['products_discussed'] = []
            else:
                out['products_discussed'] = prods
                
            return out
            
        # If it's already a dictionary
        if isinstance(data.get('discussion_topics'), str):
            try:
                data['discussion_topics'] = json.loads(data['discussion_topics'])
            except Exception:
                pass
        if isinstance(data.get('products_discussed'), str):
            try:
                data['products_discussed'] = json.loads(data['products_discussed'])
            except Exception:
                pass
        return data


# --- HCP Schemas ---
class HCPBase(BaseModel):
    name: str
    specialty: str
    hospital: str
    email: EmailStr
    phone: Optional[str] = None
    address: Optional[str] = None
    preference_notes: Optional[str] = None

class HCPCreate(HCPBase):
    pass

class HCP(HCPBase):
    id: int
    interactions: List[Interaction] = []
    tasks: List[Task] = []

    class Config:
        from_attributes = True


# --- AI / Chat Schemas ---
class ChatMessage(BaseModel):
    sender: str  # "user" or "agent"
    text: str

class ChatRequest(BaseModel):
    message: str
    hcp_id: Optional[int] = None
    chat_history: List[ChatMessage] = []

class TraceStep(BaseModel):
    node: str
    tool_called: Optional[str] = None
    tool_input: Optional[dict] = None
    tool_output: Optional[str] = None

class ChatResponse(BaseModel):
    reply: str
    trace: List[TraceStep] = []
    updated_draft: Optional[dict] = None  # If the agent updated or proposed form values
