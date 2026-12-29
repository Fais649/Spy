# Cards: the views and their data

For whoever changes how the cards look. Rules, costs, points and names come from the server. A component shows data and
calls one of the actions below. It never works out if a card may be played, what it costs or what it scores.

| What | Where |
|---|---|
| Names, costs, rarity, limits, switches | `config/cards.php` |
| The line on each card, every "why not", why a card did nothing | `app/Game/Cards/Words.php` |
| Sentences of the reveal steps and of the points | `stepsOf()`, `reasonText()` in `resources/js/spy/cards.ts` |
| Types of all data below | `resources/js/spy/cards.ts` |
| Icons, one per card key | `resources/js/spy/look.ts` |
| Styles | `resources/css/spy.css`, from the comment "Cards" |

Card keys: `peek second shield double gag pickpocket swap mirror disguise frame`.

## Data

**`CardRules`** (page prop `cardRules`, the same for everybody, does not change during a game): `names`, `texts`, `costs`
(each by card key), `rare` (keys), `modes` (rulesets that can have cards), `target`, `boost_from` (points of the leader
from which the last place scores more, in a game to `target`; null = off), `boost_text` (the line when that begins), `disguise_no_guess_point` (in Disguise a right guess gives nothing), `start_energy`, `max_energy`,
`hand_limit`, `automatic` (Shield and Mirror work by themselves), `swap_preview`.

**`CardState`** (`game.cards`, only mine, new with every reply and every 2.5 s). `null` or missing: no cards in this
round, or I am not in it.

| Field | Meaning |
|---|---|
| `round` | round of this game, from 1 |
| `energy` | `left`, `total` (this round), `max`, `next` (what the next round has) |
| `hand[]` | `id`, `card`, `why` (sentence without full stop, or null = playable), `automatic`, `targets[]` (`id`, `why`) or null, `look` (Swap: `target`, `text`) or null |
| `draw` | `last` (I am in last place), `cards[]`, `choose`: `keep`, `drop` or null |
| `played[]` | my plays: `id` (the number of the card), `card`, `target`, `can_take_back`, `peek` (`text`, null = no answer of their own), `automatic` |
| `counts` | player id → number of face-down cards. Cards played on me are not counted for me. All that is known of others |
| `gag` | null, or `words`, `exact`, `text` ("exactly 5 words") |
| `disguised` | my answer will be the AI's |
| `boost` | player ids whose right guess gives more this round; empty = nobody. The same list for everybody, only a player in Disguise is not in their own list |
| `boost_from` | half of the goal, rounded up; as in CardRules, for the goal of this game |
| `news[]` | Pickpocket last round: `kind` (`took`, `lost`), `player`, `card` |
| `second` | null, or `yours`, `seconds_left`, `counts` (votes per answer slot) and `pick` (both null unless `yours`) |

**`CardResult`** (`result.cards`, the same for everybody, only after the vote): `plays[]` (`id`, `by`, `card`, `target`,
`automatic`, `status`, `reason`, `against`, `changed`, `from` = Second guess: answer slot of the first vote), `names`, `framed`, `gagged`, `disguised`, `reasons` (player id →
why they got points; the extra point of the last place is its own entry, `last_right`; `disguised`: found the AI, 0 points because of Disguise), `boost`. `status`: `ok`, `stopped`, `bounced`, `bounced_stopped`, `nothing`. Turn it into sentences with
`stepsOf()`.

`nameOf(id)` gives a name, `look(id)` the `colors` and `seed` of that player's orb.

## Components (`resources/js/spy/`)

### CardFace: one card
- Gets `card`, `rules`, `why`, `note`, `pressed`, `big`, `onpick`.
- Calls `onpick()`. Without `onpick` it is a picture, not a button.
- States: normal, rare, selected (`pressed`), not playable now (`why`: still tappable, the reason shows), with a note
  ("Ready by itself"), big.

### Gems: energy
- Gets `left`, `total`, `max`. No actions.
- States per gem: full, used this round, locked (later rounds).

