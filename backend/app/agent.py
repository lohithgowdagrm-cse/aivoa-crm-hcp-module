import os
import json
import re
from datetime import datetime
from typing import Annotated, Sequence, TypedDict, List, Dict, Any, Optional
from sqlalchemy.orm import Session

# LangChain and LangGraph imports
from langchain_core.messages import BaseMessage, HumanMessage, AIMessage, ToolMessage
from langchain_core.tools import tool
from langchain_core.language_models import BaseChatModel
from langgraph.graph import StateGraph, END
from langgraph.graph.message import add_messages

from .database import SessionLocal
from . import crud, schemas, models

# Define the State of our Agent
class AgentState(TypedDict):
    messages: Annotated[Sequence[BaseMessage], add_messages]
    hcp_id: Optional[int]
    current_draft: Optional[Dict[str, Any]]
    trace: List[schemas.TraceStep]

# Establish the Database Tools helper functions
def get_db_session():
    return SessionLocal()

# --- Tool 1: Get HCP Profile ---
@tool
def get_hcp_profile(hcp_id: int) -> str:
    """Retrieves detailed profile information for a specific Healthcare Professional (HCP).
    Use this when you need contact info, specialties, hospital details, or contact preferences."""
    db = get_db_session()
    try:
        hcp = crud.get_hcp(db, hcp_id)
        if not hcp:
            return f"Error: HCP with ID {hcp_id} not found."
        
        profile = {
            "id": hcp.id,
            "name": hcp.name,
            "specialty": hcp.specialty,
            "hospital": hcp.hospital,
            "email": hcp.email,
            "phone": hcp.phone,
            "address": hcp.address,
            "preference_notes": hcp.preference_notes
        }
        return json.dumps(profile)
    finally:
        db.close()

# --- Tool 2: Search Interaction History ---
@tool
def search_interaction_history(hcp_id: int, query: str) -> str:
    """Searches prior interactions and notes with a specific HCP for topics, questions, or drug discussions."""
    db = get_db_session()
    try:
        interactions = crud.get_interactions_by_hcp(db, hcp_id)
        matches = []
        q = query.lower()
        for idx, inter in enumerate(interactions):
            notes_match = q in (inter.notes or "").lower()
            topic_match = any(q in t.lower() for t in inter.discussion_topics)
            prod_match = any(q in p.lower() for p in inter.products_discussed)
            
            if notes_match or topic_match or prod_match or q == "":
                matches.append({
                    "id": inter.id,
                    "date": inter.date,
                    "type": inter.interaction_type,
                    "topics": inter.discussion_topics,
                    "products": inter.products_discussed,
                    "notes": inter.notes,
                    "follow_up": inter.follow_up
                })
        
        if not matches:
            return f"No matching interactions found for HCP ID {hcp_id} with query '{query}'."
        return json.dumps(matches[:5])  # Return top 5 matches
    finally:
        db.close()

