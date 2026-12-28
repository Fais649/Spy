<?php

use App\Events\GuessMade;
use App\Events\RoundClosed;
use App\Models\HandCard;
use App\Models\Room;
use App\Models\Round;
use Illuminate\Support\Facades\Event;

// Choosing one of two cards (last place) does not cost time to write: up to 10 seconds more, and the reveal waits.
// The helpers are in CardsTest.php.

beforeEach(function () {
    Event::fake([GuessMade::class, RoundClosed::class]);
    $this->freezeSecond();
    Room::create(['name' => 'KX7Q', 'slug' => 'kx7q', 'code' => 'KX7Q']);
});

/** A round in which cat chooses between two cards. */
function choosing_round(mixed $test, array $hands = []): int
{
    card_game($test);
    $id = card_round($test, $hands);
    foreach (['shield', 'double'] as $card) {
        HandCard::create(['room_id' => 1, 'game' => Round::find($id)->game, 'player_id' => 'cat', 'card' => $card, 'state' => 'offered', 'drawn_round_id' => $id]);
    }

    return $id;
}

/** [my seconds, seconds my clock stands, seconds until all answers close] */
function clocks(mixed $test, int $id, string $player): array
{
    $r = call_as($test, $player, 'GET', "/rounds/$id")->assertOk()->json();

    return [$r['answer_seconds_left'], $r['answer_hold'], $r['reveal_seconds_left']];
}

function choose_card(mixed $test, int $id): void
{
    $card = HandCard::where(['player_id' => 'cat', 'state' => 'offered'])->first();
    call_as($test, 'cat', 'POST', "/rounds/$id/cards/choose", ['card' => $card->id])->assertOk();
}

test('the clock of the player who chooses stands, for as long as it takes and at most 10 seconds', function () {
    $id = choosing_round($this);
    expect(clocks($this, $id, 'cat'))->toBe([60, 10, 70])->and(clocks($this, $id, 'ann'))->toBe([60, 0, 70]);
    $this->travel(4)->seconds();
    expect(clocks($this, $id, 'cat'))->toBe([60, 6, 66]);
    choose_card($this, $id);
    expect(clocks($this, $id, 'cat'))->toBe([60, 0, 60])->and(clocks($this, $id, 'ann'))->toBe([56, 0, 60]);
    $this->travel(20)->seconds();
    expect(clocks($this, $id, 'cat'))->toBe([40, 0, 40]);
});

test('who never chooses has 70 seconds, not more', function () {
    $id = choosing_round($this);
    $this->travel(30)->seconds();
    expect(clocks($this, $id, 'cat'))->toBe([40, 0, 40])->and(clocks($this, $id, 'ann'))->toBe([30, 0, 40]);
});

test('after 60 seconds the others are closed, the reveal waits, and the last answer still counts', function () {
    $id = choosing_round($this, ['dan' => ['double']]);
    $this->travel(12)->seconds();
    choose_card($this, $id);
    write_as($this, $id, ['ann', 'bob']);
    write_ai($this, $id);
    $this->travel(51)->seconds();
    expect(clocks($this, $id, 'ann'))->toBe([0, 0, 7])->and(clocks($this, $id, 'cat'))->toBe([7, 0, 7]);
    call_as($this, 'dan', 'POST', "/rounds/$id/answers", ['text' => 'too late'])->assertStatus(409);
    play_card($this, $id, 'dan', 'double')->assertStatus(409);
    // A page that closes the answers too early changes nothing.
    call_as($this, 'ann', 'POST', "/rounds/$id/reveal")->assertOk()->assertJson(['locked' => false, 'answers' => []]);
    call_as($this, 'ann', 'POST', "/rounds/$id/voting")->assertOk()->assertJson(['locked' => false, 'voting' => false]);
    write_as($this, $id, ['cat']);
    expect(clocks($this, $id, 'ann'))->toBe([0, 0, 0]);
    call_as($this, 'ann', 'POST', "/rounds/$id/reveal")->assertOk()->assertJson(['locked' => true])->assertJsonCount(4, 'answers');
});

test('the wait ends after 10 seconds, also without an answer', function () {
    $id = choosing_round($this);
    write_as($this, $id, ['ann', 'bob', 'dan']);
    write_ai($this, $id);
    $this->travel(65)->seconds();
    call_as($this, 'ann', 'POST', "/rounds/$id/reveal")->assertOk()->assertJson(['locked' => false]);
    $this->travel(5)->seconds();
    call_as($this, 'ann', 'POST', "/rounds/$id/reveal")->assertOk()->assertJson(['locked' => true]);
});

test('nobody waits for a player who left, and nobody waits when nobody had to choose', function () {
    $id = choosing_round($this);
    $this->travel(61)->seconds();
    call_as($this, 'ann', 'POST', "/rounds/$id/absent", ['player_id' => 'cat'])->assertOk();
    call_as($this, 'ann', 'POST', "/rounds/$id/reveal")->assertOk()->assertJson(['locked' => true]);

    $id = card_round($this);
    $this->travel(61)->seconds();
    expect(clocks($this, $id, 'ann'))->toBe([0, 0, 0]);
    // As before: the answers are open until a page closes them (the AI may still be writing).
    write_as($this, $id, ['dan']);
    call_as($this, 'ann', 'POST', "/rounds/$id/reveal")->assertOk()->assertJson(['locked' => true]);
});

test('the clock does not tell that the player who chose is in Disguise', function () {
    $id = choosing_round($this, ['cat' => ['disguise']]);
    $this->travel(8)->seconds();
    choose_card($this, $id);
    play_card($this, $id, 'cat', 'disguise')->assertOk();
    $before = clocks($this, $id, 'ann');
    write_as($this, $id, ['cat']);
    expect(clocks($this, $id, 'ann'))->toBe($before)->toBe([52, 0, 60]);
});

test('a round without cards has no such fields', function () {
    card_game($this, false);
    $id = call_as($this, 'ann', 'POST', '/rooms/KX7Q/rounds', ['ruleset' => 'auto', 'players' => FOUR])->json('round_id');
    expect(call_as($this, 'ann', 'GET', "/rounds/$id")->json())->not->toHaveKeys(['answer_hold', 'reveal_seconds_left']);
});
