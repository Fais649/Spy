<?php

// Review: hand-made input, and numbers that are not in config/cards.php.

use App\Events\RoundClosed;
use App\Game\Guest;
use App\Models\HandCard;
use App\Models\Round;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

require_once __DIR__.'/helpers.php';
uses(TestCase::class, RefreshDatabase::class);
beforeEach(fn () => rv_room());

test('I1 (holds) wrong and huge input to the card calls never gives an error 500', function () {
    rv_game();
    $id = rv_round(['ann' => ['frame', 'double', 'swap', 'disguise']]);
    $of = fn (string $c) => HandCard::where(['player_id' => 'ann', 'card' => $c, 'state' => 'hand'])->value('id');
    $odd = [null, '', 'x', -1, 0, PHP_INT_MAX, '99999999999999999999999', 1.5, 1e300, true, [], [1], ['a' => 1], ' 1 ', "\0", str_repeat('9', 5000), str_repeat('ü', 41), '1e3'];
    $seen = [];
    foreach ($odd as $v) {
        foreach ([
            ['cards', ['card' => $v]], ['cards', ['card' => $of('frame'), 'target' => $v]], ['cards', ['card' => $of('double'), 'target' => $v, 'look' => $v]],
            ['cards', ['card' => $of('swap'), 'target' => 'bob', 'look' => $v]], ['cards/back', ['play' => $v]], ['cards/choose', ['card' => $v]],
            ['second', ['slot' => $v]], ['guesses', ['slot' => $v]], ['answers', ['text' => $v]], ['absent', ['player_id' => $v]],
        ] as [$path, $body]) {
            $status = rv_as('cat', 'POST', "/rounds/$id/$path", $body)->status();
            $status2 = $path === 'answers' ? 200 : rv_as('ann', 'POST', "/rounds/$id/$path", $body)->status();
            $seen[] = $status;
            $seen[] = $status2;
            expect(max($status, $status2))->toBeLessThan(500, "$path ".substr(json_encode($body), 0, 80));
        }
        foreach ([['games', ['target' => 5, 'cards' => $v]], ['rounds', ['ruleset' => 'auto', 'players' => $v]], ['rounds', ['ruleset' => 'auto', 'players' => ['bob', $v]]]] as [$path, $body]) {
            expect(rv_as('ann', 'POST', "/rooms/KX7Q/$path", $body)->status())->toBeLessThan(500, "$path ".substr(json_encode($body), 0, 80));
        }
    }
    foreach (['0', '-1', 'x', '99999999999999999999999', '1.5'] as $round) {
        expect(rv_as('ann', 'POST', "/rounds/$round/cards", ['card' => 1])->status())->toBeLessThan(500);
    }
    expect(array_unique($seen))->not->toBeEmpty();
});

test('I2 an answer that is not valid UTF-8 does not break the round for everybody (same on v2)', function () {
    rv_game(false);
    $id = rv_round([], gameRound: null);
    $h = ['X-Guest-ID' => 'bob', 'X-Guest-Sig' => Guest::sign('bob'), 'Accept' => 'application/json'];
    $this->flushHeaders()->withHeaders($h)->post("/rounds/$id/answers", ['text' => "bad \xff\xfe text"]);
    rv_write($id, 'ann', 'cat', 'dan');
    expect(rv_as('ann', 'POST', "/rounds/$id/reveal")->status())->toBe(200);
});

test('I3 the points of Double come from the config', function () {
    config(['cards.double' => ['right' => 5, 'wrong' => 3]]);
    rv_game();
    $id = rv_round(['ann' => ['double'], 'bob' => ['double']]);
    rv_play($id, 'ann', 'double')->assertOk();
    rv_play($id, 'bob', 'double')->assertOk();
    rv_write($id, ...RV_FOUR);
    rv_ai($id);
    rv_vote($id, ['ann' => 'AI', 'bob' => 'cat', 'cat' => 'dan', 'dan' => 'AI']);
    $points = rv_state($id, 'ann')['result']['points'];
    expect($points['ann'])->toBe(5)->and($points['bob'])->toBe(-3);
});

test('I4 the message that the round is closed fits into what Reverb takes (10,000 bytes), with 8 players', function (bool $cards, string $text) {
    // Enough energy for the three cards of everybody, whatever they cost.
    config(['cards.energy.start' => 9, 'cards.energy.max' => 9]);
    $eight = array_map(fn ($i) => 'usr_abcdefghij'.$i.$i, range(1, 8));
    rv_game($cards);
    $id = rv_round(array_fill_keys($eight, ['double', 'second', 'pickpocket']), $eight);
    foreach ($eight as $i => $p) {
        if ($cards) {
            rv_play($id, $p, 'double')->assertOk();
            rv_play($id, $p, 'second')->assertOk();
            rv_play($id, $p, 'pickpocket', $eight[($i + 1) % 8])->assertOk();
        }
        rv_as($p, 'POST', "/rounds/$id/answers", ['text' => $text])->assertCreated();
    }
    rv_ai($id, $eight[0]);
    rv_as($eight[0], 'POST', "/rounds/$id/voting")->assertOk();
    $slots = rv_slots($id);
    foreach ($eight as $i => $p) {
        rv_as($p, 'POST', "/rounds/$id/guesses", ['slot' => $slots[$eight[($i + 1) % 8]]])->assertOk();
    }
    $this->travel(60)->seconds();
    rv_state($id, $eight[0]);
    $round = Round::find($id);
    expect($round->isClosed())->toBeTrue();
    // The body as the Pusher client sends it: the data is a JSON string inside the JSON.
    $body = json_encode(['name' => 'round-closed', 'data' => json_encode((new RoundClosed($round))->broadcastWith()), 'channels' => ['presence-room.1']]);
    expect(strlen($body))->toBeLessThanOrEqual((int) config('reverb.servers.reverb.max_request_size'));
})->with(['cards' => true, 'no cards' => false])->with([
    'answers of 60 letters' => 'I would rather eat cold toast on the balcony than answer it.',
    'answers of 180 letters' => str_repeat('I would rather eat cold toast on the balcony than answer it. ', 3),
    'answers of 180 Arabic letters' => str_repeat('سؤال ', 36),
]);