# --- Tool 3: Log Interaction ---
@tool
def log_interaction(
    hcp_id: int, 
    interaction_type: str, 
    discussion_topics: List[str], 
    products_discussed: List[str], 
    notes: str, 
    follow_up: Optional[str] = ""
) -> str:
    """Logs a new interaction with an HCP. It registers the type (In-Person, Video Call, Phone Call, Email),
    topics discussed, drugs/products, detailed notes, and any follow-up actions.
    This creates an official log in the database."""
    db = get_db_session()
    try:
        hcp = crud.get_hcp(db, hcp_id)
        if not hcp:
            return f"Error: Cannot log interaction. HCP ID {hcp_id} does not exist."
        
        date_str = datetime.now().strftime("%Y-%m-%d")
        # Validate interaction type
        valid_types = ["In-Person", "Video Call", "Phone Call", "Email"]
        formatted_type = interaction_type.title()
        if formatted_type not in valid_types:
            # Match close types
            if "person" in interaction_type.lower():
                formatted_type = "In-Person"
            elif "video" in interaction_type.lower() or "zoom" in interaction_type.lower() or "teams" in interaction_type.lower():
                formatted_type = "Video Call"
            elif "phone" in interaction_type.lower() or "call" in interaction_type.lower():
                formatted_type = "Phone Call"
            else:
                formatted_type = "Email"

        # Create interaction
        create_schema = schemas.InteractionCreate(
            hcp_id=hcp_id,
            interaction_type=formatted_type,
            date=date_str,
            discussion_topics=discussion_topics,
            products_discussed=products_discussed,
            notes=notes,
            follow_up=follow_up
        )
        new_inter = crud.create_interaction(db, create_schema)
        
        response = {
            "status": "success",
            "message": f"Successfully logged {formatted_type} interaction with {hcp.name} on {date_str}.",
            "interaction": {
                "id": new_inter.id,
                "hcp_id": new_inter.hcp_id,
                "hcp_name": hcp.name,
                "interaction_type": new_inter.interaction_type,
                "date": new_inter.date,
                "discussion_topics": new_inter.discussion_topics,
                "products_discussed": new_inter.products_discussed,
                "notes": new_inter.notes,
                "follow_up": new_inter.follow_up
            }
        }
        return json.dumps(response)
    finally:
        db.close()

# --- Tool 4: Edit Interaction ---
@tool
def edit_interaction(interaction_id: int, updates: Dict[str, Any]) -> str:
    """Edits/updates an existing logged interaction in the database.
    Pass the interaction_id and a dictionary of the fields to update (e.g. {'notes': 'new notes', 'discussion_topics': ['Efficacy']})."""
    db = get_db_session()
    try:
        interaction = crud.get_interaction_by_id(db, interaction_id)
        if not interaction:
            return f"Error: Interaction with ID {interaction_id} not found."
        
        updated_inter = crud.update_interaction(db, interaction_id, updates)
        
        response = {
            "status": "success",
            "message": f"Successfully updated interaction {interaction_id}.",
            "interaction": {
                "id": updated_inter.id,
                "hcp_id": updated_inter.hcp_id,
                "interaction_type": updated_inter.interaction_type,
                "date": updated_inter.date,
                "discussion_topics": updated_inter.discussion_topics,
                "products_discussed": updated_inter.products_discussed,
                "notes": updated_inter.notes,
                "follow_up": updated_inter.follow_up
            }
        }
        return json.dumps(response)
    finally:
        db.close()

# --- Tool 5: Create Follow-up Task ---
@tool
def create_followup_task(hcp_id: int, title: str, due_date: str, notes: Optional[str] = "") -> str:
    """Creates a follow-up task or reminder action for a specific HCP.
    Specify hcp_id, a title describing the task, a due_date (YYYY-MM-DD), and details/notes."""
    db = get_db_session()
    try:
        hcp = crud.get_hcp(db, hcp_id)
        if not hcp:
            return f"Error: Cannot create task. HCP ID {hcp_id} does not exist."
        
        # Validate or parse date
        try:
            datetime.strptime(due_date, "%Y-%m-%d")
        except ValueError:
            # If not YYYY-MM-DD, set a default of 3 days from now
            due_date = (datetime.now().replace(hour=0, minute=0, second=0, microsecond=0)).strftime("%Y-%m-%d")
            
        task_schema = schemas.TaskCreate(
            hcp_id=hcp_id,
            title=title,
            due_date=due_date,
            status="Pending",
            notes=notes
        )
        new_task = crud.create_task(db, task_schema)
        
        response = {
            "status": "success",
            "message": f"Successfully scheduled follow-up task '{title}' for {hcp.name} due on {due_date}.",
            "task": {
                "id": new_task.id,
                "hcp_id": new_task.hcp_id,
                "title": new_task.title,
                "due_date": new_task.due_date,
                "status": new_task.status,
                "notes": new_task.notes
            }
        }
        return json.dumps(response)
    finally:
        db.close()

