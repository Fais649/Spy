<?php

use App\Events\GuessMade;
use App\Events\RoundClosed;
use App\Models\HandCard;
use App\Models\Room;
use App\Models\Round;
use Illuminate\Support\Facades\DB;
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
    expect(clocks($this, $id, 'cat'))->toBe([60, 10, 60])->and(clocks($this, $id, 'ann'))->toBe([60, 0, 60]);
    $this->travel(4)->seconds();
    expect(clocks($this, $id, 'cat'))->toBe([60, 6, 60]);
    choose_card($this, $id);
    expect(clocks($this, $id, 'cat'))->toBe([60, 0, 60])->and(clocks($this, $id, 'ann'))->toBe([56, 0, 56]);
    $this->travel(20)->seconds();
    expect(clocks($this, $id, 'cat'))->toBe([40, 0, 40]);
});

test('who never chooses has 70 seconds, not more', function () {
    $id = choosing_round($this);
    $this->travel(30)->seconds();
    expect(clocks($this, $id, 'cat'))->toBe([40, 0, 40])->and(clocks($this, $id, 'ann'))->toBe([30, 0, 30]);
});

test('after 60 seconds the others are closed, the reveal waits, and the last answer still counts', function () {
    $id = choosing_round($this, ['dan' => ['double']]);
    $this->travel(12)->seconds();
    choose_card($this, $id);
    write_as($this, $id, ['ann', 'bob']);
    write_ai($this, $id);
    $this->travel(45)->seconds();
    clocks($this, $id, 'cat');
    $this->travel(6)->seconds();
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
    $this->travel(58)->seconds();
    clocks($this, $id, 'cat');
    $this->travel(7)->seconds();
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
    expect(clocks($this, $id, 'ann'))->toBe($before)->toBe([52, 0, 52]);
    $this->travel(48)->seconds();
    clocks($this, $id, 'cat');   // the page is still there
    $this->travel(2)->seconds();
    expect(clocks($this, $id, 'ann'))->toBe([2, 0, 10]);
});

test('a round without cards has no such fields', function () {
    card_game($this, false);
    $id = call_as($this, 'ann', 'POST', '/rooms/KX7Q/rounds', ['ruleset' => 'auto', 'players' => FOUR])->json('round_id');
    expect(call_as($this, 'ann', 'GET', "/rounds/$id")->json())->not->toHaveKeys(['answer_hold', 'reveal_seconds_left']);
});

/** Seconds after the question at which the server lets the answers close; $step runs before every second. */
function closes_at(mixed $test, int $id, Closure $step): int
{
    for ($s = 0; $s <= 90; $s++) {
        $step($s);
        if ($s >= 58 && call_as($test, 'ann', 'POST', "/rounds/$id/reveal")->json('locked')) {
            return $s;
        }
        $test->travel(1)->seconds();
    }

    return 99;
}

test('one latest end: 70 seconds, whatever the last places do', function (Closure $do) {
    $id = choosing_round($this);
    foreach (['shield', 'double'] as $card) {
        HandCard::create(['room_id' => 1, 'game' => Round::find($id)->game, 'player_id' => 'dan', 'card' => $card, 'state' => 'offered', 'drawn_round_id' => $id]);
    }
    write_as($this, $id, ['ann', 'bob']);
    write_ai($this, $id);
    $choose = function (string $player) use ($id) {
        $card = HandCard::where(['player_id' => $player])->where('drawn_round_id', $id)->latest('id')->first();
        call_as($this, $player, 'POST', "/rounds/$id/cards/choose", ['card' => $card->id]);
    };
    $end = closes_at($this, $id, function (int $s) use ($do, $choose, $id) {
        // Their pages ask all the time, also after a reload.
        call_as($this, 'cat', 'GET', '/rooms/KX7Q/round')->assertOk();
        call_as($this, 'dan', 'GET', "/rounds/$id")->assertOk();
        $do($s, $choose);
    });
    expect($end)->toBe(69);   // a second of leeway for the pages' clocks
})->with([
    'nobody chooses' => [fn () => fn (int $s, Closure $choose) => null],
    'one after the other' => [fn () => fn (int $s, Closure $choose) => $s === 9 ? $choose('cat') : ($s === 30 ? $choose('dan') : null)],
    'at the last moment' => [fn () => fn (int $s, Closure $choose) => $s === 66 ? $choose('cat') : ($s === 68 ? $choose('dan') : null)],
    'again and again' => [fn () => function (int $s, Closure $choose) {
        $choose('cat');
        $choose('dan');
        if ($s === 0) {
            // Chosen at once: nothing to wait for, so the end would be 60. Dan's choice counts from 40 on.
            DB::table('card_draws')->where('player_id', 'dan')->update(['chosen_at' => now()->addSeconds(40)]);
        }
    }],
]);

test('chosen at once: nobody waits', function () {
    $id = choosing_round($this);
    choose_card($this, $id);
    expect(closes_at($this, $id, fn () => call_as($this, 'cat', 'GET', "/rounds/$id")))->toBe(58);
});

test('a player whose page is gone holds nobody up', function () {
    $id = choosing_round($this);
    write_as($this, $id, ['ann', 'bob', 'dan']);
    write_ai($this, $id);
    // Cat's page asks until second 52, then it is silent.
    expect(closes_at($this, $id, fn (int $s) => $s <= 52 ? call_as($this, 'cat', 'GET', '/rooms/KX7Q/round') : null))->toBeLessThanOrEqual(62);
});

test('until 5 seconds before the end the clocks of the others are the same, whether somebody chooses or not', function () {
    $seen = function (?int $at): array {
        $id = choosing_round($this);
        if ($at === null) {
            HandCard::where('state', 'offered')->update(['state' => 'gone']);
        }
        $list = [];
        for ($s = 0; $s < 55; $s++) {
            if ($s === $at) {
                choose_card($this, $id);
            }
            call_as($this, 'cat', 'GET', "/rounds/$id");
            $r = call_as($this, 'ann', 'GET', "/rounds/$id")->json();
            $list[] = json_encode(array_diff_key($r, ['round_id' => 0, 'question' => 0, 'game' => 0]));
            $this->travel(1)->seconds();
        }
        $last = clocks($this, $id, 'ann');

        return [$list, $last];
    };
    [$none, $lastNone] = $seen(null);
    [$chose, $lastChose] = $seen(20);
    [$still, $lastStill] = $seen(999);
    expect($chose)->toBe($none)->and($still)->toBe($none);
    // From then on the wait is known, but not whether somebody still chooses.
    expect($lastNone)->toBe([5, 0, 5])->and($lastChose)->toBe([5, 0, 15])->and($lastStill)->toBe($lastChose);
});

test('the asker writes no answer, so choosing gives nobody more time', function () {
    card_game($this);
    $id = card_round($this, [], FOUR, 'all');
    foreach (['shield', 'double'] as $card) {
        HandCard::create(['room_id' => 1, 'game' => Round::find($id)->game, 'player_id' => 'ann', 'card' => $card, 'state' => 'offered', 'drawn_round_id' => $id]);
    }
    $this->travel(56)->seconds();
    expect(clocks($this, $id, 'ann'))->toBe([4, 0, 4])->and(clocks($this, $id, 'bob'))->toBe([4, 0, 4]);
});
