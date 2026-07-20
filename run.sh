#!/bin/bash
echo "Starting SPY backend..."
uv run uvicorn backend.main:app --host 0.0.0.0 --port 8000 --reload &
BACKEND_PID=$!

sleep 2

echo "Starting SPY frontend..."
cd frontend && npx vite --host 0.0.0.0 &
FRONTEND_PID=$!

LAN_IP=$(ip -4 addr show | grep -oP '(?<=inet\s)\d+\.\d+\.\d+\.\d+' | grep -v '127.0.0.1' | head -1)

echo ""
echo "============================================================"
echo "  SPY — Can You Spot the AI?"
echo "  Local:    http://localhost:5173"
echo "  Network:  http://${LAN_IP}:5173"
echo "  Backend:  http://${LAN_IP}:8000"
echo "============================================================"
echo ""

trap "kill $BACKEND_PID $FRONTEND_PID 2>/dev/null; exit" INT TERM
wait
