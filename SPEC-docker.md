
# SPEC — Docker & Deployment

## Files

| File | Purpose |
|---|---|
| `docker-compose.yaml` | Orchestrates 2 services: backend + nginx frontend |
| `Dockerfile.backend` | Python 3.12-slim image with uv |
| `nginx.conf` | Reverse proxy configuration for production serving |

## Docker Compose Services

### backend (`docker-compose.yaml:2-16`)

| Key | Value |
|---|---|
| Build | `.` with `Dockerfile.backend` |
| Port | `8000:8000` |
| Volumes | `./models/smollm2:/app/models/smollm2:ro` (model weights), `./vector_db:/app/vector_db` (RAG data), `./room_data.json:/app/room_data.json` (game state) |
| Env | `HUGGING_FACE_TOKEN`, `TORCH_DEVICE=cpu`, `OMP_NUM_THREADS=4` |
| Restart | unless-stopped |

### frontend (`docker-compose.yaml:18-27`)

| Key | Value |
|---|---|
| Image | `nginx:alpine` |
| Port | `80:80` |
| Volumes | `./frontend/dist:/usr/share/nginx/html:ro` (built SPA), `./nginx.conf:/etc/nginx/conf.d/default.conf:ro` |
| Depends | backend |

## Dockerfile.backend

- Base: `python:3.12-slim`
- Installs `uv` via pip
- `uv sync --no-dev --no-cache` installs production Python deps
- Copies `backend/` source
- CMD: `uv run uvicorn backend.main:app --host 0.0.0.0 --port 8000`
- **Model weights NOT baked in** — mounted as volume (691MB safetensors)

## Nginx configuration (`nginx.conf`)

### Routes

| Path | Target | Notes |
|---|---|---|
| `/api/` | `http://backend:8000` | REST API proxy |
| `/ws` | `http://backend:8000` | WebSocket proxy (Upgrade + connection headers) |
| `/` | Static files from `/usr/share/nginx/html` | SPA fallback to `index.html` |

## Production Build Steps

```bash
# 1. Set HuggingFace token
echo "HUGGING_FACE_TOKEN=your_token" > .env

# 2. Download model weights
pip install huggingface-hub
huggingface-cli download HuggingFaceTB/SmolLM2-135M --local-dir models/smollm2

# 3. Build frontend
cd frontend && npm install && npm run build && cd ..

# 4. Build and run
docker compose up -d --build
```

## Dev Setup

```bash
# Terminal 1 — Backend
uv sync
uv run uvicorn backend.main:app --host 0.0.0.0 --port 8000 --reload

# Terminal 2 — Frontend
cd frontend
npm install
npm run dev
# Opens at http://localhost:5173 (proxies /api and /ws to :8000)
```

## Environment Variables

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `HUGGING_FACE_TOKEN` | Yes | — | Auth for gated HuggingFace models |
| `TORCH_DEVICE` | No | `cpu` | PyTorch device (set in docker-compose) |
| `OMP_NUM_THREADS` | No | `4` | OpenMP thread count for Torch CPU |

## Ports

| Service | Dev | Docker |
|---|---|---|
| Backend | 8000 | 8000 |
| Frontend | 5173 | 80 |

## Docker Build Notes

- Model weights directory (`models/smollm2/`) is large (~700MB) — **do not copy into image**, mount as volume
- Vector DB (`vector_db/`) is writeable — persist as volume
- `room_data.json` is writeable — persist as volume
- Frontend dist must be built before `docker compose up`
- Image tag is implicitly `spy-backend:latest` (no explicit tag set)
