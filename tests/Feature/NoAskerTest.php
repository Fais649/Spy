<?php

use App\Events\GuessMade;
use App\Events\RoundClosed;
use App\Game\Questions;
use App\Models\Answer;
use App\Models\Room;
use App\Models\Round;
use Illuminate\Support\Facades\Event;

// "Nobody asks" (ruleset 'auto'), the answer order, and the points to win. as_player() and slots_by_author()
// come from RoundTest.php.

beforeEach(fn () => Event::fake([GuessMade::class, RoundClosed::class]));

function auto_room(): Room
{
    return Room::firstOrCreate(['code' => 'QW3E'], ['name' => 'QW3E', 'slug' => 'qw3e']);
}

/** Opens an 'auto' round by `host` for the players; everyone answers, the AI too. Returns the round id. */
function auto_round(array $players, mixed $test, ?array $answering = null): int
{
    auto_room();
    $id = $test->withHeaders(as_player($players[0]))->postJson('/rooms/QW3E/rounds', ['ruleset' => 'auto', 'players' => $players])
        ->assertCreated()->json('round_id');
    foreach ($answering ?? $players as $p) {
        $test->withHeaders(as_player($p))->postJson("/rounds/$id/answers", ['text' => "a few words from $p"])->assertCreated();
    }
    ai_ready($players[0]);
    $test->withHeaders(as_player($players[0]))->postJson("/rounds/$id/answers", ['text' => 'a few words from the machine', 'ai' => true])->assertCreated();

    return $id;
}

test('the question cache: at least 500 short questions, no doubles, no near-duplicates', function () {
    $all = Questions::all();
    expect(count($all))->toBeGreaterThanOrEqual(500);
    $stop = array_flip(explode(' ', "what would you your the a an is are of to in on for do if be and or at with it this that best most as by from like about can could i me my thing things day kind way"));
    $words = [];
    foreach ($all as $q) {
        expect(mb_strlen($q))->toBeLessThanOrEqual(70)->and($q)->toEndWith('?');
        preg_match_all("/[a-z']+/", strtolower($q), $m);
        $words[$q] = array_values(array_unique(array_filter($m[0], fn ($w) => ! isset($stop[$w]))));
    }
    expect(count(array_unique(array_map('strtolower', $all))))->toBe(count($all));
    $close = [];
    $list = array_keys($words);
    for ($i = 0; $i < count($list); $i++) {
        for ($j = $i + 1; $j < count($list); $j++) {
            $a = $words[$list[$i]];
            $b = $words[$list[$j]];
            $union = count(array_unique([...$a, ...$b]));
            if ($union > 0 && count(array_intersect($a, $b)) / $union >= 0.6) {
                $close[] = $list[$i].' | '.$list[$j];
            }
        }
    }
    expect($close)->toBe([]);
});

test('a room draws every question once before any comes again', function () {
    $room = auto_room();
    $all = Questions::all();
    $seen = [];
    foreach ($all as $_) {
        $q = Questions::draw($room->id);
        $seen[] = $q;
        Round::create(['room_id' => $room->id, 'asker_id' => '', 'question' => $q, 'ruleset' => 'auto', 'voters' => ['a']]);
    }
    expect(count(array_unique($seen)))->toBe(count($all));
    // The next pass starts over, again without repeats.
    $next = [];
    foreach (range(1, 40) as $_) {
        $q = Questions::draw($room->id);
        $next[] = $q;
        Round::create(['room_id' => $room->id, 'asker_id' => '', 'question' => $q, 'ruleset' => 'auto', 'voters' => ['a']]);
    }
    expect(count(array_unique($next)))->toBe(40);
    // Another room has its own pass; rounds of the other rulesets do not count.
    $other = Room::create(['name' => 'ZZZZ', 'slug' => 'zzzz', 'code' => 'ACDE']);
    Round::create(['room_id' => $other->id, 'asker_id' => 'x', 'question' => $all[0], 'ruleset' => 'one', 'voters' => ['x']]);
    expect(Round::where('room_id', $other->id)->where('ruleset', 'auto')->count())->toBe(0);
});

