
# SPEC — backend

## Files

| File | Lines | Purpose |
|---|---|---|
| `backend/main.py` | 269 | FastAPI application, REST endpoints, WebSocket handler, timer logic |
| `backend/game_logic.py` | 187 | GameState enum, Room model, GameManager (state machine + persistence) |
| `backend/vector_store.py` | 73 | ChromaDB wrapper for RAG storage/retrieval |
| `backend/questions.py` | 19 | Fallback question bank |

## REST Endpoints

### `POST /api/rooms`
Create a room.
**Params**: `name` (str), `password` (str, optional), `is_public` (bool, default true)
**Returns**: `{"room_id", "name", "is_public"}`

### `GET /api/rooms`
List public rooms in LOBBY state.
**Returns**: `[{"id", "name", "player_count", "has_password"}]`

### `POST /api/rooms/{room_id}/join`
Join a room. Assigns a UUID player_id.
**Params**: `player_name` (query), `password` (query, optional)
**Returns**: `{"player_id", "room_id"}`
**Errors**: 400 if room full, wrong password, or game in progress

### `GET /api/rooms/{room_id}`
Get room details including state, players, scores, asker, question, winner.

## WebSocket: `/ws/{room_id}/{player_id}`

### connection
On open, sends `full_state` (players, scores, state, asker_id, question, winner, current_answers if voting/results). Broadcasts `player_joined` to room.

On disconnect, removes player, broadcasts `player_left`.

### Client→Server messages

| Type | Fields | When | Effect |
|---|---|---|---|
| `start_game` | — | LOBBY | Shuffles queue, sets asker, state→ASKING. Broadcasts `game_started` |
| `ask_question` | `question` | ASKING | Only from asker. ≥2 words. Triggers AI generate in background. Broadcasts `answering_phase` |
| `submit_answer` | `answer` | ANSWERING | Non-askers only. 5–10 words. On all answered, auto-transitions to VOTING |
| `vote` | `target` (int) | VOTING | Asker only. Maps index→player_id. On voted, resolves round, broadcasts `round_results` |
| `next_round` | — | RESULTS | Rotates asker. Broadcasts `new_round` |

### Server→Client messages

| Type | Fields | Purpose |
|---|---|---|
| `full_state` | players, scores, state, asker_id, question, winner, current_answers | Initial state on WebSocket connect |
| `player_joined` | players, scores | broadcast on new connection |
| `player_left` | players | broadcast on disconnect |
| `game_started` | asker_id, asker_name, player_queue | after start_game |
| `answering_phase` | question, asker_id | after ask_question |
| `answer_received` | — | Sent to submitter on valid answer |
| `voting_phase` | answers (text array), asker_id | When all answered or timeout |
| `vote_received` | — | Sent to asker on valid vote |
| `round_results` | ai_answer, answers (full), correct_guess, scores, winner | after vote resolved |
| `new_round` | asker_id, asker_name | after next_round |
| `error` | message | validation failures |

### Timeout Logic
File: `backend/main.py:238` — `answer_timer()`
- 60s sleep after `ask_question`
- If still ANSWERING, force-submits each missing player using `pending_answers` or "i dunno maybe ask something else"
- Then transitions to VOTING (adds AI answer, shuffles, broadcasts)
- No timer for voting phase

### Auto-Pruning
- `backend/main.py:60` — daily prune loop
- Removes rooms idle >86400s in LOBBY state with no players

## game State Machine

`backend/game_logic.py:13` — `GameState` enum

```
LOBBY → ASKING → ANSWERING → VOTING → RESULTS → FINISHED
                          ↑          │
                   60s timeout ───────┘
```

### Room Model (`game_logic.py:21`)

Key fields:
- `players`: `Dict[player_id, display_name]`
- `state`: GameState
- `asker_id`: current asker
- `answers`: `List[{"player_id", "text"}]` — accumulated answers
- `ai_answer`: generated AI text
- `vote_results`: `Dict[voter_id, voted_for_player_id]`
- `player_scores`, `player_queue`
- `pending_answers`: `Dict[player_id, last_typed_text]` — used on timeout

### GameManager Methods

| Method | Lines | What it does |
|---|---|---|
| `create_room` | 75 | New Room, add to dict, save |
| `join_room` | 87 | UUID player_id, default score 0, queue |
| `start_game` | 101 | Shuffle queue, ASKING state |
| `ask_question` | 114 | Set question, ANSWERING, reset accumulators |
| `submit_answer` | 124 | Validate 5–10 words, append to answers |
| `add_ai_answer` | 132 | Append `{"player_id": "__ai__"}`, shuffle all |
| `all_answered` | 141 | Check all non-asker humans submitted |
| `start_voting` | 146 | Set VOTING state |
| `vote` | 150 | Record vote (one per voter) |
| `all_voted` | 155 | Check asker has voted |
| `resolve_round` | 158 | Score, RESULTS state, check win (score ≥ 10 → FINISHED) |
| `next_round` | 184 | Increment turn_index, wrap around, back to ASKING |
| `prune_old_rooms` | 66 | Remove empty LOBBY rooms older than max_age |
| `_save` / `_load` | 46–61 | JSON persistence to `room_data.json` |

### Persistence
- `PERSIST_PATH = "./room_data.json"`
- Saved on every state-changing operation (create, join, submit, vote, etc.)
- Loaded on `GameManager.__init__`
- Graceful if file missing or corrupted (silent empty load)
