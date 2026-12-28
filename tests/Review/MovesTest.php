<?php

// Review: cards, energy and points used twice, lost or without effect. Every test says what SHOULD hold; it fails on
// d6e36ec unless marked (holds).

use App\Game\Cards\CardTable;
use App\Models\Answer;
use App\Models\CardPlay;
use App\Models\HandCard;
use App\Models\Round;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

require_once __DIR__.'/helpers.php';
uses(TestCase::class, RefreshDatabase::class);
beforeEach(fn () => rv_room());

test('M1 a Gag works also when its player has written already', function () {
    rv_game();
    $id = rv_round(['ann' => ['gag']]);
    rv_write($id, 'ann');
    rv_play($id, 'ann', 'gag', 'bob')->assertOk()->assertJsonPath('cards.energy.left', 3);
    expect(rv_state($id, 'bob')['cards']['gag'])->not->toBeNull();
});

test('M2 Pickpockets on the same players in one round never stop the round from closing', function () {
    rv_game();
    $id = rv_round(['ann' => ['pickpocket'], 'cat' => ['pickpocket'], 'dan' => ['swap']]);
    $round = Round::find($id);
    // dan's and ann's cards are older than bob's; bob is last with a full hand and two drawn cards to choose from.
    rv_card($round, 'ann', 'frame');
    foreach (['mirror', 'pickpocket', 'double', 'second'] as $c) {
        rv_card($round, 'bob', $c);
    }
    $offer = [rv_card($round, 'bob', 'peek', 'offered'), rv_card($round, 'bob', 'peek', 'offered')];
    rv_play($id, 'ann', 'pickpocket', 'bob')->assertOk();                                   // bob's Mirror works: his hand has 3
    rv_as('bob', 'POST', "/rounds/$id/cards/choose", ['card' => $offer[0]->id])->assertOk();   // 4 again
    rv_play($id, 'bob', 'pickpocket', 'dan')->assertOk();                                   // 3; two stolen cards make 5
    rv_play($id, 'cat', 'pickpocket', 'bob')->assertOk();
    rv_write($id, ...RV_FOUR);
    rv_ai($id);
    $status = [];
    DB::beginTransaction();
    // The stolen card is drawn at random: enough tries to meet every one.
    for ($i = 0; $i < 40; $i++) {
        DB::beginTransaction();
        $status[] = rv_vote($id, RV_VOTES)->status();
        DB::rollBack();
    }
    DB::rollBack();
    expect(array_count_values($status))->toBe([200 => 40]);
});

test('M3 a full hand loses no card when its Shield or Mirror has made room', function () {
    rv_game();
    $id = rv_round(['ann' => ['frame'], 'bob' => ['shield', 'double', 'second', 'gag']]);
    rv_card(Round::find($id), 'bob', 'swap', 'offered');
    rv_play($id, 'ann', 'frame', 'bob')->assertOk();   // the Shield is used: 3 cards and the drawn one
    rv_write($id, ...RV_FOUR);
    rv_ai($id);
    rv_as('ann', 'POST', "/rounds/$id/reveal")->assertOk();
    expect(HandCard::where(['player_id' => 'bob', 'state' => 'hand'])->pluck('card')->all())->toBe(['double', 'second', 'gag', 'swap']);
});

test('M4 opening the round twice (double tap, second tab, or by hand) gives no second draw and no extra energy', function () {
    rv_game();
    rv_round(null, gameRound: null);
    $id = rv_round(null, gameRound: null);
    $s = rv_state($id, 'ann')['cards'];
    expect($s['energy']['total'])->toBe(2)->and(count($s['hand']))->toBe(3);
});

test('M5 a card played in a round that was given up is not lost', function () {
    rv_game();
    $old = rv_round(['ann' => ['frame']]);
    rv_play($old, 'ann', 'frame', 'bob')->assertOk();
    // The round is opened anew (host left); the old one never closes.
    rv_as('bob', 'POST', '/rooms/KX7Q/rounds', ['ruleset' => 'auto', 'players' => RV_FOUR])->assertCreated();
    expect(HandCard::where(['player_id' => 'ann', 'card' => 'frame', 'state' => 'hand'])->exists())->toBeTrue();
});

test('M6 once a newer round is open, the old one takes no more cards', function () {
    rv_game();
    $old = rv_round([]);
    rv_as('bob', 'POST', '/rooms/KX7Q/rounds', ['ruleset' => 'auto', 'players' => RV_FOUR])->assertCreated();
    rv_card(Round::find($old), 'ann', 'pickpocket');
    HandCard::where('state', 'offered')->update(['state' => 'gone']);
    expect(rv_play($old, 'ann', 'pickpocket', 'bob')->status())->toBe(409);
});