test('nobody asks: the server draws the question, everyone answers and everyone votes', function () {
    auto_room();
    $r = $this->withHeaders(as_player('ann'))->postJson('/rooms/QW3E/rounds', ['ruleset' => 'auto', 'players' => ['ann', 'bob', 'cat']])->assertCreated();
    expect($r->json('ruleset'))->toBe('auto')->and($r->json('fell_back'))->toBeFalse();
    expect(Questions::all())->toContain($r->json('question'));
    expect($r->json('voters'))->toBe(['ann', 'bob', 'cat']);
    $id = $r->json('round_id');
    expect(Round::find($id)->asker_id)->toBe('');

    // The host answers too; a player who was not in the room when the round opened plays from the next one.
    $this->withHeaders(as_player('ann'))->postJson("/rounds/$id/answers", ['text' => 'mine is short'])->assertCreated();
    $this->withHeaders(as_player('dan'))->postJson("/rounds/$id/answers", ['text' => 'late'])->assertForbidden();
    $o = $this->withHeaders(as_player('dan'))->getJson('/rooms/QW3E/round')->json('round');
    expect($o['asker_id'])->toBeNull()->and($o['ruleset'])->toBe('auto')->and($o['voters'])->not->toContain('dan');
});

test('nobody asks works with two players: each picks between the other one and the AI', function () {
    $id = auto_round(['ann', 'bob'], $this);
    $this->withHeaders(as_player('ann'))->postJson("/rounds/$id/voting")->assertOk();
    $s = slots_by_author($id);
    $this->withHeaders(as_player('ann'))->postJson("/rounds/$id/guesses", ['slot' => $s['ann']])->assertStatus(422);
    $this->withHeaders(as_player('ann'))->postJson("/rounds/$id/guesses", ['slot' => $s['AI']])->assertOk();
    $res = $this->withHeaders(as_player('bob'))->postJson("/rounds/$id/guesses", ['slot' => $s['ann']])->assertOk();
    expect($res->json('closed'))->toBeTrue();
    // Scored like Everyone guesses: ann found the AI (+1), bob took ann's answer for the AI (+1 to ann).
    expect($res->json('result.points'))->toBe(['ann' => 2])->and($res->json('result.found'))->toBe(1);
});

test('nobody asks: scoring with four players, a timeout and a leaver', function () {
    $id = auto_round(['ann', 'bob', 'cat', 'dan'], $this, ['ann', 'bob', 'cat']);   // dan never answers
    $this->withHeaders(as_player('bob'))->postJson("/rounds/$id/voting")->assertOk();
    $s = slots_by_author($id);
    $this->withHeaders(as_player('ann'))->postJson("/rounds/$id/guesses", ['slot' => $s['AI']]);
    $this->withHeaders(as_player('bob'))->postJson("/rounds/$id/guesses", ['slot' => $s['cat']]);
    $this->withHeaders(as_player('dan'))->postJson("/rounds/$id/guesses", ['slot' => $s['cat']]);   // no answer, still votes
    // cat leaves: the round does not wait for her.
    $res = $this->withHeaders(as_player('ann'))->postJson("/rounds/$id/absent", ['player_id' => 'cat'])->assertOk();
    expect($res->json('closed'))->toBeTrue();
    expect($res->json('result.points'))->toBe(['ann' => 1, 'cat' => 2]);

    // A round where time runs out: closes with the guesses so far.
    $id2 = auto_round(['ann', 'bob', 'cat'], $this);
    $this->withHeaders(as_player('bob'))->postJson("/rounds/$id2/voting")->assertOk();
    $this->withHeaders(as_player('bob'))->postJson("/rounds/$id2/guesses", ['slot' => slots_by_author($id2)['AI']]);
    $this->travel(46)->seconds();
    $res = $this->withHeaders(as_player('cat'))->getJson("/rounds/$id2")->assertOk();
    expect($res->json('closed'))->toBeTrue()->and($res->json('result.points'))->toBe(['bob' => 1]);
});

