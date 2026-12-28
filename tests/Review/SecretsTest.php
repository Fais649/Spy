<?php

// Review: what a player learns too early. Every test says what SHOULD hold; it fails on d6e36ec unless marked (holds).

use App\Models\Round;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

require_once __DIR__.'/helpers.php';
uses(TestCase::class, RefreshDatabase::class);
beforeEach(fn () => rv_room());

test('S1 Peek on "AI" shows the answer of the AI to the player who opened the round with "AI" in the list of players', function () {
    rv_game();
    $r = rv_as('ann', 'POST', '/rooms/KX7Q/rounds', ['ruleset' => 'auto', 'players' => [...RV_FOUR, 'AI'], 'ai_device' => 'bob']);
    if ($r->status() !== 201) {
        expect($r->status())->toBe(422);

        return;
    }
    $id = $r->json('round_id');
    Round::find($id)->update(['game_round' => 5]);
    rv_card(Round::find($id), 'ann', 'peek');
    rv_as('bob', 'POST', "/rounds/$id/answers", ['text' => 'the AI wrote this', 'ai' => true])->assertCreated();
    expect(rv_play($id, 'ann', 'peek', 'AI')->getContent())->not->toContain('the AI wrote this');
});

test('S1b the look of Swap on "AI" shows the answer of the AI, and the card stays in the hand', function () {
    rv_game();
    $r = rv_as('ann', 'POST', '/rooms/KX7Q/rounds', ['ruleset' => 'auto', 'players' => [...RV_FOUR, 'AI'], 'ai_device' => 'bob']);
    if ($r->status() !== 201) {
        expect($r->status())->toBe(422);

        return;
    }
    $id = $r->json('round_id');
    Round::find($id)->update(['game_round' => 5]);
    rv_card(Round::find($id), 'ann', 'swap');
    rv_as('bob', 'POST', "/rounds/$id/answers", ['text' => 'the AI wrote this', 'ai' => true])->assertCreated();
    expect(rv_play($id, 'ann', 'swap', 'AI', true)->getContent())->not->toContain('the AI wrote this');
});

test('S2 the numbers of my plays tell that a Shield or Mirror worked by itself', function () {
    $gap = function (array $bob) {
        rv_game();   // a new game each time: nobody was hit in the round before
        $id = rv_round(['ann' => ['double', 'frame', 'second'], 'bob' => $bob]);
        Round::find($id)->update(['game_round' => 5]);
        rv_play($id, 'ann', 'frame', 'bob')->assertOk();
        rv_play($id, 'ann', 'second')->assertOk();
        $played = array_column(rv_state($id, 'ann')['cards']['played'], 'id', 'card');

        return $played['second'] - $played['frame'];
    };
    $without = $gap([]);
    $with = $gap(['shield']);
    expect($with)->toBe($without);
});

test('S3 the gagged player cannot tell who played the Gag', function () {
    rv_game();
    $id = rv_round(['cat' => ['gag']]);
    $before = rv_state($id, 'bob')['cards'];
    rv_play($id, 'cat', 'gag', 'bob')->assertOk();
    $after = rv_state($id, 'bob')['cards'];
    expect($before['gag'])->toBeNull()->and($after['gag'])->not->toBeNull();
    // The very reply that brings the Gag also says whose number of cards went up.
    expect(array_keys(array_diff_assoc($after['counts'], $before['counts'])))->not->toBe(['cat']);
});

// Decided after the review: a player in Disguise looks exactly like one who has not written yet, also in the reply and the cost.
test('S4 Peek and the look of Swap on a player in Disguise answer exactly as on a player who is still writing', function (string $card, bool $look) {
    $try = function (bool $disguised) use ($card, $look) {
        rv_game();   // a new game each time: the same hands and energy
        $id = rv_round(['ann' => [$card], 'bob' => ['disguise']]);
        if ($disguised) {
            rv_play($id, 'bob', 'disguise')->assertOk();
            rv_as('bob', 'POST', "/rounds/$id/answers", ['text' => 'my draft'])->assertCreated();
        } else {
            rv_play($id, 'bob', 'disguise')->assertOk();   // a card is face down in both cases
        }
        rv_write($id, 'cat');
        $r = rv_play($id, 'ann', $card, 'bob', $look);
        $s = rv_state($id, 'ann');
        unset($s['round_id'], $s['question'], $s['answer_seconds_left'], $s['reveal_seconds_left'], $s['cards']['hand'][0]['id'], $s['game']);

        return [$r->status(), $r->json(), $s];
    };
    $hidden = $try(true);
    expect($hidden)->toBe($try(false))->and($hidden[0])->toBe(409)->and($hidden[2]['cards']['energy']['left'])->toBe(5);
})->with([['peek', false], ['swap', true]]);

test('S5 my own Shield that stops my card coming back does not tell me before the reveal that the other had a Mirror', function () {
    rv_game();
    $id = rv_round(['ann' => ['frame', 'shield'], 'bob' => ['mirror']]);
    $reply = rv_play($id, 'ann', 'frame', 'bob')->assertOk()->json('cards');
    expect(array_column($reply['played'], 'card'))->not->toContain('shield');
});

test('S6 the player who opens the round cannot name their own device as the writer and send the answer of the AI (same on v2)', function () {
    rv_game(false);
    ai_ready('bob');
    $id = rv_round([], ruleset: 'all', gameRound: null, more: ['ai_device' => 'ann']);
    $r = rv_as('ann', 'POST', "/rounds/$id/answers", ['text' => 'I know this one', 'ai' => true]);
    expect($r->status())->toBe(403);
});

test('S7 while the chosen device is alive nobody else can send the answer of the AI (same on v2)', function () {
    rv_game(false);
    ai_ready('bob');
    $id = rv_round([], gameRound: null, more: ['ai_device' => 'bob']);
    for ($s = 0; $s < 46; $s += 2) {
        $this->travel(2)->seconds();
        rv_state($id, 'bob');
    }
    expect(rv_as('cat', 'POST', "/rounds/$id/answers", ['text' => 'cat plays the AI', 'ai' => true])->status())->toBe(403);
});

test('S8 (holds) others see the same reply whatever hands, plays and automatic defences there are', function () {
    rv_game();
    $see = function (array $hands, Closure $moves) {
        $id = rv_round($hands);
        $moves($id);
        $s = rv_state($id, 'dan');
        unset($s['round_id'], $s['question'], $s['cards']['hand'], $s['answer_seconds_left']);

        return json_encode($s);
    };
    $a = $see(['ann' => ['frame'], 'bob' => ['shield']], fn ($id) => rv_play($id, 'ann', 'frame', 'bob')->assertOk());
    $b = $see(['ann' => ['disguise'], 'bob' => ['frame', 'gag']], fn ($id) => rv_play($id, 'ann', 'disguise')->assertOk());
    expect($a)->toBe($b);
});

test('S9 (holds) the result never says which card a Pickpocket took', function () {
    rv_game();
    $id = rv_round(['ann' => ['pickpocket'], 'bob' => ['mirror']]);
    // no energy for the Mirror: it stays and is stolen
    config(['cards.cards.mirror.cost' => 9]);
    rv_play($id, 'ann', 'pickpocket', 'bob')->assertOk();
    rv_write($id, ...RV_FOUR);
    rv_ai($id);
    rv_vote($id, RV_VOTES);
    foreach (['cat', 'dan', 'eve'] as $p) {
        expect(json_encode(rv_state($id, $p)))->not->toContain('mirror');
    }
});
