
# GovScheme AI + Quantum Fraud Shield

A local demonstration platform for auditing synthetic government-welfare applications using classical ML/NLP, PyTorch deep-learning models, a Qiskit simulator, reinforcement-learning triage, a Node.js API/WebSocket gateway, and a bit-packed MongoDB record format.

 **Important:** This is an educational/demo fraud-risk scoring system, not a production eligibility or fraud decision service. Do not use its scores to deny benefits or make decisions about real people without validated models, legal review, human oversight, security controls, and independent testing.

## Architecture

- **Frontend:** React 18 + Vite dashboard (`http://localhost:5173`)
- **API and live events:** Node.js + Express + WebSocket (`http://localhost:4000`)
- **Database:** Embedded local MongoDB by default; optional external MongoDB via `server/.env`
- **AI microservice:** FastAPI (`http://127.0.0.1:8000`)
- **Models:** scikit-learn NLP/classical ML, PyTorch CNN/LSTM, Qiskit StatevectorSampler, and a tabular Q-learning triage agent
- **Storage demo:** `server/bitStorage.js` encodes and decodes audit records into bit-packed words with parity metadata

## Requirements

- Windows 10/11
- Node.js 20 LTS or newer (recommended)
- Python 3.11 or 3.12 (recommended for the pinned scientific packages)
- Internet access for the first dependency installation

## First-time setup

Open PowerShell in the project folder (the folder containing `ai_engine`, `server`, `frontend`, and `start-all.ps1`).

### 1. Install Python dependencies

```powershell
cd ai_engine
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
cd ..
```

If Python 3.12 is not installed, use a compatible Python version and create the virtual environment with that interpreter.

### 2. Install backend dependencies

```powershell
cd server
npm install
Copy-Item .env.example .env -ErrorAction SilentlyContinue
cd ..
```

The server uses embedded MongoDB by default. To use MongoDB Atlas or another MongoDB instance, set `MONGODB_URI` in `server/.env`. Keep credentials private and never commit `.env`.

### 3. Install frontend dependencies

```powershell
cd frontend
npm install
cd ..
```

## Start all services

From the project root:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass -Force
.\start-all.ps1
```

The launcher starts FastAPI first and waits for `/health` to report `online` before starting the Node API. This prevents the initial demo-data seeding step from running before the AI service is ready. It then starts the React dashboard.

Keep the three service windows open.

If PowerShell script execution is restricted, use the manual method below instead.

## Manual start (three terminals)

**Terminal 1 — AI engine**

```powershell
cd <project-folder>\ai_engine
.\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000
```

**Terminal 2 — API and database**

```powershell
cd <project-folder>\server
npm start
```

**Terminal 3 — frontend**

```powershell
cd <project-folder>\frontend
npm run dev
```

Replace `<project-folder>` with the full path to the extracted project folder.

## Verification

Open these URLs:

| Service | URL |
|---|---|
| Dashboard | http://localhost:5173 |
| Node API root | http://localhost:4000/ |
| Node health (checks AI + database) | http://localhost:4000/api/health |
| Applications | http://localhost:4000/api/applications |
| Bit storage metrics | http://localhost:4000/api/storage/bits |
| Model telemetry | http://localhost:4000/api/models/telemetry |
| FastAPI health | http://127.0.0.1:8000/health |
| FastAPI interactive docs | http://127.0.0.1:8000/docs |

The backend health endpoint should return `status: online`, database `connected: true`, and an AI health payload with model readiness fields.

## Tests and production build

```powershell
cd server
node --test
cd ..\frontend
npm run build
```

The bit-storage round-trip test verifies encode/decode and parity metadata. A passing test does not constitute a security or model-accuracy certification.

## Troubleshooting

- **`cd ai_engine` fails:** first return to the project root with `cd ..` as needed. `ai_engine` is a sibling of `server`, not a subfolder inside it.
- **Port already in use:** close the previous service window or identify the process using ports 4000, 5173, or 8000 before restarting.
- **Node health says `degraded` / `fetch failed`:** ensure the AI service is running at `http://127.0.0.1:8000/health`.
- **Initial seed was skipped:** stop and restart the Node server after FastAPI is healthy. The repaired launcher avoids this ordering issue.
- **PowerShell says script is not digitally signed:** run the process-scoped execution-policy command shown above. It only applies to the current PowerShell process.
- **Dependency audit warnings:** inspect with `npm audit` in the affected folder. Do not use `npm audit fix --force` without reviewing potentially breaking upgrades.

## Bit-level storage note

The bit-packing module stores encoded logical fields in 32-bit words and records bit-oriented metrics. These application-level metrics do not mean MongoDB or the underlying disk physically writes individual bits; the operating system and storage engine use byte- and page-oriented I/O.
=======
# GovScheme-AI-Quantum-Fraud-Shield
AI-powered government welfare fraud detection system using ML, Deep Learning, NLP, Reinforcement Learning, and Quantum Computing.
>>>>>>> 93904f111ea36944bd1b70f296b8d82a43e124d2
