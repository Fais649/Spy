
# SPEC — frontend

## Files

| File | Lines | Purpose |
|---|---|---|
| `frontend/src/App.jsx` | 36 | Root router: lobby against game view, localStorage session |
| `frontend/src/Lobby.jsx` | 127 | Room browser: list/create/join, name input, dark theme |
| `frontend/src/GameRoom.jsx` | 314 | Full game UI: WebSocket connection, all phases, scoreboard |
| `frontend/vite.config.js` | 14 | Dev proxy: `/api` → localhost:8000, `/ws` → ws://localhost:8000 |
| `frontend/index.html` | 12 | Entry HTML |
| `frontend/package.json` | 25 | React 19, Vite 8, Tailwind CSS 4 |

## component: App (`App.jsx`)

- State: `view` ('lobby' | 'game'), `playerId`, `roomId`, `playerName`
- Session: all 4 values persisted to `localStorage` under `spy_*` keys
- `handleJoinRoom(rid, pid)`: saves to localStorage, switches to game view
- `handleLeave()`: clears localStorage, returns to lobby
- Conditional render: game view if both roomId and playerId exist, else lobby

## component: Lobby (`Lobby.jsx`)

### Props
`onJoinRoom`, `playerName`, `setPlayerName`

### State
- `rooms` — fetched from `GET /api/rooms`
- `createName`, `createPassword` — create form
- `joinPassword` — per-room password input mapping
- `error` — display string
- `tab` — 'join' | 'create'

### Behavior
- Fetch rooms on mount
- **Create**: `POST /api/rooms?name=...` → immediately joins the created room
- **Join**: `POST /api/rooms/{id}/join?player_name=...&password=...` → calls onJoinRoom
- No room polling — manual "Refresh" button

### Theme
- Dark cyberpunk: bg `#0a0a0f`, accent `#00ff88`, text `#c0c0d0`
- Glitch text animation on the "SPY" title (CSS keyframes)

## component: GameRoom (`GameRoom.jsx`)

### Props
`roomId`, `playerId`, `playerName`, `onLeave`

### WebSocket connection
```
ws://{host}/ws/{roomId}/{playerId}
```
- Auto-reconnect on close with 2s delay
- Protocol detection (ws/wss based on page protocol)

### State Buckets
| State | Description |
|---|---|
| `players` | Dict player_id → display_name |
| `scores` | Dict player_id → score |
| `state` | Current game phase string |
| `askerId` | Current question-asker |
| `question` | Current question text |
| `myAnswer` | Input buffer for answer |
| `answers` | Anonymized answer text array (voting phase) |
| `timer` | Countdown seconds |
| `votedFor` | Index of answer voted for |
| `roundResult` | Full round_results message |
| `winner` | Winning player_id (null if game ongoing) |
| `submitted` | Whether user has submitted answer |

### Message Handler (`handleMessage`)
Dispatches on `message.type`:
- `full_state` / `player_joined` / `player_left` → update players, scores, state
- `game_started` → ASKING state, set asker
- `answering_phase` → ANSWERING state, start 60s timer
- `answer_received` → set submitted=true (disable input)
- `voting_phase` → VOTING state, set answers array, clear timer
- `round_results` → RESULTS state, set scores + winner
- `new_round` → reset all round state, ASKING phase
- `error` → alert()

### WS Send Actions
| Function | Message |
|---|---|
| `startGame` | `{"type": "start_game"}` |
| `askQuestion` | `{"type": "ask_question", "question"}` |
| `submitAnswer` | `{"type": "submit_answer", "answer"}` |
| `vote` | `{"type": "vote", "target": index}` |
| `nextRound` | `{"type": "next_round"}` |

### Countdown Timer
- Triggered when timer > 0
- 1s interval decrement
- Clears when timer reaches 0

### UI Phases
1. **Lobby**: Player list, "START GAME" button (only if ≥2 players)
2. **Asking**: Question input (if asker), waiting message (if not)
3. **Answering**: Shows question, 60s countdown, answer input + SEND button (disabled if submitted)
4. **Voting**: Shows question, anonymized answer buttons (clickable only by asker)
5. **Results**: Shows question, answers with player attribution (AI labeled), correct/wrong banner, score update, "NEXT ROUND" or winner screen
6. **Finished**: Winner announcement with crown, "BACK TO LOBBY" button

### Theme
Same dark cyberpunk as Lobby + glitch CSS keyframes for SPY header.

## Dev Proxy (`vite.config.js`)
```
/api → http://localhost:8000
/ws  → ws://localhost:8000
```
Only active in Vite dev server. Production uses Nginx reverse proxy.
