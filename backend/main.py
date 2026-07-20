from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException, Query
from typing import Dict, List, Optional
import json
import asyncio
import time
import random
from backend.game_logic import GameManager, GameState, Room
from backend.ai_service import AIService
from backend.vector_store import VectorStore
from backend.questions import QuestionGenerator

app = FastAPI(title="SPY - Can You Spot the AI?")
game_manager = GameManager()
question_gen = QuestionGenerator()
ai_service: Optional[AIService] = None
vector_store = VectorStore()

class WebSocketManager:
    def __init__(self):
        self.connections: Dict[str, Dict[str, WebSocket]] = {}

    async def connect(self, room_id: str, player_id: str, ws: WebSocket):
        await ws.accept()
        if room_id not in self.connections:
            self.connections[room_id] = {}
        self.connections[room_id][player_id] = ws

    def disconnect(self, room_id: str, player_id: str):
        if room_id in self.connections and player_id in self.connections[room_id]:
            del self.connections[room_id][player_id]

    async def broadcast(self, room_id: str, message: dict):
        if room_id in self.connections:
            for ws in self.connections[room_id].values():
                try:
                    await ws.send_json(message)
                except Exception:
                    pass

    async def send_to(self, room_id: str, player_id: str, message: dict):
        if room_id in self.connections and player_id in self.connections[room_id]:
            try:
                await self.connections[room_id][player_id].send_json(message)
            except Exception:
                pass

    def get_players(self, room_id: str) -> List[str]:
        return list(self.connections.get(room_id, {}).keys())

ws_manager = WebSocketManager()

@app.on_event("startup")
async def startup():
    global ai_service
    try:
        ai_service = AIService()
    except Exception as e:
        print(f"Warning: AI service failed to initialize: {e}")

    async def prune_loop():
        while True:
            await asyncio.sleep(86400)
            game_manager.prune_old_rooms()
    asyncio.create_task(prune_loop())

# REST Endpoints

@app.post("/api/rooms")
async def create_room(name: str, password: Optional[str] = None, is_public: bool = True):
    room = game_manager.create_room(name, password, is_public)
    return {"room_id": room.id, "name": room.name, "is_public": room.is_public}

@app.get("/api/rooms")
async def list_rooms():
    rooms = game_manager.get_public_rooms()
    return [
        {
            "id": r.id,
            "name": r.name,
            "player_count": len(r.players),
            "has_password": r.password is not None
        }
        for r in rooms
    ]

@app.post("/api/rooms/{room_id}/join")
async def join_room(room_id: str, player_name: str = Query(...), password: Optional[str] = Query(None)):
    player_id = game_manager.join_room(room_id, player_name, password)
    if not player_id:
        raise HTTPException(400, "Could not join room — invalid ID, wrong password, or game in progress")
    return {"player_id": player_id, "room_id": room_id}

@app.get("/api/rooms/{room_id}")
async def get_room_details(room_id: str):
    room = game_manager.get_room(room_id)
    if not room:
        raise HTTPException(404, "Room not found")
    return {
        "id": room.id,
        "name": room.name,
        "state": room.state.value,
        "players": room.players,
        "scores": room.player_scores,
        "asker_id": room.asker_id,
        "current_question": room.current_question,
        "winner": room.winner
    }

# WebSocket Endpoint