# List of tools
tools_list = [
    get_hcp_profile,
    search_interaction_history,
    log_interaction,
    edit_interaction,
    create_followup_task
]
tools_by_name = {tool.name: tool for tool in tools_list}

# --- LANGGRAPH FLOW IMPLEMENTATION ---

# Check if Groq API Key is configured
GROQ_API_KEY = os.getenv("GROQ_API_KEY", "")

# 1. Standard LLM LangGraph implementation
def run_langgraph_agent(message: str, hcp_id: Optional[int], chat_history: List[schemas.ChatMessage]) -> schemas.ChatResponse:
    trace = []
    
    # Check if key is empty. If so, fall back to high-fidelity mock graph.
    if not GROQ_API_KEY:
        return run_mock_agent(message, hcp_id, chat_history)

    try:
        from langchain_groq import ChatGroq
        
        # Initialize Groq LLM
        llm = ChatGroq(
            temperature=0.2,
            model_name="gemma2-9b-it",
            groq_api_key=GROQ_API_KEY
        )
        llm_with_tools = llm.bind_tools(tools_list)
        
        # Define agent graph logic
        def agent_node(state: AgentState):
            trace.append(schemas.TraceStep(node="agent", tool_called=None))
            msgs = state["messages"]
            
            # System prompt to ground the LLM
            sys_msg = (
                "You are an AI Sales Copilot for a pharmaceutical/life sciences CRM. "
                "You help sales representatives log, edit, and search interactions with Healthcare Professionals (HCPs). "
                f"The currently selected HCP ID is {state['hcp_id']}. "
                "Always invoke tools when requested (e.g. logging a new interaction, editing one, searching history, or scheduling tasks). "
                "When logging, make sure to extract or ask for: interaction_type (In-Person, Video Call, Phone Call, Email), "
                "discussion_topics (e.g., Clinical Trials, Pricing, Side Effects, Efficacy), products_discussed, notes/summary, and follow_up.\n"
                "Important: When calling a tool, pass the correct parameter types (e.g. lists for topics/products, int for HCP IDs)."
            )
            
            history = [HumanMessage(content=sys_msg)] + list(msgs)
            response = llm_with_tools.invoke(history)
            return {"messages": [response]}
        
        def tool_node(state: AgentState):
            last_message = state["messages"][-1]
            tool_outputs = []
            
            for tool_call in last_message.tool_calls:
                tool_name = tool_call["name"]
                tool_args = tool_call["args"]
                
                # Check for active hcp_id if missing in args
                if "hcp_id" in tool_args and (tool_args["hcp_id"] is None or tool_args["hcp_id"] == 0) and state["hcp_id"]:
                    tool_args["hcp_id"] = state["hcp_id"]
                    
                trace.append(schemas.TraceStep(
                    node="action",
                    tool_called=tool_name,
                    tool_input=tool_args
                ))
                
                t = tools_by_name[tool_name]
                output = t.invoke(tool_args)
                
                # Record output back to trace
                trace[-1].tool_output = output
                
                tool_outputs.append(ToolMessage(
                    content=str(output),
                    tool_call_id=tool_call["id"],
                    name=tool_name
                ))
                
            return {"messages": tool_outputs}
            
        def should_continue(state: AgentState):
            last_msg = state["messages"][-1]
            if hasattr(last_msg, "tool_calls") and last_msg.tool_calls:
                return "tools"
            return END

        # Define Graph
        workflow = StateGraph(AgentState)
        workflow.add_node("agent", agent_node)
        workflow.add_node("tools", tool_node)
        
        workflow.set_entry_point("agent")
        workflow.add_conditional_edges(
            "agent",
            should_continue,
            {
                "tools": "tools",
                END: END
            }
        )
        workflow.add_edge("tools", "agent")
        
        graph = workflow.compile()
        
        # Prepare inputs
        formatted_messages = []
        for msg in chat_history:
            if msg.sender == "user":
                formatted_messages.append(HumanMessage(content=msg.text))
            else:
                formatted_messages.append(AIMessage(content=msg.text))
        formatted_messages.append(HumanMessage(content=message))
        
        # Run graph
        initial_state = {
            "messages": formatted_messages,
            "hcp_id": hcp_id,
            "current_draft": None,
            "trace": []
        }
        
        result_state = graph.invoke(initial_state)
        
        # Parse final answer and any draft details
        final_msg = result_state["messages"][-1].content
        
        # Try to identify if a draft was updated by examining tool calls
        updated_draft = None
        for msg in reversed(result_state["messages"]):
            if isinstance(msg, ToolMessage) and msg.name in ["log_interaction", "edit_interaction"]:
                try:
                    data = json.loads(msg.content)
                    if data.get("status") == "success":
                        updated_draft = data.get("interaction")
                except Exception:
                    pass
                    
        return schemas.ChatResponse(
            reply=final_msg,
            trace=trace,
            updated_draft=updated_draft
        )
        
    except Exception as e:
        # Fall back to mock if error occurs (e.g. rate limit, bad API key)
        print(f"Error in LangGraph/Groq: {e}. Falling back to mock agent...")
        return run_mock_agent(message, hcp_id, chat_history, error_prefix=f"(Groq Error Fallback: {e}) ")


