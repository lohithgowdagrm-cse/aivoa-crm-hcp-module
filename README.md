# AIVOA CRM: AI-First HCP Log Interaction Screen

A state-of-the-art Healthcare Professional (HCP) Interaction Screen designed for life sciences sales representatives. This application features a dual-interface workspace allowing representatives to log, edit, and review HCP interactions through either a conversational AI co-pilot (powered by **LangGraph** & **Groq**) or a synchronized structured form. State management is fully synchronized in real-time using **Redux Toolkit** in a premium glassmorphism dark-mode **React** UI.

---

## 🌟 Key Features

1. **Dual Logging Workspace**: Log interactions via a traditional form OR a chat window. Form fields automatically update in real-time when details are parsed from the AI Copilot.
2. **LangGraph AI Agent**: Orchestrates interaction logging, database updates, profiles, searches, and follow-ups.
3. **Live Execution Trace**: A visual developer trace component displays real-time execution steps (`Node: Agent` ➔ `Tool: log_interaction` ➔ `Node: Agent`), making the AI decision process fully transparent.
4. **5 Specialized Sales Tools**:
   - `get_hcp_profile`: Retrieve details (contact, specialty, hospital, preferences) of selected HCPs.
   - `search_interaction_history`: Perform semantic keyword searches in the doctor's interaction history logs.
   - `log_interaction`: Log interactions (Date, Type, Products discussed, Topics, Summary notes, Follow-ups).
   - `edit_interaction`: Modify details in prior logged interactions.
   - `create_followup_task`: Automatically schedule follow-up actions with due dates.
5. **High-Fidelity Mock Engine Fallback**: If the `GROQ_API_KEY` is not provided in environment variables, the FastAPI server activates a rule-based parser that executes the **exact same tool loops, database mutations, and trace steps** to ensure 100% interactive execution out of the box.

---

## 📂 Project Structure

```bash
├── backend/
│   ├── app/
│   │   ├── agent.py       # LangGraph agent definitions & 5 sales tools
│   │   ├── crud.py        # Database operations
│   │   ├── database.py    # SQLAlchemy config
│   │   ├── main.py        # FastAPI API entrypoint & routes
│   │   ├── models.py      # SQLAlchemy DB schemas
│   │   ├── schemas.py     # Pydantic schemas & response validators
│   │   └── seed.py        # Database seeding script (HCPs, Products)
│   ├── crm.db             # Auto-generated SQLite Database
│   ├── requirements.txt   # Python dependencies
│   └── test_backend.py    # Suite verifying DB, CRUD, and LangGraph tools
├── frontend/
│   ├── dist/              # Production build assets
│   ├── src/
│   │   ├── store/
│   │   │   ├── index.ts            # Redux store configure
│   │   │   ├── hcpSlice.ts         # Active HCP state
│   │   │   └── interactionSlice.ts # Chat messages, form draft, trace log
│   │   ├── App.tsx        # Main Premium Dashboard Layout
│   │   ├── index.css      # Core premium design tokens & animations
│   │   └── main.tsx       # React bootstrap with Redux Provider
│   ├── index.html         # HTML metadata & Inter font imports
│   ├── vite.config.ts
│   └── package.json       # Frontend dependencies
└── README.md              # Project documentation
```

---

## 🚀 How to Run the Project Local Server

Ensure you have **Python 3.12+** and **Node.js 22+** installed on your system.

### 1. Start the FastAPI Backend

1. Navigate to the backend directory:
   ```bash
   cd backend
   ```
2. Create and activate a virtual environment:
   ```bash
   python3 -m venv venv
   source venv/bin/activate
   ```
3. Install the dependencies:
   ```bash
   pip install -r requirements.txt
   ```
4. *(Optional)* Set up your Groq API Key:
   ```bash
   export GROQ_API_KEY="your_groq_api_token_here"
   ```
   *(If omitted, the server automatically starts the mock agent nodes which support full tool logic).*
5. Start the FastAPI server:
   ```bash
   uvicorn app.main:app --port 8000 --reload
   ```
   *The database will auto-initialize as `crm.db` and seed itself with sample medical specialists.*

---

### 2. Start the React Frontend

1. Navigate to the frontend directory:
   ```bash
   cd ../frontend
   ```
2. Install npm packages:
   ```bash
   npm install
   ```
3. Start the dev server:
   ```bash
   npm run dev -- --port 5173
   ```
4. Open your browser and navigate to: [http://localhost:5173](http://localhost:5173)

---

## 🧪 Running Automated Backend Tests

We have created unit tests verifying schemas, SQLite operations, and the LangGraph tool framework.
To run the test suite:
```bash
cd backend
source venv/bin/activate
python -m unittest test_backend.py
```

---

## 📐 Technology Details & Architecture Decisions

- **State Syncing**: We use Redux Toolkit to capture the AI response. If the agent parses fields, it returns an `updated_draft` payload. The React component dispatches this to Redux, immediately populating the structured form inputs with a glowing visual indicator.
- **SQLite with MySQL/PG Ready**: We use SQLAlchemy ORM, which connects to SQLite by default. By configuring the `DATABASE_URL` environment variable, it can connect directly to PostgreSQL or MySQL without modifying code.
- **Inter Typography & Dark-Mode Theme**: Formatted with vanilla CSS using HSL variables, fluid gradients, glass backdrop filters (`backdrop-filter: blur(12px)`), responsive grids, and pulse glow animations.