@app.websocket("/ws/{room_id}/{player_id}")
async def websocket_endpoint(ws: WebSocket, room_id: str, player_id: str):
    room = game_manager.get_room(room_id)
    if not room or player_id not in room.players:
        await ws.close(code=4004)
        return

    await ws_manager.connect(room_id, player_id, ws)

    await ws_manager.send_to(room_id, player_id, {
        "type": "full_state",
        "players": {pid: name for pid, name in room.players.items()},
        "scores": room.player_scores,
        "state": room.state.value,
        "asker_id": room.asker_id,
        "question": room.current_question,
        "winner": room.winner,
        "current_answers": [a["text"] for a in room.answers] if room.state in (GameState.VOTING, GameState.RESULTS) else None
    })

    await ws_manager.broadcast(room_id, {
        "type": "player_joined",
        "players": {pid: name for pid, name in room.players.items()},
        "scores": room.player_scores
    })

    try:
        while True:
            data = await ws.receive_json()
            action = data.get("type")

            if action == "start_game":
                if len(room.players) < 2:
                    await ws_manager.send_to(room_id, player_id, {"type": "error", "message": "Need at least 2 players"})
                    continue
                game_manager.start_game(room)
                await ws_manager.broadcast(room_id, {
                    "type": "game_started",
                    "asker_id": room.asker_id,
                    "asker_name": room.players.get(room.asker_id),
                    "player_queue": room.player_queue
                })

            elif action == "ask_question":
                if player_id != room.asker_id:
                    continue
                question = data.get("question", "")
                if len(question.split()) < 2:
                    await ws_manager.send_to(room_id, player_id, {"type": "error", "message": "Question too short"})
                    continue
                game_manager.ask_question(room, question)

                if ai_service:
                    try:
                        # RAG: query similar past Q&A
                        similar = vector_store.query_similar(question, n=3)
                        # Get current human answers for style mimicry
                        current_human_answers = [
                            a["text"] for a in room.answers
                            if a["player_id"] != "__ai__"
                        ]
                        room.ai_answer = ai_service.generate_answer(
                            question,
                            current_answers=current_human_answers,
                            similar_examples=similar
                        )
                    except Exception as e:
                        print(f"AI generation error: {e}")
                        room.ai_answer = "i dunno maybe ask something else"
                else:
                    room.ai_answer = "nothanks"

                await ws_manager.broadcast(room_id, {
                    "type": "answering_phase",
                    "question": question,
                    "asker_id": room.asker_id
                })
                asyncio.create_task(answer_timer(room_id, room, question))

            elif action == "submit_answer":
                text = data.get("answer", "").strip()
                if not game_manager.submit_answer(room, player_id, text):
                    await ws_manager.send_to(room_id, player_id, {"type": "error", "message": "Answer must be 5-10 words"})
                    continue
                room.pending_answers[player_id] = text
                await ws_manager.send_to(room_id, player_id, {"type": "answer_received"})

                if game_manager.all_answered(room):
                    await transition_to_voting(room_id, room)

            elif action == "vote":
                if player_id == room.asker_id:
                    idx = data.get("target")
                    if idx is not None:
                        idx = int(idx)
                        if 0 <= idx < len(room.answers):
                            target_id = room.answers[idx]["player_id"]
                            game_manager.vote(room, player_id, target_id)
                            await ws_manager.send_to(room_id, player_id, {"type": "vote_received"})

                            if game_manager.all_voted(room):
                                results = game_manager.resolve_round(room)
                                # Store the round's Q&A in the vector DB for future RAG
                                if room.current_question and room.answers:
                                    vector_store.store_answers(room.current_question, room.answers)
                                await ws_manager.broadcast(room_id, {
                                    "type": "round_results",
                                    **results
                                })

            elif action == "next_round":
                if room.state == GameState.FINISHED:
                    continue
                game_manager.next_round(room)
                await ws_manager.broadcast(room_id, {
                    "type": "new_round",
                    "asker_id": room.asker_id,
                    "asker_name": room.players.get(room.asker_id)
                })

    except WebSocketDisconnect:
        ws_manager.disconnect(room_id, player_id)
        await ws_manager.broadcast(room_id, {
            "type": "player_left",
            "players": {pid: name for pid, name in room.players.items()}
        })

async def answer_timer(room_id: str, room: Room, question: str = ""):
    await asyncio.sleep(60)
    if room.state != GameState.ANSWERING:
        return
    # Force-submit anyone who hasn't answered yet
    for pid in room.players:
        if pid == room.asker_id:
            continue
        already = any(a["player_id"] == pid for a in room.answers)
        if already:
            continue
        # Use their last typed text, or a fallback
        fallback = room.pending_answers.get(pid, "i dunno maybe ask something else")
        room.answers.append({"player_id": pid, "text": fallback})
    game_manager.add_ai_answer(room, room.ai_answer)
    game_manager.start_voting(room)
    anonymous_answers = [a["text"] for a in room.answers]
    await ws_manager.broadcast(room_id, {
        "type": "voting_phase",
        "answers": anonymous_answers,
        "asker_id": room.asker_id
    })

async def transition_to_voting(room_id: str, room: Room):
    game_manager.add_ai_answer(room, room.ai_answer)
    game_manager.start_voting(room)
    anonymous_answers = [a["text"] for a in room.answers]
    await ws_manager.broadcast(room_id, {
        "type": "voting_phase",
        "answers": anonymous_answers,
        "asker_id": room.asker_id
    })