### CardDraw: start of a round
- Gets `cards` (CardState), `rules`, `busy`, `nameOf`. Calls `onchoose(cardId)`, `ondone()`.
- States: first cards of the game; one card drawn; `keep` (last place, tap one of two); `drop` (hand full, choose one of
  hand and drawn, then confirm); Pickpocket news; `busy`.
- The 60 seconds for the answer already run. While the last place chooses one of two (`keep`) its own clock stands, at most
  `last_place_choose_seconds` (10) of config/cards.php. If the answers close first, the server chooses.

### The clock while writing
- `game.roundTimer` is what to show. `game.timeUp`: my time is over and the answers stay open for the last place; the timer
  then counts that wait.
- The server says it with every look: `answer_seconds_left` (mine), `answer_hold` (how long my clock still stands) and
  `reveal_seconds_left` (when the answers close). The others learn of a wait only 5 seconds before their own end, and never
  whether somebody still chooses. The answers close 70 seconds after the question at the latest (90 when the AI's answer is
  late, as before); nobody waits for a page that has been silent for 10 seconds.

### CardHand: my hand, while writing and before my vote
- Gets `cards`, `rules`, `busy`, `voting`, `nameOf`, `look`, and `choosing` (bindable: the card whose player is being
  chosen; the page hides everything else then).
- Calls `onplay(cardId, targetId?)` and `onlook(cardId, targetId)` (both give a promise: true = done), `onback(playId)`.
- States:
  - hand with nothing selected; one selected (its line and "Play for n" or "Choose a player"); selected but not playable
    (why); selected and `automatic` (works by itself)
  - nothing playable (why, per card); empty hand
  - choose a player: some or all not possible, each with the reason
  - Swap, when `swap_preview`: first `onlook`, then the other answer (`look`, text may be null) with Swap / Not now. One look
    per card and round
  - played cards face down, with take back where `can_take_back`; a Shield or Mirror that worked
  - `voting`: only what is still playable (Second guess, Double or nothing)
  - `busy`

### CardReveal: after the vote, before "Who wrote what"
- Gets `result` (CardResult), `rules`, `me`, `live`, `nameOf`, `look`.
- Calls `onhighlight(playerIds)` (the stage marks these seats) and `ondone()`.
- States: face down; turned over; step 1 to n; all steps shown; a step that did nothing; a step with Shield or Mirror.
  `live` false (page loaded later): show the end state at once.

### Stage: orbs around the matrix
- A seat (`SeatView` in `seats.ts`) has `played` (face-down cards) and `marked` (part of the step being shown).

### In `pages/rooms/Show.svelte` itself
- Before a game: the setting Cards in the box (`SettingsBox.svelte`, `roomSettings.ts`), `game.setCards(on)`. Shown to all, only the host can change it. Off and with a reason in a ruleset
  that is not in `rules.modes`.
- "Your cards are coming" while `game.cards` is not there yet.
- Gag line and the answer field; Disguise with "Done" instead of the answer field; what Peek showed.
- Second guess, when `second.yours`: votes per answer, seconds left, "Change to this" and "Keep my vote",
  `game.secondGuess(slot | null)`. The others only see that the round waits, not for whom.
- Result: a line on each answer that a card touched, and the reasons under each player's points.
- `game.cardError`: the sentence of a refused action. Nothing was played then.

## Actions (all in `GameStore.svelte.ts`)

`setCards(on)`, `playCard(id, target?)`, `lookForSwap(id, target)`, `takeBackCard(playId)`, `chooseCard(id)`,
`secondGuess(slot | null)`, `submitDisguise(draft)`. One card action at a time (`game.cardBusy`).

## Keep these

- The seat number `counts` and the result are the only things about other players' cards. Do not hint at more: a Shield
  that worked shows only to its owner until the reveal.
- `answered` leaves out others in Disguise until the answers close: they look as if they were still writing. Do not work
  around that.
- Everything that can be tapped is at least 44 px, reachable by keyboard, and has a name for screen readers.
- With `prefers-reduced-motion` nothing turns or slides.

## See the states

Open a room with several browser profiles and set `localStorage.spyFakeAi = '1'` in each: a stand-in answers instead of the
AI, nothing is downloaded. Cards need 3 players, Disguise 4.
