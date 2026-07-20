# SPY — Can You Spot the AI?

A real-time multiplayer browser game where humans compete to detect AI-generated answers. Powered by a local SmolLM2-135M model running on your own machine.

## How It Works

1. **Create/Join a Room** — Players connect from their browsers
2. **Ask a Question** — The current "asker" types any question
3. **Everyone Answers** — All other players submit answers (5–10 words). A local AI model also generates an answer styled to blend in with the humans
4. **Vote** — The asker sees all answers anonymized and must pick the AI-generated one
5. **Score** — Correct guess = +1 for the asker. Wrong guess = +1 for the accused player
6. **First to 10 points wins**

## Quick Start (Docker)

```bash
# 1. Clone and enter the project
git clone https://github.com/Fais649/Spy.git
cd Spy

# 2. Set your HuggingFace token (required for gated model access)
echo "HUGGING_FACE_TOKEN=your_token_here" > .env

# 3. Download model weights (run once before building)
pip install huggingface-hub
huggingface-cli download HuggingFaceTB/SmolLM2-135M --local-dir models/smollm2

# 4. Build the frontend
cd frontend && npm install && npm run build && cd ..

# 5. Start everything
docker compose up -d

# 6. Open http://localhost — the game is ready!
```

## Quick Start (Development)

You need Python 3.12, Node 22, uv, and npm installed.

```bash
# Terminal 1 — Backend
uv sync
uv run uvicorn backend.main:app --host 0.0.0.0 --port 8000 --reload

# Terminal 2 — Frontend
cd frontend
npm install
npm run dev
```

Open http://localhost:5173

## Tech Stack

- **Backend**: FastAPI, WebSockets, Pydantic, ChromaDB
- **AI**: SmolLM2-135M via HuggingFace Transformers + PyTorch
- **Frontend**: React 19, Vite, Tailwind CSS 4
- **Infrastructure**: Docker, Docker Compose, Nginx

## Game Rules

- Minimum 2 players to start
- Answers must be 5–10 words
- 60-second timeout per answer phase
- First player to 10 points wins
- AI uses RAG (past Q&A from ChromaDB) + style mimicry of current answers to blend in
