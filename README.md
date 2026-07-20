# SPY — Can You Spot the AI?

Real-time multiplayer browser game. Humans vs AI detection. Players answer questions; a local SmolLM2-135M generates a fake answer mixed in. Asker votes which answer is AI. First to 10 points wins.

## Quick Start (Docker)

```bash
git clone https://github.com/Fais649/Spy.git && cd Spy
echo "HUGGING_FACE_TOKEN=your_token" > .env
pip install huggingface-hub && huggingface-cli download HuggingFaceTB/SmolLM2-135M --local-dir models/smollm2
cd frontend && npm install && npm run build && cd ..
docker compose up -d --build
# Open http://localhost
```

## Quick Start (Dev)

```bash
# Terminal 1
uv sync && uv run uvicorn backend.main:app --host 0.0.0.0 --port 8000 --reload
# Terminal 2
cd frontend && npm install && npm run dev
# Open http://localhost:5173
```

## Game Rules
- Min 2 players to start
- Answers: 5–10 words, 60s timeout
- First to 10 points wins
- AI uses RAG + style mimicry to blend in

## Dev Workflow (for LLM agents)

### Spec-First Development

All development follows spec-first: update the SPEC file before the code. The project is designed for cheap, stable LLM-driven development.

```
Session Start
  ├── Read SOUL.md (global — ~80 lines)
  ├── Read relevant SPEC-*.md (per-module — ~100-200 lines each)
  └── Read only source files you edit

Make Change
  ├── Update SPEC-*.md FIRST
  └── Edit code to match

Verify
  ├── pytest (backend) / npx oxlint (frontend)
  └── All tests green

Commit
  └── Reference SPEC files in message, one concern per commit
```

### Token Compression

Run `scripts/compress.py` to losslessly compress all .md files by ~40-60%. Run `scripts/compress.py --decompress` to restore. This keeps LLM context costs low.

### Session Init

Run `scripts/rag-context.py --save` to generate `.rag-context.md` — a ~300-word summary of the entire codebase. An agent can read this at session start instead of grepping through files.

### Rules (encoded in `.opencode/skills/spec-driven-dev/SKILL.md`)
1. **Spec-first editing** — spec before code, always
2. **Read specs, not code** — specs are authoritative, source is implementation
3. **One concern per commit** — no mixed changes
4. **Tests must be green** — before commit, before declaring done
5. **Lint/format before commit** — ruff (py), oxlint (js)
6. **No explanatory comments** — code is self-documenting
7. **Never commit secrets** — .env in gitignore, env vars for production
8. **Never modify files outside project root**
9. **Never rewrite git history** — no rebase, amend, or force push
10. **Production-grade standards** — typed, defensive, async, consistent naming

## Tech Stack

| Layer | Stack |
|---|---|
| Backend | FastAPI, uvicorn, websockets, chromadb |
| AI | SmolLM2-135M (HuggingFace Transformers + PyTorch) |
| Frontend | React 19, Vite 8, Tailwind CSS 4 |
| Infra | Docker Compose, Nginx |