# 2. Mock Agent Flow (Zero-dependency natural language parser)
# It parses phrases using regex, executes actual tools, and generates trace steps
def run_mock_agent(message: str, hcp_id: Optional[int], chat_history: List[schemas.ChatMessage], error_prefix: str = "") -> schemas.ChatResponse:
    trace = []
    text = message.lower()
    
    # Default outputs
    reply = ""
    updated_draft = None
    
    db = get_db_session()
    try:
        # Resolve active HCP
        active_hcp = None
        if hcp_id:
            active_hcp = crud.get_hcp(db, hcp_id)
        
        # Check if we should find another HCP from the text (e.g. "Dr. Chen" or "Jane Smith")
        all_hcps = crud.get_hcps(db)
        hcp_match = None
        for doc in all_hcps:
            # Check doctor name
            doc_lastname = doc.name.split()[-1].lower() # e.g. "chen", "smith"
            doc_fullname = doc.name.lower() # e.g. "dr. jane smith"
            if doc_lastname in text or doc_fullname in text:
                hcp_match = doc
                break
                
        effective_hcp_id = hcp_match.id if hcp_match else (hcp_id if hcp_id else None)
        effective_hcp_name = hcp_match.name if hcp_match else (active_hcp.name if active_hcp else "the doctor")

        # NODE 1: Agent decides what to do
        trace.append(schemas.TraceStep(node="agent", tool_called=None))

        # Check for interaction type
        inter_type = "In-Person"
        if "email" in text or "mail" in text:
            inter_type = "Email"
        elif "video" in text or "zoom" in text or "teams" in text:
            inter_type = "Video Call"
        elif "phone" in text or "call" in text:
            inter_type = "Phone Call"
        elif "meeting" in text or "person" in text:
            inter_type = "In-Person"
        
        # Check for products
        products = []
        product_list = [p.name for p in crud.get_products(db)]
        for prod in product_list:
            if prod.lower() in text:
                products.append(prod)
        if not products and active_hcp:
            # Guess based on specialty
            if active_hcp.specialty == "Cardiologist":
                products = ["CardioPlus"]
            elif active_hcp.specialty == "Oncologist":
                products = ["Oncaxil"]
                
        # Check for topics
        topics = []
        possible_topics = ["Clinical Trials", "Efficacy", "Side Effects", "Pricing", "Safety", "Copay"]
        for topic in possible_topics:
            if topic.lower() in text:
                topics.append(topic)
        if not topics:
            topics = ["Clinical Trials"]

        # Parse follow up instructions
        follow_up = ""
        follow_up_match = re.search(r'(?:follow up|follow-up|remind me to|next step|send)\s+(?:by|to)?\s*([^.]+)', text)
        if follow_up_match:
            follow_up = follow_up_match.group(1).strip().capitalize()
        else:
            follow_up = "Send follow-up details to HCP."

        # Case A: Edit interaction request
        # e.g., "edit interaction 1 with notes: new note" or "change notes of log 2 to: hello"
        edit_match = re.search(r'(?:edit|change|update|modify)\s+interaction\s+(\d+)', text)
        if edit_match:
            inter_id = int(edit_match.group(1))
            
            # Extract updates
            updates = {}
            if "note" in text:
                # Find content after notes/note:
                note_part = re.search(r'(?:notes|note|summary)\s*(?:to|is)?\s*([^.]+)', text)
                if note_part:
                    updates["notes"] = note_part.group(1).strip()
            if "topic" in text:
                updates["discussion_topics"] = topics
            if "product" in text:
                updates["products_discussed"] = products
            if not updates:
                updates["notes"] = "Updated note details from conversational copilot."
                
            tool_args = {"interaction_id": inter_id, "updates": updates}
            trace.append(schemas.TraceStep(
                node="action",
                tool_called="edit_interaction",
                tool_input=tool_args
            ))
            
            res_str = edit_interaction.invoke(tool_args)
            trace[-1].tool_output = res_str
            
            res_data = json.loads(res_str)
            updated_draft = res_data.get("interaction")
            reply = f"{error_prefix}I have successfully updated interaction #{inter_id} with the new details. The changes have been synced to the database and UI form."
            
        # Case B: Log interaction request
        # e.g., "log an in-person meeting with dr smith about cardioplus. Notes: he loved it"
        elif "log" in text or "record" in text or "write down" in text or "save interaction" in text or "just met" in text or "just called" in text:
            if not effective_hcp_id:
                reply = f"{error_prefix}To log an interaction, please select an HCP first or mention their name (e.g. Dr. Jane Smith) in your message."
            else:
                # Extract summary notes
                summary_notes = ""
                notes_match = re.search(r'(?:notes|note|summary|detail|details|said)\s*(?:to|is|that)?\s*([^.]+)', text)
                if notes_match:
                    summary_notes = notes_match.group(1).strip().capitalize()
                else:
                    summary_notes = f"Completed {inter_type.lower()} interaction with {effective_hcp_name}. Discussed {', '.join(products)}."

                tool_args = {
                    "hcp_id": effective_hcp_id,
                    "interaction_type": inter_type,
                    "discussion_topics": topics,
                    "products_discussed": products,
                    "notes": summary_notes,
                    "follow_up": follow_up
                }
                
                trace.append(schemas.TraceStep(
                    node="action",
                    tool_called="log_interaction",
                    tool_input=tool_args
                ))
                
                res_str = log_interaction.invoke(tool_args)
                trace[-1].tool_output = res_str
                
                res_data = json.loads(res_str)
                updated_draft = res_data.get("interaction")
                reply = f"{error_prefix}I have processed your chat and logged the interaction for {effective_hcp_name}. The form draft and database have been updated."

        # Case C: Create a follow-up task
        # e.g. "schedule task to call jane smith next week" or "create a follow-up: send clinical details"
        elif "task" in text or "schedule" in text or "remind" in text or "todo" in text or "follow-up" in text:
            if not effective_hcp_id:
                reply = f"{error_prefix}To schedule a task, please select an HCP first or specify the doctor's name."
            else:
                task_title = "Follow-up task"
                title_match = re.search(r'(?:task|remind me to|schedule|follow-up)\s+([^.]{5,})', text)
                if title_match:
                    task_title = title_match.group(1).strip().capitalize()
                
                due_date = (datetime.now().replace(hour=0, minute=0, second=0, microsecond=0)).strftime("%Y-%m-%d")
                
                tool_args = {
                    "hcp_id": effective_hcp_id,
                    "title": task_title,
                    "due_date": due_date,
                    "notes": f"Scheduled task via AI Copilot: {task_title}"
                }
                
                trace.append(schemas.TraceStep(
                    node="action",
                    tool_called="create_followup_task",
                    tool_input=tool_args
                ))
                
                res_str = create_followup_task.invoke(tool_args)
                trace[-1].tool_output = res_str
                
                res_data = json.loads(res_str)
                reply = f"{error_prefix}I have scheduled a new follow-up task: '{task_title}' for {effective_hcp_name}. It has been saved in the database."

        # Case D: Search interaction history
        # e.g., "search history for cardioplus" or "what did I discuss with dr smith last time?"
        elif "search" in text or "history" in text or "past" in text or "prior" in text or "discuss" in text:
            if not effective_hcp_id:
                reply = f"{error_prefix}To search interaction history, please select an HCP first or specify the doctor's name."
            else:
                search_query = ""
                # extract query word (like drug name)
                for word in text.split():
                    if word.capitalize() in product_list or word.capitalize() in possible_topics:
                        search_query = word
                        break
                
                tool_args = {"hcp_id": effective_hcp_id, "query": search_query}
                
                trace.append(schemas.TraceStep(
                    node="action",
                    tool_called="search_interaction_history",
                    tool_input=tool_args
                ))
                
                res_str = search_interaction_history.invoke(tool_args)
                trace[-1].tool_output = res_str
                
                try:
                    records = json.loads(res_str)
                    if isinstance(records, list):
                        records_summary = "\n".join([f"- {r['date']} ({r['type']}): {r['notes']}" for r in records])
                        reply = f"{error_prefix}Here is what I found in the interaction history for {effective_hcp_name}:\n{records_summary}"
                    else:
                        reply = f"{error_prefix}{res_str}"
                except Exception:
                    reply = f"{error_prefix}Search output: {res_str}"

        # Case E: Request HCP Profile
        # e.g., "tell me about dr smith" or "get profile of jane smith"
        elif "profile" in text or "tell me about" in text or "who is" in text:
            if not effective_hcp_id:
                reply = f"{error_prefix}Could you please select or specify the name of the HCP whose profile you'd like to retrieve?"
            else:
                tool_args = {"hcp_id": effective_hcp_id}
                
                trace.append(schemas.TraceStep(
                    node="action",
                    tool_called="get_hcp_profile",
                    tool_input=tool_args
                ))
                
                res_str = get_hcp_profile.invoke(tool_args)
                trace[-1].tool_output = res_str
                
                profile = json.loads(res_str)
                reply = f"{error_prefix}Here is the profile for {profile['name']}:\n" \
                        f"- Specialty: {profile['specialty']}\n" \
                        f"- Hospital: {profile['hospital']}\n" \
                        f"- Contact: {profile['email']} | {profile['phone']}\n" \
                        f"- Address: {profile['address']}\n" \
                        f"- Notes: {profile['preference_notes']}"
        
        # Case F: General greeting / helper info
        else:
            doc_info = f" with {effective_hcp_name}" if effective_hcp_id else ""
            reply = f"{error_prefix}Hi! I'm your AI Sales Copilot. I'm connected to the HCP module database. " \
                    f"I can help you with the following tasks{doc_info}:\n" \
                    f"1. **Log an interaction**: e.g., 'Log an in-person meeting about CardioPlus. Notes: Discussed side effects.'\n" \
                    f"2. **Edit a log**: e.g., 'Edit interaction 1 with notes: updated notes.'\n" \
                    f"3. **Search past logs**: e.g., 'Search history for CardioPlus'\n" \
                    f"4. **View profile**: e.g., 'Get profile of Jane Smith'\n" \
                    f"5. **Schedule follow-ups**: e.g., 'Schedule a follow-up task: Send trial results next Monday.'"

        # Return to agent node to wrap up response
        trace.append(schemas.TraceStep(node="agent", tool_called=None))

        return schemas.ChatResponse(
            reply=reply,
            trace=trace,
            updated_draft=updated_draft
        )
    finally:
        db.close()