test('the answer order is fixed once on the server and the same for every player, in every view', function () {
    $id = auto_round(['ann', 'bob', 'cat', 'dan'], $this);
    $views = [];
    foreach (['ann', 'bob', 'cat', 'dan'] as $p) {
        $views[$p] = array_column($this->withHeaders(as_player($p))->postJson("/rounds/$id/reveal")->json('answers'), 'text');
    }
    expect(array_unique(array_map('json_encode', $views)))->toHaveCount(1);
    $order = Round::find($id)->answer_order;
    expect($order)->toHaveCount(5);
    // Voting, a reload (the room view) and the result all keep it.
    $this->withHeaders(as_player('ann'))->postJson("/rounds/$id/voting");
    expect(Round::find($id)->answer_order)->toBe($order);
    $reload = array_column($this->withHeaders(as_player('cat'))->getJson('/rooms/QW3E/round')->json('round.answers'), 'text');
    expect($reload)->toBe($views['ann']);
    $s = slots_by_author($id);
    foreach (['ann' => 'AI', 'bob' => 'AI', 'cat' => 'ann', 'dan' => 'AI'] as $voter => $pick) {
        $res = $this->withHeaders(as_player($voter))->postJson("/rounds/$id/guesses", ['slot' => $s[$pick]]);
    }
    expect($res->json('closed'))->toBeTrue();
    expect(array_column($res->json('result.answers'), 'text'))->toBe($views['ann']);
    expect(array_column($res->json('result.answers'), 'id'))->toBe($order);
    expect(array_column($res->json('result.answers'), 'slot'))->toBe([0, 1, 2, 3, 4]);
});

test('the order does not give the AI away: any place, not by arrival', function () {
    $room = auto_room();
    $places = array_fill(0, 4, 0);
    $arrival = 0;
    foreach (range(1, 400) as $_) {
        $round = Round::create(['room_id' => $room->id, 'asker_id' => '', 'question' => 'q?', 'ruleset' => 'auto', 'voters' => ['a', 'b', 'c']]);
        foreach (['a', 'b', 'AI', 'c'] as $who) {   // the AI always third to arrive
            Answer::create(['round_id' => $round->id, 'author_id' => $who, 'text' => $who]);
        }
        $round->lockAnswers();
        $texts = $round->orderedAnswers()->pluck('author_id')->all();
        $places[array_search('AI', $texts, true)]++;
        if ($texts === ['a', 'b', 'AI', 'c']) {
            $arrival++;
        }
    }
    // 100 expected per place; a fair shuffle stays well inside 55..145.
    foreach ($places as $n) {
        expect($n)->toBeGreaterThan(55)->toBeLessThan(145);
    }
    expect($arrival)->toBeLessThan(40);   // 1 in 24 expected (~17)
});

test('points to win: set per game, totals and the win decided on the server, shared on a tie', function () {
    auto_room();
    $this->withHeaders(as_player('ann'))->postJson('/rooms/QW3E/games', ['target' => 4])->assertStatus(422);
    $this->withHeaders(as_player('ann'))->postJson('/rooms/QW3E/games', ['target' => 3])->assertCreated()->assertJson(['game' => 1, 'target' => 3]);

    $play = function (array $picks) {
        $id = auto_round(['ann', 'bob', 'cat'], $this);
        $this->withHeaders(as_player('ann'))->postJson("/rounds/$id/voting");
        $s = slots_by_author($id);
        foreach ($picks as $voter => $pick) {
            $res = $this->withHeaders(as_player($voter))->postJson("/rounds/$id/guesses", ['slot' => $s[$pick]]);
        }

        return $res->json('result');
    };
    // Round 1: ann and bob find it (+1 each), cat picks bob's (+1 bob).
    $r = $play(['ann' => 'AI', 'bob' => 'AI', 'cat' => 'bob']);
    expect((array) $r['totals'])->toBe(['ann' => 1, 'bob' => 2])->and($r['winners'])->toBe([])->and($r['target'])->toBe(3);
    // Round 2: ann finds it, bob picks ann's (+1 ann), cat finds it: ann 3, bob 2, cat 1 -> ann wins.
    $r = $play(['ann' => 'AI', 'bob' => 'ann', 'cat' => 'AI']);
    expect((array) $r['totals'])->toBe(['ann' => 3, 'bob' => 2, 'cat' => 1])->and($r['winners'])->toBe(['ann']);

    // A new game starts from zero.
    $this->withHeaders(as_player('ann'))->postJson('/rooms/QW3E/games', ['target' => 3])->assertJson(['game' => 2]);
    $r = $play(['ann' => 'AI', 'bob' => 'AI', 'cat' => 'AI']);
    expect((array) $r['totals'])->toBe(['ann' => 1, 'bob' => 1, 'cat' => 1])->and($r['game'])->toBe(2);
    $r = $play(['ann' => 'bob', 'bob' => 'ann', 'cat' => 'AI']);   // ann 2, bob 2, cat 2
    expect($r['winners'])->toBe([]);
    // All reach 3 in the same round, level: a shared win.
    $r = $play(['ann' => 'bob', 'bob' => 'ann', 'cat' => 'AI']);
    expect((array) $r['totals'])->toBe(['ann' => 3, 'bob' => 3, 'cat' => 3])->and($r['winners'])->toBe(['ann', 'bob', 'cat']);
});

