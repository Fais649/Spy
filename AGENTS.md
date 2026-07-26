<laravel-boost-guidelines>
=== foundation rules ===

# Laravel Boost Guidelines

The Laravel Boost guidelines are specifically curated by Laravel maintainers for this application. These guidelines should be followed closely to ensure the best experience when building Laravel applications.

## Foundational Context

This application is a Laravel application and its main Laravel ecosystems package & versions are below. You are an expert with them all. Ensure you abide by these specific packages & versions.

- php - 8.5
- inertiajs/inertia-laravel (INERTIA_LARAVEL) - v3
- laravel/fortify (FORTIFY) - v1
- laravel/framework (LARAVEL) - v13
- laravel/prompts (PROMPTS) - v0
- laravel/reverb (REVERB) - v1
- laravel/wayfinder (WAYFINDER) - v0
- larastan/larastan (LARASTAN) - v3
- laravel/boost (BOOST) - v2
- laravel/mcp (MCP) - v0
- laravel/pail (PAIL) - v1
- laravel/pint (PINT) - v1
- laravel/sail (SAIL) - v1
- pestphp/pest (PEST) - v4
- phpunit/phpunit (PHPUNIT) - v12
- @inertiajs/svelte (INERTIA_SVELTE) - v3
- tailwindcss (TAILWINDCSS) - v4
- @laravel/vite-plugin-wayfinder (WAYFINDER_VITE) - v0
- eslint (ESLINT) - v9
- prettier (PRETTIER) - v3

## Skills Activation

This project has domain-specific skills available in `**/skills/**`. You MUST activate the relevant skill whenever you work in that domain—don't wait until you're stuck.

## Conventions

- You must follow all existing code conventions used in this application. When creating or editing a file, check sibling files for the correct structure, approach, and naming.
- Use descriptive names for variables and methods. For example, `isRegisteredForDiscounts`, not `discount()`.
- Check for existing components to reuse before writing a new one.

## Verification Scripts

- Do not create verification scripts or tinker when tests cover that functionality and prove they work. Unit and feature tests are more important.

## Application Structure & Architecture

- Stick to existing directory structure; don't create new base folders without approval.
- Do not change the application's dependencies without approval.

## Frontend Bundling

- If the user doesn't see a frontend change reflected in the UI, it could mean they need to run `bun run build`, `bun run dev`, or `composer run dev`. Ask them.

## Documentation Files

- You must only create documentation files if explicitly requested by the user.

## Replies

- Be concise in your explanations - focus on what's important rather than explaining obvious details.

=== boost rules ===

# Laravel Boost

## Tools

- Laravel Boost is an MCP server with tools designed specifically for this application. Prefer Boost tools over manual alternatives like shell commands or file reads.
- Use `database-query` to run read-only queries against the database instead of writing raw SQL in tinker.
- Use `database-schema` to inspect table structure before writing migrations or models.
- Use `get-absolute-url` to resolve the correct scheme, domain, and port for project URLs. Always use this before sharing a URL with the user.
- Use `browser-logs` to read browser logs, errors, and exceptions. Only recent logs are useful, ignore old entries.

## Searching Documentation (IMPORTANT)

- Always use `search-docs` before making code changes. Do not skip this step. It returns version-specific docs based on installed packages automatically.
- Pass a `packages` array to scope results when you know which packages are relevant.
- Use multiple broad, topic-based queries.
- Do not add package names to queries because package info is already shared.

## Artisan

- Run Artisan commands directly via the command line. Use `php artisan list` to discover available commands.
- Inspect routes with `php artisan route:list`.

## Tinker

- Execute PHP in app context for debugging. Always use single quotes: `php artisan tinker --execute 'Your::code();'`

=== php rules ===

# PHP

- Always use curly braces for control structures, even for single-line bodies.
- Use PHP 8 constructor property promotion.
- Use explicit return type declarations and type hints.
- Use TitleCase for Enum keys.
- Prefer PHPDoc blocks over inline comments.

=== deployments rules ===

# Deployment

- Laravel can be deployed using Laravel Cloud.

=== tests rules ===

# Test Enforcement

- Every change must be programmatically tested. Write a new test or update an existing test, then run the affected tests to make sure they pass.
- Run the minimum number of tests needed. Use `php artisan test --compact` with a specific filename or filter.

=== inertia-laravel/core rules ===

# Inertia

- Components live in `resources/js/pages`. Use `Inertia::render()` for server-side routing.
- ALWAYS use `search-docs` tool for version-specific Inertia documentation.

# Inertia v3

- New v3 features: standalone HTTP requests, optimistic updates, layout props, instant visits, simplified SSR.
- `Inertia::lazy()` removed — use `Inertia::optional()`.
- Axios removed — use built-in XHR or install separately.
- `router.cancel()` replaced by `router.cancelAll()`.
- Event renames: `invalid` → `httpException`, `exception` → `networkError`.

=== laravel/core rules ===

# Do Things the Laravel Way

- Use `php artisan make:` commands. Pass `--no-interaction`.
- When creating models, create useful factories and seeders too.

## APIs & Eloquent Resources

- Default to Eloquent API Resources with API versioning unless existing pattern differs.

## URL Generation

- Prefer named routes and `route()`.

## Testing

- Use factories for test models. Use `php artisan make:test --pest {name}`.

===
</laravel-boost-guidelines>

# Spy — Project Context for AI Agents

## What Is This?

A real-time multiplayer party game (Laravel 13 + Inertia v3 + Svelte 5). No user accounts — guests join rooms via WebSockets/Presence Channels. Game state lives entirely in-memory, synced over WebRTC data channels. An in-browser LLM (SmolLM2 135M via WebGPU) acts as an AI player.

## Key Architecture Decisions

