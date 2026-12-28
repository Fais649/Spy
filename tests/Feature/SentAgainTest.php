<?php

use App\Events\GuessMade;
use App\Events\RoundClosed;
use App\Models\CardPlay;
use App\Models\HandCard;
use App\Models\Room;
use App\Models\Round;
use Illuminate\Support\Facades\Event;

// A reply can get lost, or come so late that the page or the player sends the same again. Nothing may count twice.
// The helpers are in CardsTest.php.

beforeEach(function () {
    Event::fake([GuessMade::class, RoundClosed::class]);
    Room::create(['name' => 'KX7Q', 'slug' => 'kx7q', 'code' => 'KX7Q']);
});

test('a card, an answer and a vote sent again much later count once', function () {
    card_game($this);
    $id = card_round($this, ['ann' => ['double', 'double']]);
    $first = HandCard::where(['player_id' => 'ann', 'state' => 'hand'])->first();
    $twice = function (string $player, string $url, array $data): void {
        call_as($this, $player, 'POST', $url, $data)->assertSuccessful();
        $this->travel(16)->seconds();
        call_as($this, $player, 'POST', $url, $data)->assertStatus(409);
    };
    $twice('ann', "/rounds/$id/cards", ['card' => $first->id]);
    expect(CardPlay::where('round_id', $id)->count())->toBe(1)
        ->and(cards_of($this, $id, 'ann')['hand'])->toHaveCount(1)
        ->and(cards_of($this, $id, 'ann')['energy']['left'])->toBe(5 - config('cards.cards.double.cost'));

    $twice('ann', "/rounds/$id/answers", ['text' => 'words of ann']);
    write_as($this, $id, ['bob', 'cat', 'dan']);
    write_ai($this, $id);
    expect(Round::find($id)->answers()->count())->toBe(5);

    call_as($this, 'ann', 'POST', "/rounds/$id/voting")->assertOk();
    $slots = slots_by_author($id);
    $twice('ann', "/rounds/$id/guesses", ['slot' => $slots['AI']]);
    expect(Round::find($id)->guesses()->count())->toBe(1);
});

test('a card taken back or chosen again later changes nothing more', function () {
    card_game($this);
    $id = card_round($this, ['ann' => ['double']]);
    play_card($this, $id, 'ann', 'double')->assertOk();
    $play = cards_of($this, $id, 'ann')['played'][0]['id'];
    call_as($this, 'ann', 'POST', "/rounds/$id/cards/back", ['play' => $play])->assertOk();
    call_as($this, 'ann', 'POST', "/rounds/$id/cards/back", ['play' => $play])->assertStatus(409);
    expect(cards_of($this, $id, 'ann')['hand'])->toHaveCount(1);

    foreach (['shield', 'double'] as $card) {
        HandCard::create(['room_id' => 1, 'game' => Round::find($id)->game, 'player_id' => 'cat', 'card' => $card, 'state' => 'offered', 'drawn_round_id' => $id]);
    }
    $pick = HandCard::where(['player_id' => 'cat', 'state' => 'offered'])->first()->id;
    call_as($this, 'cat', 'POST', "/rounds/$id/cards/choose", ['card' => $pick])->assertOk();
    call_as($this, 'cat', 'POST', "/rounds/$id/cards/choose", ['card' => $pick])->assertStatus(409);
    expect(cards_of($this, $id, 'cat')['hand'])->toHaveCount(1);
});