test('a tie at the top of the target is a shared win', function () {
    expect(\App\Game\Scoring::winners(['ann' => 5, 'bob' => 5, 'cat' => 3], 5))->toBe(['ann', 'bob']);
    expect(\App\Game\Scoring::winners(['ann' => 6, 'bob' => 5], 5))->toBe(['ann']);
    expect(\App\Game\Scoring::winners(['ann' => 4, 'bob' => 4], 5))->toBe([]);
    expect(\App\Game\Scoring::winners([], 5))->toBe([]);
});

test('before the reveal nothing tells which answer is the AI\'s; guesses need the order', function () {
    $id = auto_round(['ann', 'bob', 'cat'], $this);
    $o = $this->withHeaders(as_player('bob'))->getJson('/rooms/QW3E/round')->json('round');
    expect($o['answers'])->toBe([])->and($o['answered'])->toBe(['AI', 'ann', 'bob', 'cat']);
    expect(json_encode($o))->not->toContain('a few words from the machine');
    $this->withHeaders(as_player('bob'))->postJson("/rounds/$id/guesses", ['slot' => 0])->assertStatus(409);
    $this->withHeaders(as_player('bob'))->postJson("/rounds/$id/reveal")->assertOk()->assertJsonMissingPath('answers.0.id')->assertJsonMissingPath('answers.0.author_id');
});


test('the host leaves in the question phase after the server opened its round: the new host\'s round is the one played', function () {
    auto_room();
    // The old host's request reached the server, but the host closed the tab before telling anyone.
    $orphan = $this->withHeaders(as_player('host'))->postJson('/rooms/QW3E/rounds', ['ruleset' => 'auto', 'players' => ['host', 'ann', 'bob']])->json('round_id');
    // The new host (who did not see that round in time) opens another one.
    $res = $this->withHeaders(as_player('ann'))->postJson('/rooms/QW3E/rounds', ['ruleset' => 'auto', 'players' => ['ann', 'bob']])->assertCreated();
    $id = $res->json('round_id');
    expect($id)->toBeGreaterThan($orphan)->and($res->json('question'))->not->toBe(Round::find($orphan)->question);
    // Every device that asks the server finds the new round, and the game goes on in it.
    expect($this->withHeaders(as_player('bob'))->getJson('/rooms/QW3E/round')->json('round.round_id'))->toBe($id);
    foreach (['ann', 'bob'] as $p) {
        $this->withHeaders(as_player($p))->postJson("/rounds/$id/answers", ['text' => "plain words from $p"])->assertCreated();
    }
    ai_ready('ann');
    $this->withHeaders(as_player('ann'))->postJson("/rounds/$id/answers", ['text' => 'the machine writes this', 'ai' => true])->assertCreated();
    $this->withHeaders(as_player('ann'))->postJson("/rounds/$id/voting")->assertOk();
    $s = slots_by_author($id);
    $this->withHeaders(as_player('ann'))->postJson("/rounds/$id/guesses", ['slot' => $s['AI']])->assertOk();
    expect($this->withHeaders(as_player('bob'))->postJson("/rounds/$id/guesses", ['slot' => $s['ann']])->json('closed'))->toBeTrue();
    // The orphan never opened its vote: it never closes and never counts in the statistics.
    expect(Round::find($orphan)->isClosed())->toBeFalse()
        ->and(\Illuminate\Support\Facades\DB::table('round_stats')->pluck('round_id')->all())->toBe([$id]);
});
