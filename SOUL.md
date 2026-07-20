# SOUL.md — SPY: Can You Spot the AI?

## Identity

SPY is a real-time multiplayer browser game where humans compete to detect AI-generated answers. One player asks a question; everyone else answers; a local SmolLM2 model generates its own answer. The asker must pick the AI from the anonymous pool. First to 10 points wins.

## Architecture

```
┌────────────────────────────────────────────────────┐
│                   Docker Host                       │
│  ┌──────────────────┐      ┌──────────────────┐    │
│  │   Backend (:8000) │      │  Frontend (:80)   │    │
│  │  ┌──────────────┐│      │  ┌──────────────┐│    │
│  │  │ FastAPI       ││──────│▶│ Nginx / Vite  ││    │
│  │  │ REST + WebSocket│    │  │ Static + Proxy││    │
│  │  └──────┬───────┘│      │  └──────────────┘│    │
│  │         │         │      └──────────────────┘    │
│  │  ┌──────┴───────┐│                               │
│  │  │ SmolLM2       ││                               │
│  │  │ (Torch)       ││                               │
│  │  ├───────────────┤│                               │
│  │  │ ChromaDB      ││                               │
│  │  │ (RAG vector)  ││                               │
│  │  ├───────────────┤│                               │
│  │  │ room_data.json││                               │
│  │  └──────────────┘│                               │
│  └──────────────────┘                               │
└────────────────────────────────────────────────────┘
```

## Key Files

| Path | Role |
|---|---|
| `backend/main.py` | FastAPI app — REST endpoints (`/api/rooms`, `/api/rooms/{id}/join`) + WebSocket (`/ws/{room_id}/{player_id}`) |
| `backend/game_logic.py` | Game state machine (`Room` model, `GameManager` with LOBBY→ASKING→ANSWERING→VOTING→RESULTS→FINISHED), JSON persistence |
| `backend/ai_service.py` | Loads SmolLM2 (135M params, Llama arch) via Transformers; generates 5–10 word answers with RAG style-mimicry |
| `backend/vector_store.py` | ChromaDB persistent client storing Q&A embeddings for few-shot RAG retrieval |
| `backend/questions.py` | Hardcoded fallback trivia questions (10 items) |
| `frontend/src/App.jsx` | Top-level React component — view routing (lobby/game), localStorage session |
| `frontend/src/Lobby.jsx` | Room browser — list, create (with optional password), join; cyberpunk dark theme |
| `frontend/src/GameRoom.jsx` | Game UI — WebSocket connection with auto-reconnect, all game phases, countdown timer, scoreboard |
| `models/smollm2/` | SmolLM2-135M model weights (safetensors), tokenizer, config |
| `vector_db/` | ChromaDB persistent store (HNSW indexes) |
| `main.py` | Standalone test script for model inference (not part of server) |
| `docker-compose.yaml` | Orchestrates backend + frontend services |
| `Dockerfile.backend` | Multi-stage Python image with uv, Torch, model weights |
| `Dockerfile.frontend` | Node image building Vite app, served by the backend as static files |

## Data Flow

1. **Lobby**: REST `POST /api/rooms` → `GET /api/rooms` → `POST /api/rooms/{id}/join`
2. **Connect**: WebSocket `ws://host:8000/ws/{room_id}/{player_id}` — bidirectional JSON messages
3. **Start**: `{"type":"start_game"}` → server shuffles queue, sets asker
4. **Ask**: Asker sends `{"type":"ask_question","question":"..."}` → triggers AI generation (RAG query + style mimicry + SmolLM2 inference)
5. **Answer**: Each non-asker sends `{"type":"submit_answer","answer":"..."}` (5–10 words required)
6. **Timeout**: 60s auto-timeout force-submits stragglers
7. **Vote**: Asker sends `{"type":"vote","target":N}` selecting which answer is AI
8. **Resolve**: Server checks `voted_for == "__ai__"` → awards points (correct: +1 asker, wrong: +1 accused player)
9. **Repeat**: `{"type":"next_round"}` rotates asker; first to 10 points wins

## AI Service Details

- **Model**: HuggingFace SmolLM2-135M (LlamaForCausalLM, 32 layers, hidden 960, 15 heads)
- **Loading**: `AutoModelForCausalLM.from_pretrained(device_map="auto", dtype=torch.bfloat16)`
- **Generation**: 3 attempts with increasing temperature (0.7 → 0.9), `max_new_tokens=20`
- **Prompt**: System instruction + current human answers (style mimicry) + similar past Q&A (RAG) + user question
- **Fallback**: `"i dunno maybe ask something else"` if model fails
- **RAG**: ChromaDB stores `"Q: ... A: ..."` strings, retrieves top-3 similar by embedding distance
- **Vector Store**: `sentence-transformers` embeddings via ChromaDB's default all-MiniLM-L6-v2

## Game State Machine

```
LOBBY → (start_game) → ASKING → (ask_question) → ANSWERING
  ↑                                                  │ (60s timeout / all answered)
  │                                                  ▼
  │                                               VOTING
  │                                                  │ (asker votes)
  │                                                  ▼
  │                                             RESULTS ──→ FINISHED (if score ≥ 10)
  │                                                  │
  └──── (next_round) ←───────────────────────────────┘
```

## Dependencies

- **Python 3.12**: FastAPI, uvicorn, websockets, torch, transformers, accelerate, chromadb, sentence-transformers, pydantic
- **Node 22**: React 19, Vite 8, Tailwind CSS 4, oxlint
- **Infrastructure**: Docker, Docker Compose (optional — also runs natively with `uv` + `npm`)

## Ports

| Service | Port |
|---|---|
| Backend (API + WS) | 8000 |
| Frontend (Vite dev) | 5173 |
| Nginx (production) | 80 |

## Configuration

- `HUGGING_FACE_TOKEN` in `.env` — enables gated model access
- Room data persists to `room_data.json`
- Vector DB persists to `./vector_db/`
