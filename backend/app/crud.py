import json
from sqlalchemy.orm import Session
from . import models, schemas

# --- HCP CRUD ---
def get_hcp(db: Session, hcp_id: int):
    return db.query(models.HCP).filter(models.HCP.id == hcp_id).first()

def get_hcp_by_email(db: Session, email: str):
    return db.query(models.HCP).filter(models.HCP.email == email).first()

def get_hcps(db: Session, skip: int = 0, limit: int = 100):
    return db.query(models.HCP).offset(skip).limit(limit).all()

def create_hcp(db: Session, hcp: schemas.HCPCreate):
    db_hcp = models.HCP(
        name=hcp.name,
        specialty=hcp.specialty,
        hospital=hcp.hospital,
        email=hcp.email,
        phone=hcp.phone,
        address=hcp.address,
        preference_notes=hcp.preference_notes
    )
    db.add(db_hcp)
    db.commit()
    db.refresh(db_hcp)
    return db_hcp


# --- Product CRUD ---
def get_products(db: Session, skip: int = 0, limit: int = 100):
    return db.query(models.Product).offset(skip).limit(limit).all()

def create_product(db: Session, product: schemas.ProductCreate):
    db_product = models.Product(**product.model_dump())
    db.add(db_product)
    db.commit()
    db.refresh(db_product)
    return db_product


# --- Task CRUD ---
def get_tasks(db: Session, skip: int = 0, limit: int = 100):
    return db.query(models.Task).offset(skip).limit(limit).all()

def get_tasks_by_hcp(db: Session, hcp_id: int):
    return db.query(models.Task).filter(models.Task.hcp_id == hcp_id).all()

def create_task(db: Session, task: schemas.TaskCreate):
    db_task = models.Task(**task.model_dump())
    db.add(db_task)
    db.commit()
    db.refresh(db_task)
    return db_task

def update_task_status(db: Session, task_id: int, status: str):
    db_task = db.query(models.Task).filter(models.Task.id == task_id).first()
    if db_task:
        db_task.status = status
        db.commit()
        db.refresh(db_task)
    return db_task


# --- Interaction CRUD ---
def get_interactions(db: Session, skip: int = 0, limit: int = 100):
    db_interactions = db.query(models.Interaction).offset(skip).limit(limit).all()
    # Convert JSON strings to lists
    result = []
    for item in db_interactions:
        result.append(schemas.Interaction(
            id=item.id,
            hcp_id=item.hcp_id,
            interaction_type=item.interaction_type,
            date=item.date,
            discussion_topics=json.loads(item.discussion_topics),
            products_discussed=json.loads(item.products_discussed),
            notes=item.notes,
            follow_up=item.follow_up
        ))
    return result

def get_interaction_by_id(db: Session, interaction_id: int):
    item = db.query(models.Interaction).filter(models.Interaction.id == interaction_id).first()
    if not item:
        return None
    return schemas.Interaction(
        id=item.id,
        hcp_id=item.hcp_id,
        interaction_type=item.interaction_type,
        date=item.date,
        discussion_topics=json.loads(item.discussion_topics),
        products_discussed=json.loads(item.products_discussed),
        notes=item.notes,
        follow_up=item.follow_up
    )

def get_interactions_by_hcp(db: Session, hcp_id: int):
    db_interactions = db.query(models.Interaction).filter(models.Interaction.hcp_id == hcp_id).all()
    result = []
    for item in db_interactions:
        result.append(schemas.Interaction(
            id=item.id,
            hcp_id=item.hcp_id,
            interaction_type=item.interaction_type,
            date=item.date,
            discussion_topics=json.loads(item.discussion_topics),
            products_discussed=json.loads(item.products_discussed),
            notes=item.notes,
            follow_up=item.follow_up
        ))
    return result

def create_interaction(db: Session, interaction: schemas.InteractionCreate):
    db_interaction = models.Interaction(
        hcp_id=interaction.hcp_id,
        interaction_type=interaction.interaction_type,
        date=interaction.date,
        discussion_topics=json.dumps(interaction.discussion_topics),
        products_discussed=json.dumps(interaction.products_discussed),
        notes=interaction.notes,
        follow_up=interaction.follow_up
    )
    db.add(db_interaction)
    db.commit()
    db.refresh(db_interaction)
    
    return schemas.Interaction(
        id=db_interaction.id,
        hcp_id=db_interaction.hcp_id,
        interaction_type=db_interaction.interaction_type,
        date=db_interaction.date,
        discussion_topics=interaction.discussion_topics,
        products_discussed=interaction.products_discussed,
        notes=db_interaction.notes,
        follow_up=db_interaction.follow_up
    )

def update_interaction(db: Session, interaction_id: int, updates: dict):
    db_interaction = db.query(models.Interaction).filter(models.Interaction.id == interaction_id).first()
    if not db_interaction:
        return None
    
    if "interaction_type" in updates:
        db_interaction.interaction_type = updates["interaction_type"]
    if "date" in updates:
        db_interaction.date = updates["date"]
    if "discussion_topics" in updates:
        db_interaction.discussion_topics = json.dumps(updates["discussion_topics"])
    if "products_discussed" in updates:
        db_interaction.products_discussed = json.dumps(updates["products_discussed"])
    if "notes" in updates:
        db_interaction.notes = updates["notes"]
    if "follow_up" in updates:
        db_interaction.follow_up = updates["follow_up"]
        
    db.commit()
    db.refresh(db_interaction)
    
    return schemas.Interaction(
        id=db_interaction.id,
        hcp_id=db_interaction.hcp_id,
        interaction_type=db_interaction.interaction_type,
        date=db_interaction.date,
        discussion_topics=json.loads(db_interaction.discussion_topics),
        products_discussed=json.loads(db_interaction.products_discussed),
        notes=db_interaction.notes,
        follow_up=db_interaction.follow_up
    )
