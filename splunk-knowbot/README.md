# Splunk KnowBot

AI-powered Splunk knowledge object automation. Connect to any Splunk instance via IP address, pull data, auto-tag events, and create dashboards, alerts, lookups, and more — all from one UI.

---

## Quick Start (Local, No Docker)

### 1. Clone / unzip the project

```
splunk-knowbot/
├── backend/          # Python FastAPI backend
│   ├── main.py       # All API logic, Splunk connectivity, SQLite storage
│   └── requirements.txt
├── src/              # React frontend (TypeScript, Vite)
├── start.sh          # One-command startup
└── package.json
```

### 2. Run everything

```bash
chmod +x start.sh
./start.sh
```

This will:
- Create a Python virtualenv and install dependencies
- Start the FastAPI backend on http://localhost:8000
- Write a `.env` pointing the frontend to the backend
- Start the Vite dev server on http://localhost:5173

Then open **http://localhost:5173** in your browser.

### 3. Manual startup (if preferred)

**Backend:**
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate         # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

**Frontend** (in a separate terminal):
```bash
# Create .env in project root:
echo "VITE_API_BASE_URL=http://localhost:8000" > .env
npm install
npm run dev
```

---

## Connecting to Splunk

Go to **Settings** in the sidebar:

1. Enter your Splunk instance **IP address** or hostname
2. Use port **8089** (the Splunk REST management port — not 8000)
3. Enter your **Splunk username and password** (same as Splunk Web login)
4. Choose `https` (default) or `http`
5. Click **Connect to Splunk**

> **Port 8089** is Splunk's REST API port. Make sure it's reachable from your machine. If you're connecting to a remote Splunk, ensure your firewall allows inbound TCP 8089.

Once connected, you can:
- **Pull Events** — run any SPL and import results into KnowBot
- **Create Tags** — tag events via regex rules, auto-applied on ingest
- **Build Dashboards** — from tagged data
- **Create Alerts** — threshold-based, from tags
- **Use AI Assistant** — generates SPL, regex, alerts, dashboards

### Common connection issues

| Error | Fix |
|-------|-----|
| "Cannot reach host" | Check IP address is correct and reachable (`ping <ip>`) |
| Connection timeout | Port 8089 is blocked — check firewall on Splunk server |
| 401 Unauthorized | Wrong username or password |
| SSL error | Try switching to `http` if Splunk is not using TLS |
| "management port" errors | Ensure you're using port 8089, not 8000 (web UI) |

---

## AI Assistant

The AI assistant works with any provider — you supply the API key:

1. Go to **Settings → AI Assistant**
2. Choose **Anthropic** (Claude) or **OpenAI** (ChatGPT)
3. Paste your API key
4. Optionally specify a model
5. Click **Save AI Settings**

The AI key is stored in the local SQLite database and used only for backend API calls. Without a key, KnowBot uses smart templates for generation.

### Getting API keys
- **Anthropic**: https://console.anthropic.com → API Keys
- **OpenAI**: https://platform.openai.com → API Keys

---

## Features

### Tag Studio
Create regex-based tags. Every event ingested is auto-tagged by matching rules against the raw event text. Tags track count, severity, MITRE ATT&CK techniques, and more.

### Dashboard Builder
Build Splunk dashboards from tags. Define SPL panels (timechart, table, single value) and export JSON config for deployment to Splunk.

### Alert Studio
Create saved search alerts. Define SPL, schedule (cron), threshold, severity, and actions. Export for Splunk deployment.

### Lookup Manager
Create lookup tables from event data. Define fields, upload CSVs, manage lookup definitions.

### AI Assistant (Copilot)
Modes:
- **SPL** — generates Splunk search queries from natural language
- **Regex** — generates field extraction patterns
- **Alert** — generates complete alert configs
- **Dashboard** — generates dashboard JSON
- **Explain** — explains any SPL query
- **Chat** — general Splunk Q&A

### Repository
All knowledge objects (tags, dashboards, alerts, lookups) stored with full version history. Roll back to any previous version.

### Storage (SQLite)
All data is persisted in `backend/knowbot.db`. Full CRUD:
- Tags: create, read, update, delete
- Knowledge objects: versioned, with history and rollback
- Logs: searchable by query, tag, severity
- Integrations: manage external connections
- Activity log: full audit trail

---

## API Documentation

FastAPI auto-generates interactive API docs at:
- **http://localhost:8000/docs** (Swagger UI)
- **http://localhost:8000/redoc**

Key endpoints:
```
POST /splunk/connect          Connect to Splunk instance
POST /splunk/disconnect       Disconnect
GET  /splunk/status           Connection status
POST /splunk/search           Run SPL on connected Splunk
POST /splunk/ingest-events    Pull events from Splunk into local store
GET  /splunk/indexes          List available indexes

GET  /tags                    List all tags
POST /tags                    Create tag
PATCH /tags/:id               Update tag
DELETE /tags/:id              Delete tag

GET  /knowledge-objects       List all KOs
POST /knowledge-objects       Create KO (dashboard, alert, lookup, etc.)
PATCH /knowledge-objects/:id  Update KO (auto-bumps version)
POST /knowledge-objects/:id/rollback  Roll back to previous version

POST /ai/generate             AI generation (SPL, regex, alert, dashboard)

GET  /settings/ai             Get AI provider config
POST /settings/ai             Save AI provider config
```

---

## Requirements

- **Python 3.11+**
- **Node.js 18+** and npm
- Internet access (for npm packages and AI API calls)
- Splunk instance accessible on port 8089
