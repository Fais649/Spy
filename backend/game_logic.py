from enum import Enum
from typing import List, Dict, Optional, Set, Any
from pydantic import BaseModel, Field
import uuid
import time
import random
import asyncio
import json
import os

PERSIST_PATH = "./room_data.json"

class GameState(str, Enum):
    LOBBY = "lobby"
    ASKING = "asking"
    ANSWERING = "answering"
    VOTING = "voting"
    RESULTS = "results"
    FINISHED = "finished"

class Room(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    password: Optional[str] = None
    is_public: bool = True
    players: Dict[str, str] = Field(default_factory=dict)
    state: GameState = GameState.LOBBY
    asker_id: Optional[str] = None
    current_question: Optional[str] = None
    answers: List[Dict[str, Any]] = Field(default_factory=list)
    ai_answer: Optional[str] = None
    turn_index: int = 0
    vote_results: Dict[str, Optional[str]] = Field(default_factory=dict)
    pending_answers: Dict[str, str] = Field(default_factory=dict)
    winner: Optional[str] = None
    player_scores: Dict[str, int] = Field(default_factory=dict)
    player_queue: List[str] = Field(default_factory=list)
    start_time: float = 0.0
    last_active: float = Field(default_factory=time.time)

class GameManager:
    def __init__(self):
        self.rooms: Dict[str, Room] = {}
        self._load()

    def _save(self):
        data = {rid: room.model_dump() for rid, room in self.rooms.items()}
        with open(PERSIST_PATH, "w") as f:
            json.dump(data, f, default=str)

    def _load(self):
        if not os.path.exists(PERSIST_PATH):
            return
        try:
            with open(PERSIST_PATH) as f:
                data = json.load(f)
            for rid, d in data.items():
                d["last_active"] = d.get("last_active", time.time())
                self.rooms[rid] = Room(**d)
        except Exception:
            pass

    def get_public_rooms(self) -> List[Room]:
        return [r for r in self.rooms.values() if r.is_public and r.state == GameState.LOBBY]

    def prune_old_rooms(self, max_age: float = 86400):
        now = time.time()
        to_delete = [rid for rid, r in self.rooms.items()
                     if now - r.last_active > max_age and r.state == GameState.LOBBY and not r.players]
        for rid in to_delete:
            del self.rooms[rid]
        if to_delete:
            self._save()

    def create_room(self, name: str, password: Optional[str] = None, is_public: bool = True) -> Room:
        room = Room(name=name, password=password, is_public=is_public)
        self.rooms[room.id] = room
        self._save()
        return room

    def get_room(self, room_id: str) -> Optional[Room]:
        room = self.rooms.get(room_id)
        if room:
            room.last_active = time.time()
        return room

    def join_room(self, room_id: str, player_name: str, password: Optional[str] = None) -> Optional[str]:
        room = self.get_room(room_id)
        if not room:
            return None
        if room.password and room.password != password:
            return None
        player_id = str(uuid.uuid4())
        room.players[player_id] = player_name
        room.player_scores[player_id] = 0
        room.player_queue.append(player_id)
        room.last_active = time.time()
        self._save()
        return player_id

    def start_game(self, room: Room):
        random.shuffle(room.player_queue)
        room.turn_index = 0
        room.state = GameState.ASKING
        self._next_turn(room)
        self._save()

    def _next_turn(self, room: Room):
        if room.turn_index >= len(room.player_queue):
            room.turn_index = 0
        room.asker_id = room.player_queue[room.turn_index]
        room.state = GameState.ASKING

    def ask_question(self, room: Room, question: str):
        room.current_question = question
        room.state = GameState.ANSWERING
        room.answers = []
        room.vote_results = {}
        room.pending_answers = {}
        room.ai_answer = None
        room.start_time = time.time()
        self._save()

    def submit_answer(self, room: Room, player_id: str, text: str):
        word_count = len(text.split())
        if word_count < 5 or word_count > 10:
            return False
        room.answers.append({"player_id": player_id, "text": text})
        self._save()
        return True

    def add_ai_answer(self, room: Room, text: str):
        already = any(a["player_id"] == "__ai__" for a in room.answers)
        if already:
            return
        room.ai_answer = text
        room.answers.append({"player_id": "__ai__", "text": text})
        random.shuffle(room.answers)
        self._save()

    def all_answered(self, room: Room) -> bool:
        human_count = len([p for p in room.players if p != room.asker_id])
        answered_players = set(a["player_id"] for a in room.answers if a["player_id"] != "__ai__")
        return len(answered_players) >= human_count

    def start_voting(self, room: Room):
        room.state = GameState.VOTING
        self._save()

    def vote(self, room: Room, voter_id: str, voted_for_id: str):
        if voter_id not in room.vote_results:
            room.vote_results[voter_id] = voted_for_id
            self._save()

    def all_voted(self, room: Room) -> bool:
        return room.asker_id in room.vote_results

    def resolve_round(self, room: Room) -> Dict:
        correct_guess = room.vote_results.get(room.asker_id) == "__ai__"
        if correct_guess:
            room.player_scores[room.asker_id] += 1
        else:
            wrong_target = room.vote_results.get(room.asker_id)
            if wrong_target and wrong_target in room.players:
                room.player_scores[wrong_target] += 1

        room.state = GameState.RESULTS

        for pid, score in room.player_scores.items():
            if score >= 10:
                room.winner = pid
                room.state = GameState.FINISHED

        self._save()

        return {
            "ai_answer": room.ai_answer,
            "answers": room.answers,
            "correct_guess": correct_guess,
            "scores": room.player_scores,
            "winner": room.winner
        }

    def next_round(self, room: Room):
        room.turn_index += 1
        self._next_turn(room)
        self._save()