/** Runs `$then` once, right after the n-th query that matches: the other request that comes in between. */
function rv_between(string $needle, int $nth, Closure $then): void
{
    $seen = 0;
    DB::listen(function ($q) use (&$seen, $nth, $needle, $then) {
        if (str_contains($q->sql, $needle) && DB::transactionLevel() <= 1 && ++$seen === $nth) {
            $then();
        }
    });
}

test('M7 a Gag that arrives while the answer is on its way: the answer keeps to it or the card is not spent', function () {
    rv_game();
    $id = rv_round(['ann' => ['gag']]);
    $card = HandCard::where('card', 'gag')->where('state', 'hand')->value('id');
    // Between the look at the Gag (the second read of card_plays) and the writing of the answer.
    rv_between('from "card_plays"', 2, function () use ($id, $card) {
        (new CardTable(Round::find($id)))->play('ann', $card, 'bob');
    });
    $r = rv_as('bob', 'POST', "/rounds/$id/answers", ['text' => 'this answer has far more than three words']);
    $gagged = CardPlay::where('card', 'gag')->exists();
    expect($gagged)->toBeTrue('the other request did not run');
    expect($r->status())->toBe(422);
});

test('M8 Disguise taken back while the empty answer is on its way leaves no empty answer', function () {
    rv_game();
    $id = rv_round(['ann' => ['disguise']]);
    $play = rv_play($id, 'ann', 'disguise')->json('cards.played.0.id');
    rv_between('from "card_plays"', 1, function () use ($id, $play) {
        (new CardTable(Round::find($id)))->takeBack('ann', $play);
    });
    rv_as('ann', 'POST', "/rounds/$id/answers", ['text' => '']);
    expect(CardPlay::count())->toBe(0);
    expect(Answer::where(['round_id' => $id, 'text' => ''])->exists())->toBeFalse();
});

test('M9 with defences by hand: a Shield cannot be taken back once the long answer it allowed is written', function () {
    config(['cards.defence_automatic' => false]);
    rv_game();
    $id = rv_round(['ann' => ['gag'], 'bob' => ['shield']]);
    rv_play($id, 'ann', 'gag', 'bob')->assertOk();
    $play = rv_play($id, 'bob', 'shield')->assertOk()->json('cards.played.0.id');
    rv_as('bob', 'POST', "/rounds/$id/answers", ['text' => 'this answer has far more than three words'])->assertCreated();
    expect(rv_as('bob', 'POST', "/rounds/$id/cards/back", ['play' => $play])->status())->toBe(409);
});

test('M10 nobody makes themselves untouchable by reporting themselves absent', function () {
    rv_game();
    $id = rv_round(['ann' => ['frame'], 'bob' => ['frame']]);
    rv_write($id, 'bob');
    rv_as('bob', 'POST', "/rounds/$id/absent", ['player_id' => 'bob'])->assertOk();
    $bobPlays = rv_play($id, 'bob', 'frame', 'cat')->status();
    $annHits = rv_play($id, 'ann', 'frame', 'bob')->status();
    expect([$bobPlays, $annHits])->not->toBe([200, 409]);
});

test('M11 a player outside the round cannot report others absent or close the answers (same on v2)', function () {
    connected(RV_FOUR);   // the websocket server knows who is there; without its word a player is believed
    rv_game();
    $id = rv_round([]);
    rv_as('eve', 'POST', "/rounds/$id/absent", ['player_id' => 'ann']);
    rv_as('eve', 'POST', "/rounds/$id/reveal");
    $round = Round::find($id);
    expect($round->voters)->toContain('ann')->and($round->isLocked())->toBeFalse();
});

test('M12 a player outside the game cannot open a round in it (extra draws and energy for everybody; opening is free on v2 too)', function () {
    connected(RV_FOUR);   // the websocket server knows who is there; without its word a player is believed
    rv_game();
    rv_round([]);
    expect(rv_as('eve', 'POST', '/rooms/KX7Q/rounds', ['ruleset' => 'auto', 'players' => RV_FOUR])->status())->toBe(403);
});

test('M13 a vote that arrives while the round closes on time is refused, or it counts', function () {
    rv_game();
    $id = rv_round([]);
    rv_write($id, ...RV_FOUR);
    rv_ai($id);
    rv_as('ann', 'POST', "/rounds/$id/voting")->assertOk();
    $slot = rv_slots($id)['AI'];
    // Between "has not guessed yet" and the writing of the vote.
    rv_between('select exists(select * from "guesses"', 1, function () use ($id) {
        test()->travel(50)->seconds();
        Round::find($id)->closeIfDone();
    });
    $status = rv_as('ann', 'POST', "/rounds/$id/guesses", ['slot' => $slot])->status();
    $result = rv_state($id, 'ann')['result'];
    expect($status === 409 || $result['points'] === ['ann' => 1])->toBeTrue("status $status, votes shown ".count($result['guesses']).', points '.json_encode($result['points']));
});
