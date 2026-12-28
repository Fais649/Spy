<?php

use App\Events\GuessMade;
use App\Events\RoundClosed;
use App\Game\Seats;
use App\Models\Room;
use App\Models\Round;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;

// Who may move a round on, and requests that must not break it. as_player() and slots_by_author() are in
// RoundTest.php, connected() (who the websocket server says is there) in SeatTest.php.

beforeEach(function () {
    Event::fake([GuessMade::class, RoundClosed::class]);
    $this->room = Room::create(['name' => 'KX7Q', 'slug' => 'kx7q', 'code' => 'KX7Q']);
    connected(['ann', 'bob', 'cat']);
});

function guard_call(string $who, string $method, string $path, array $data = [])
{
    return test()->withHeaders(as_player($who))->json($method, $path, $data);
}

function guard_round(string $ruleset = 'auto', string $by = 'ann', array $players = ['ann', 'bob', 'cat']): int
{
    return guard_call($by, 'POST', '/rooms/KX7Q/rounds', ['question' => 'why', 'ruleset' => $ruleset, 'players' => $players])->assertCreated()->json('round_id');
}

test('somebody who is not in the room cannot open a round, also not the first one', function () {
    $body = ['question' => 'why', 'ruleset' => 'auto', 'players' => ['ann', 'bob', 'cat']];
    guard_call('eve', 'POST', '/rooms/KX7Q/rounds', $body)->assertForbidden();
    guard_round();
    guard_call('eve', 'POST', '/rooms/KX7Q/rounds', $body)->assertForbidden();
    expect(Round::count())->toBe(1);
});

test('somebody who is not in the room cannot start a new game: the points stay', function () {
    $game = fn (string $who) => guard_call($who, 'POST', '/rooms/KX7Q/games', ['target' => 10]);
    $game('eve')->assertForbidden();
    $game('ann')->assertCreated()->assertJson(['game' => 1, 'target' => 10]);
    guard_round();
    guard_call('eve', 'POST', '/rooms/KX7Q/games', ['target' => 3])->assertForbidden();
    expect($this->room->refresh()->only(['game', 'target']))->toBe(['game' => 1, 'target' => 10]);
    connected([]);
    $game('bob')->assertCreated();      // played the round before, no socket and no seat
    app(Seats::class)->claim($this->room->id, 'dan');
    $game('dan')->assertCreated();      // came later
});

test('with an asker, only players and who joined late answer, not a stranger', function (string $ruleset) {
    $id = guard_round($ruleset);
    $answer = fn (string $who) => guard_call($who, 'POST', "/rounds/$id/answers", ['text' => "words of $who"]);
    $answer('eve')->assertForbidden();
    app(Seats::class)->claim($this->room->id, 'dan');
    $answer('dan')->assertCreated();    // late, with a seat
    connected(['fay']);
    $answer('fay')->assertCreated();    // late, connected, a page from before the seats
    connected([]);
    $answer('bob')->assertCreated();    // a player whose socket is down
    expect(Round::find($id)->answers()->orderBy('id')->pluck('author_id')->all())->toBe(['dan', 'fay', 'bob']);
})->with(['one', 'all']);

test('somebody who is not in the room cannot report players absent, close the answers or start the vote', function () {
    $id = guard_round();
    guard_call('eve', 'POST', "/rounds/$id/absent", ['player_id' => 'ann'])->assertOk();
    guard_call('eve', 'POST', "/rounds/$id/reveal")->assertOk()->assertJsonPath('locked', false);
    guard_call('eve', 'POST', "/rounds/$id/voting")->assertOk()->assertJsonPath('voting', false);
    $round = Round::find($id);
    expect($round->voters)->toBe(['ann', 'bob', 'cat'])->and($round->isLocked())->toBeFalse()->and($round->vote_ends_at)->toBeNull();
});