1. **No database game state.** All game logic runs client-side. The database only stores rooms.
2. **Auth is guest-based.** `X-Guest-ID` header + `displayName` cookie → `GenericUser` for presence channel auth.
3. **Reverb = signaling only.** WebRTC data channels carry all game messages.
4. **Host = first presence member.** Determined by `here` callback index, not stored in DB.
5. **Svelte 5 runes (`$state`, `$derived`).** Game engine is a class using `$state`.
6. **AI runs in-browser.** `AiEngine.ts` uses `@huggingface/transformers` with WebGPU + q4 quantization. Model loaded from `/models/` (local) or downloaded from Hugging Face Hub on first visit. Once cached in IndexedDB, subsequent loads are instant.
7. **Model gating:** The game blocks in LOBBY until all players have loaded the AI model (`game.allPlayersReady`). Each player sees a full-screen progress bar while loading. The "Start Game" button is disabled until `modelReady` is true for all players. Host re-election prefers players with `modelReady: true`.

## File Map (Frontend — `resources/js/`)

```
stores/GameStore.svelte.ts   — GameEngine class: players, phase, timer, answers, handlePeerMessage
services/WebRTCService.ts    — P2P WebRTC over Reverb signaling (createPeerConnection, broadcast, sendToPeer)
services/AiEngine.ts         — SmolLM2 135M: initModel(), generateAnswer(question)
echo.js                      — Echo instance with guest auth, displayName cookie sync
pages/rooms/Show.svelte      — Main game UI (the only page that matters for game logic)
pages/Welcome.svelte         — Home page: room list + create room form
components/RoomsTable.svelte — Table of rooms on the Welcome page
types/models.ts              — Room interface
types/global.d.ts            — Window globals (Echo, Pusher, __GUEST_ID__)
stores/                      — Only GameStore.svelte.ts
services/                    — WebRTCService.ts, AiEngine.ts
lib/                         — Theme, utils, flash-toast, currentUrl
```

## File Map (Backend)

```
app/Http/Controllers/RoomController.php  — index(), store(), show()
app/Models/Room.php                      — name, slug, hasMany users
app/Models/User.php                      — Standard Laravel User (not used for multiplayer)
routes/web.php                           — GET /, POST /rooms, GET /rooms/{room:slug}
routes/channels.php                      — room.{id} presence channel (guest guard)
routes/settings.php                      — Settings routes (not game-related)
config/auth.php                          — guest guard definition
app/Providers/AppServiceProvider.php     — Guest auth viaRequest (X-Guest-ID + displayName cookie)
bootstrap/providers.php                  — Contains BroadcastServiceProvider
```

## Game Phases (`GamePhase` type in `GameStore.svelte.ts`)

```
LOBBY → QUESTION → ANSWERING → REVEAL → GUESSING → ROUND_RESULT → (loop)
                                                              ↓
                                                         GAME_OVER
```

See `spec.md` for full phase details.

## WebRTC Message Types

All messages sent via `rtc.broadcast(type, data)` or `rtc.sendToPeer(peerId, type, data)`. Handled by `game.handlePeerMessage(payload)`.

| type | data | when |
|---|---|---|
| `SYNC_PLAYER` | `Player` | on dc.open → new peer |
| `SYNC_STATE` | `GameSnapshot` | late-join sync (if implemented) |
| `START_GAME` | `{}` | host clicks Start |
| `SUBMIT_QUESTION` | `{ question }` | asker submits question |
| `SUBMIT_ANSWER` | `{ text }` | non-asker submits answer |
| `AI_ANSWER` | `{ id, text }` | designated AI-generator broadcasts AI answer |
| `GUESS` | `{ chosenAnswerId }` | asker guesses which answer is AI |
| `MODEL_READY` | `{}` | player finished loading AI model |
| `END_ANSWERING` | `{ answers }` | answering phase ended (timer or all answered) |
| `START_GUESSING` | `{}` | reveal phase done, guessing begins |
| `NEXT_ROUND` | `{}` | host advances to next round |
| `GAME_OVER` | `{}` | a player reached 5 points |
| `NEW_GAME` | `{}` | host restarts from GAME_OVER |

## Player Identity

- Guest ID: `usr_` + random + timestamp → `window.__GUEST_ID__` → `X-Guest-ID` header
- Display name: `localStorage.getItem('displayName')` → cookie `displayName` → backend reads for presence channel
- Both are set in `resources/js/echo.js`
- The name prompt/edit form lives in `Show.svelte` (overlay before joining room)

## Important Gotchas

- **Pint must be run on PHP changes:** `vendor/bin/pint --format agent`
- **Build check:** `bun run build` (Vite + Svelte + Wayfinder)
- **Svelte 5 runes:** Use `$state()`, `$derived()`, `$effect()`, not Svelte 4 stores or `$:` labels
- **Tailwind v4:** Uses `@import "tailwindcss"` in CSS, not `@tailwind` directives
- **No SSR:** Inertia SSR is not configured for this project
- **Echo auth:** Uses `auth.headers['X-Guest-ID']` in config, plus CSRF token from meta tag
- **WebRTC:** Only initiates for peers met via `here` callback. Late joiners won't connect (known limitation)
- **AI answer timing:** Each non-asker client generates AI answer locally. The AI answer is treated as a separate "player" answer with `authorId = 'AI'`.

## Quick Commands

| Command | Purpose |
|---|---|
| `php artisan test --compact` | Run tests |
| `vendor/bin/pint --format agent` | Format PHP |
| `bun run build` | Build frontend |
| `bun run dev` | Vite dev server |
| `php artisan route:list` | List all routes |
| `php artisan config:show app.name` | Read config value |
| `php artisan tinker --execute '...'` | Inline PHP eval |
