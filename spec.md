# Spy — Game Specification

## Overview

Spy is a real-time multiplayer party game. Each round, one player writes a question, all other players and a local AI (SmolLM2 135M running in-browser via WebGPU) answer. The asker guesses which answer was written by the AI. Correct → asker gets 1 pt; Wrong → the person whose answer was picked gets 1 pt. First to 5 points wins.

## Game Flow

### Phase: LOBBY
- Players join via a presence channel on the room.
- The first member in the presence channel is the host (marked on `here` callback — see `WebRTCService.ts`).
- Host sees a "Start Game" button; others see "Waiting for host…".
- P2P WebRTC data channels are established between all peers.

### Phase: QUESTION
- Host's "Start Game" broadcasts `'START_GAME'` via WebRTC.
- Asker is auto-selected: the player with the lowest `score` (ties → lowest `id` lexicographically).
- Asker sees a text input (5–10 word limit enforced).
- Others see "Waiting for asker to write a question…".
- Asker submits → broadcasts `'SUBMIT_QUESTION'` with `{ question }`.

### Phase: ANSWERING
- 60-second timer starts (countdown tracked in `GameStore.roundTimer` via a `setInterval`).
- The local AI (`AiEngine.ts`) generates an answer asynchronously on every non-asker client.
- Non-asker players type an answer (5–10 words) and submit.
- Submitting broadcasts `'SUBMIT_ANSWER'` with `{ text }`.
- The asker sees "Players and AI are writing answers…".
- Phase ends when **either**:
  - `roundTimer` reaches 0, **or**
  - `answers.length === players.length - 1` (all non-askers + AI have answered).

### Phase: REVEAL
- Answers are shuffled and displayed **anonymously** — no author labels.
- The AI answer is included in the list; no client knows which one it is (the AI answer is added to the local `answers` array with `authorId = 'AI'` but this is stripped before display).
- A countdown or "Tap to continue" advances to the guessing phase after a few seconds.

### Phase: GUESSING
- Only the asker sees selectable answer buttons.
- Other players see "Waiting for asker to guess…" and a timer.
- Asker taps an answer → broadcasts `'GUESS'` with `{ chosenAnswerId }`.

### Phase: ROUND_RESULT
- Reveal which answer was AI-authored.
- Scoring:
  - If asker chose the AI answer → asker gets 1 point.
  - If asker chose a player's answer → that player gets 1 point.
- Show a "Next Round" button (host only) or auto-advance after 5 seconds.

### Phase: GAME_OVER
- Any player reaching 5 points triggers this.
- Final leaderboard is shown.
- Host can start a new game (reset scores, back to LOBBY).

## Scoring Rules

| Condition | Points awarded |
|---|---|
| Asker guesses AI answer correctly | +1 to asker |
| Asker picks a player's answer | +1 to that player |
| Asker picks their own answer (shouldn't happen since asker doesn't answer) | N/A — asker doesn't submit an answer |

## Technical Architecture

### Frontend (Svelte 5 + TypeScript)

| File | Role |
|---|---|
| `resources/js/stores/GameStore.svelte.ts` | Reactive game state engine ($state runes), peer message routing (`handlePeerMessage`) |
| `resources/js/services/WebRTCService.ts` | P2P WebRTC data channels over Reverb signaling |
| `resources/js/services/AiEngine.ts` | SmolLM2 135M via `@huggingface/transformers` pipeline (WebGPU, q4) |
| `resources/js/echo.js` | Laravel Echo instance with guest auth headers |
| `resources/js/pages/rooms/Show.svelte` | Main game UI — all phase rendering |
| `resources/js/pages/Welcome.svelte` | Room list + create room form |

### Backend (Laravel 13)

| File | Role |
|---|---|
| `app/Http/Controllers/RoomController.php` | Index, create, show room |
| `app/Models/Room.php` | Room model (name, slug) |
| `routes/web.php` | Three routes: `/`, `/rooms` POST, `/rooms/{slug}` |
| `routes/channels.php` | Presence channel `room.{id}` with guest guard |
| `app/Providers/AppServiceProvider.php` | Guest guard (`X-Guest-ID` header, `displayName` cookie) |
| `config/auth.php` | `guest` guard definition |

### Multiplayer Model
- **No database game state.** Everything is in-memory, synced via WebRTC data channels.
- **Reverb (WebSocket)** is used only for signaling (ICE candidate exchange). Each client connects via `Echo.join()` on the presence channel.
- **WebRTC data channels** carry all game messages (question, answers, guesses, state sync).
- The presence channel provides `here`/`joining`/`leaving` for player roster management.

### Message Types (WebRTC Data Channel)

| Type | Payload | Direction |
|---|---|---|
| `SYNC_PLAYER` | `Player` | initiator → new peer on dc.open |
| ``SYNC_STATE` | full `GameSnapshot` | host → late-joiners (not yet implemented) |
| `START_GAME` | `{}` | host → all |
| `SUBMIT_QUESTION` | `{ question }` | asker → all |
| `SUBMIT_ANSWER` | `{ text }` | non-asker → all |
| `GUESS` | `{ chosenAnswerId }` | asker → all |
| `NEXT_ROUND` | `{}` | host → all |
| `NEW_GAME` | `{}` | host → all (resets scores) |

### Player Identity
- Guest ID generated per browser tab: `usr_` + random base-36 + timestamp.
- Stored on `window.__GUEST_ID__` and sent as `X-Guest-ID` header.
- Display name stored in `localStorage` (`displayName`) and synced to `displayName` cookie.
- Backend guest guard reads these to return a `GenericUser` for presence channel auth.

## State Machine (GameStore.phase)

```
LOBBY → QUESTION → ANSWERING → REVEAL → GUESSING → ROUND_RESULT → QUESTION (loop)
                                                              ↓
                                                         GAME_OVER
```

- After `ROUND_RESULT`, if any player has `score >= 5`, transition to `GAME_OVER`.
- After `GAME_OVER` → host clicks "Play Again" → `LOBBY` (scores cleared).