test('a player of the round goes on without a seat and without a connection (reload, dead network, page from before the update)', function () {
    $id = guard_round();
    connected([]);
    expect(DB::table('room_seats')->count())->toBe(0);
    guard_call('bob', 'POST', "/rounds/$id/absent", ['player_id' => 'cat'])->assertJsonPath('voters', ['ann', 'bob']);
    guard_call('bob', 'POST', "/rounds/$id/reveal")->assertJsonPath('locked', true);
    guard_call('bob', 'POST', "/rounds/$id/voting")->assertJsonPath('voting', true);
    guard_round(by: 'bob');   // the host has left: bob opens the next one
});

test('who joined late moves the round on and opens the next one, by seat or by connection', function (bool $seat) {
    $id = guard_round();
    if ($seat) {
        app(Seats::class)->claim($this->room->id, 'dan');
    } else {
        connected(['dan']);
    }
    guard_call('dan', 'POST', "/rounds/$id/absent", ['player_id' => 'ann'])->assertJsonPath('voters', ['bob', 'cat']);
    guard_call('dan', 'POST', "/rounds/$id/reveal")->assertJsonPath('locked', true);
    guard_call('dan', 'POST', "/rounds/$id/voting")->assertJsonPath('voting', true);
    guard_round(by: 'dan', players: ['bob', 'cat', 'dan']);
})->with(['with a seat' => true, 'connected, a page from before the seats' => false]);

test('when the websocket server cannot say who is there, nobody is locked out', function () {
    connected(null);
    guard_round(by: 'dan');
});

test('text that is not valid UTF-8 is refused and the round goes on', function (string $path, array $data) {
    $id = guard_round();
    $this->withHeaders(as_player('bob'))->post(str_replace('ID', (string) $id, $path), $data)->assertStatus(422);
    foreach (['ann', 'bob', 'cat'] as $p) {
        guard_call($p, 'POST', "/rounds/$id/answers", ['text' => "الجواب من $p"])->assertCreated();
    }
    guard_call('ann', 'POST', "/rounds/$id/reveal")->assertOk();
    guard_call('cat', 'GET', '/rooms/KX7Q/round')->assertOk()->assertJsonPath('round.round_id', $id);
})->with([
    'answer' => ['/rounds/ID/answers', ['text' => "bad \xff\xfe text"]],
    'question' => ['/rooms/KX7Q/rounds', ['question' => "bad \xff", 'ruleset' => 'all', 'players' => ['ann', 'bob', 'cat']]],
    'player' => ['/rooms/KX7Q/rounds', ['ruleset' => 'auto', 'players' => ['ann', "b\xff"]]],
    'absent' => ['/rounds/ID/absent', ['player_id' => "b\xff"]],
]);

test('two votes of one player at the same moment: the first counts, the second is refused without an error', function () {
    $id = guard_round();
    foreach (['ann', 'bob', 'cat'] as $p) {
        guard_call($p, 'POST', "/rounds/$id/answers", ['text' => "words of $p"])->assertCreated();
    }
    guard_call('ann', 'POST', "/rounds/$id/voting")->assertOk();
    $slots = slots_by_author($id);
    // The other vote lands between "has not guessed yet" and the writing of this one.
    $raced = false;
    DB::listen(function ($query) use (&$raced, $id, $slots) {
        if (! $raced && str_starts_with($query->sql, 'select exists(select * from "guesses"')) {
            $raced = true;
            $round = Round::find($id);
            $round->guesses()->create(['voter_id' => 'ann', 'answer_id' => $round->answer_order[$slots['bob']]]);
        }
    });
    guard_call('ann', 'POST', "/rounds/$id/guesses", ['slot' => $slots['cat']])->assertStatus(409)->assertJsonPath('message', 'already guessed');
    expect($raced)->toBeTrue();
    foreach (['bob', 'cat'] as $p) {
        $last = guard_call($p, 'POST', "/rounds/$id/guesses", ['slot' => $slots['ann']])->assertOk();
    }
    expect($last->json('closed'))->toBeTrue()->and($last->json('result.points'))->toBe(['bob' => 1, 'ann' => 2]);
});
