
# SOUL — SPY: Can You Spot the AI?

## Identity

Real-time multiplayer browser game. Humans against AI detection. players answer questions; a local SmolLM2-135M model generates a fake answer mixed in. Asker votes which answer is AI. First to 10 points wins.

## File Map

| Path | Role |
|---|---|
| `SPEC-backend.md` | API contracts, WebSocket messages, game lifecycle |
| `SPEC-frontend.md` | component tree, state, WebSocket message handling |
| `SPEC-ai.md` | Model loading, prompt building, generate parameters, RAG |
| `SPEC-docker.md` | Build, deploy, environment variables, volumes |
| `backend/main.py` | FastAPI application — REST + WebSocket endpoint |
| `backend/game_logic.py` | `GameState` enum, `Room` model, `GameManager` (state machine + JSON persistence) |
| `backend/ai_service.py` | `AIService` — loads SmolLM2, generates answers |
| `backend/vector_store.py` | `VectorStore` — ChromaDB for Q&A RAG retrieval |
| `backend/questions.py` | `QuestionGenerator` — 10 hardcoded trivia fallbacks |
| `frontend/src/App.jsx` | Root component — lobby/game view routing |
| `frontend/src/Lobby.jsx` | Room browser — list, create, join |
| `frontend/src/GameRoom.jsx` | game UI — WebSocket lifecycle, all phases |

## game State Machine

```
LOBBY → start_game → ASKING → ask_question → ANSWERING
  ↑                                               │ (all answered / 60s timeout)
  │                                               ▼
  │                                            VOTING
  │                                               │ (asker votes)
  │                                               ▼
  │                                          RESULTS → FINISHED (score ≥ 10)
  └──────────── next_round ←──────────────────────┘
```

## Scoring

- **Correct guess** (asker picks AI): +1 asker
- **Wrong guess** (asker picks human): +1 accused human
- **Win condition**: first to 10 points

## Data Flow Per Round

1. **Asker** sends `ask_question` via WS → server sets state ANSWERING
2. Server calls AI service (RAG query + style mimicry + generation)
3. **Non-askers** send `submit_answer` (must be 5–10 words)
4. **60s timeout** force-submits stragglers (`pending_answers` or "i dunno")
5. AI answer shuffled into pool, state → VOTING
6. **Asker** sends `vote` with answer index
7. Server resolves round, stores Q&A in ChromaDB, broadcasts results
8. Players click `next_round` to cycle asker

## Rules

- Min 2 players to start a game
- Answers must be 5–10 words (server-enforced)
- Questions must be ≥2 words
- 60s answer timeout per round
- AI answer is always `__ai__` player_id, shuffled into random position
- Room data persists to `./room_data.json` (auto-save on every mutation)
- Rooms with no players idle >24h get pruned on startup loop
- WebSocket auto-reconnect on frontend side (2s delay)

## Tech Stack

- **Python 3.12**: FastAPI, uvicorn, websockets, torch, transformers, chromadb, sentence-transformers
- **Node 22**: React 19, Vite 8, Tailwind CSS 4
- **Infra**: Docker Compose (backend + nginx for static serving)

## Ports

| Service | Port | Protocol |
|---|---|---|
| Backend | 8000 | HTTP + WS |
| Frontend (dev) | 5173 | HTTP |
| Frontend (prod) | 80 | HTTP |

## RAG: AI Style Mimicry

- ChromaDB stores `"Q: <question> A: <answer>"` per human answer per round
- On each question, retrieves top-3 similar past entries
- Injects them + current human answers into system prompt
- Model generates conditioned response mimicking human style
