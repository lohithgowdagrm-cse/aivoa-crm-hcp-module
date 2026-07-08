import os
from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from typing import List

from .database import engine, Base, get_db
from . import crud, schemas, seed
from .agent import run_langgraph_agent

# Initialize Database tables on startup
Base.metadata.create_all(bind=engine)

# Auto seed database on startup if empty
try:
    seed.seed_db()
except Exception as e:
    print(f"Error seeding on startup: {e}")

app = FastAPI(
    title="AI-First HCP CRM Backend",
    description="FastAPI + LangGraph backend for Healthcare Professional (HCP) Interaction Tracking",
    version="1.0.0"
)

# Enable CORS for frontend development
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # In production, specify frontend URL
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- HCP Endpoints ---
@app.get("/api/hcps", response_model=List[schemas.HCP])
def get_hcps(db: Session = Depends(get_db)):
    return crud.get_hcps(db)

@app.get("/api/hcps/{hcp_id}", response_model=schemas.HCP)
def get_hcp(hcp_id: int, db: Session = Depends(get_db)):
    hcp = crud.get_hcp(db, hcp_id)
    if not hcp:
        raise HTTPException(status_code=404, detail="HCP not found")
    return hcp

@app.post("/api/hcps", response_model=schemas.HCP)
def create_hcp(hcp: schemas.HCPCreate, db: Session = Depends(get_db)):
    db_hcp = crud.get_hcp_by_email(db, email=hcp.email)
    if db_hcp:
        raise HTTPException(status_code=400, detail="Email already registered")
    return crud.create_hcp(db, hcp)


# --- Product Endpoints ---
@app.get("/api/products", response_model=List[schemas.Product])
def get_products(db: Session = Depends(get_db)):
    return crud.get_products(db)


# --- Interaction Endpoints ---
@app.get("/api/interactions", response_model=List[schemas.Interaction])
def get_interactions(db: Session = Depends(get_db)):
    return crud.get_interactions(db)

@app.post("/api/interactions", response_model=schemas.Interaction)
def log_interaction(interaction: schemas.InteractionCreate, db: Session = Depends(get_db)):
    # Validate HCP exists
    hcp = crud.get_hcp(db, interaction.hcp_id)
    if not hcp:
        raise HTTPException(status_code=404, detail="HCP not found")
    return crud.create_interaction(db, interaction)

@app.put("/api/interactions/{interaction_id}", response_model=schemas.Interaction)
def edit_interaction(interaction_id: int, updates: dict, db: Session = Depends(get_db)):
    updated_inter = crud.update_interaction(db, interaction_id, updates)
    if not updated_inter:
        raise HTTPException(status_code=404, detail="Interaction not found")
    return updated_inter


# --- Task Endpoints ---
@app.get("/api/tasks", response_model=List[schemas.Task])
def get_tasks(db: Session = Depends(get_db)):
    return crud.get_tasks(db)

@app.get("/api/hcps/{hcp_id}/tasks", response_model=List[schemas.Task])
def get_hcp_tasks(hcp_id: int, db: Session = Depends(get_db)):
    return crud.get_tasks_by_hcp(db, hcp_id)

@app.post("/api/tasks", response_model=schemas.Task)
def create_task(task: schemas.TaskCreate, db: Session = Depends(get_db)):
    hcp = crud.get_hcp(db, task.hcp_id)
    if not hcp:
        raise HTTPException(status_code=404, detail="HCP not found")
    return crud.create_task(db, task)

@app.put("/api/tasks/{task_id}/status", response_model=schemas.Task)
def update_task_status(task_id: int, status: str, db: Session = Depends(get_db)):
    updated_task = crud.update_task_status(db, task_id, status)
    if not updated_task:
        raise HTTPException(status_code=404, detail="Task not found")
    return updated_task


# --- AI Chat / LangGraph Endpoint ---
@app.post("/api/chat", response_model=schemas.ChatResponse)
def chat_endpoint(request: schemas.ChatRequest):
    """Processes messages using the LangGraph Sales Agent."""
    try:
        response = run_langgraph_agent(
            message=request.message,
            hcp_id=request.hcp_id,
            chat_history=request.chat_history
        )
        return response
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
