<?php

// Helpers of the review tests (own names, so that they can run next to the ones in tests/Feature).

use App\Events\GuessMade;
use App\Events\RoundClosed;
use App\Game\Guest;
use App\Models\HandCard;
use App\Models\Room;
use App\Models\Round;
use Illuminate\Support\Facades\Event;

const RV_FOUR = ['ann', 'bob', 'cat', 'dan'];

function rv_room(): void
{
    Event::fake([GuessMade::class, RoundClosed::class]);
    Room::create(['name' => 'KX7Q', 'slug' => 'kx7q', 'code' => 'KX7Q']);
}

function rv_as(string $player, string $method, string $url, array $data = [])
{
    return test()->withHeaders(['X-Guest-ID' => $player, 'X-Guest-Sig' => Guest::sign($player), 'Accept' => 'application/json'])->json($method, $url, $data);
}

function rv_game(bool $cards = true, int $target = 10): void
{
    rv_as('ann', 'POST', '/rooms/KX7Q/games', ['target' => $target, 'cards' => $cards])->assertCreated();
}

/** Opens a round and sets the hands (the draw is random). A null hand set leaves the real draw alone. */
function rv_round(?array $hands = [], array $players = RV_FOUR, string $ruleset = 'auto', ?int $gameRound = 5, array $more = []): int
{
    $id = rv_as($players[0], 'POST', '/rooms/KX7Q/rounds', ['question' => 'why', 'ruleset' => $ruleset, 'players' => $players, ...$more])->assertCreated()->json('round_id');
    $round = Round::find($id);
    if ($hands !== null) {
        HandCard::where('room_id', $round->room_id)->whereIn('state', ['hand', 'offered'])->update(['state' => 'gone']);
        foreach ($hands as $player => $cards) {
            foreach ($cards as $card) {
                rv_card($round, $player, $card);
            }
        }
    }
    if ($gameRound !== null) {
        $round->update(['game_round' => $gameRound]);
    }

    return $id;
}

function rv_card(Round $round, string $player, string $card, string $state = 'hand'): HandCard
{
    return HandCard::create(['room_id' => $round->room_id, 'game' => $round->game, 'player_id' => $player, 'card' => $card, 'state' => $state, 'drawn_round_id' => $state === 'offered' ? $round->id : null]);
}

function rv_state(int $id, string $player): array
{
    return rv_as($player, 'GET', "/rounds/$id")->assertOk()->json();
}

function rv_play(int $id, string $player, string $card, ?string $target = null, bool $look = false)
{
    $row = HandCard::where(['player_id' => $player, 'card' => $card, 'state' => 'hand'])->first();

    return rv_as($player, 'POST', "/rounds/$id/cards", ['card' => $row?->id ?? 0, 'target' => $target, 'look' => $look]);
}

function rv_write(int $id, string ...$players): void
{
    foreach ($players as $p) {
        rv_as($p, 'POST', "/rounds/$id/answers", ['text' => "words of $p"])->assertCreated();
    }
}

function rv_ai(int $id, string $by = 'ann'): void
{
    ai_ready($by);   // only the device the server chose may send it (S6, S7)
    rv_as($by, 'POST', "/rounds/$id/answers", ['text' => 'the AI wrote this', 'ai' => true])->assertCreated();
}

function rv_slots(int $id): array
{
    $round = Round::find($id);
    $authors = $round->answers()->pluck('author_id', 'id')->all();

    return array_flip(array_map(fn ($a) => $authors[$a], $round->answer_order));
}

function rv_vote(int $id, array $votes)
{
    rv_as('ann', 'POST', "/rounds/$id/voting")->assertOk();
    $slots = rv_slots($id);
    foreach ($votes as $voter => $author) {
        $last = rv_as($voter, 'POST', "/rounds/$id/guesses", ['slot' => $slots[$author]]);
    }

    return $last;
}

const RV_VOTES = ['ann' => 'AI', 'bob' => 'cat', 'cat' => 'bob', 'dan' => 'AI'];
