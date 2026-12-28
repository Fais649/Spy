<?php

use App\Events\GuessMade;
use App\Events\RoundClosed;
use App\Game\Guest;
use App\Models\Room;
use App\Models\Round;
use Illuminate\Support\Facades\Event;

function as_player(string $id): array
{
    return ['X-Guest-ID' => $id, 'X-Guest-Sig' => Guest::sign($id), 'Accept' => 'application/json'];
}

/** Author id => slot (place in the round's order), read from the database as only the server knows it. */
function slots_by_author(int $roundId): array
{
    $round = Round::find($roundId);
    $authors = $round->answers()->pluck('author_id', 'id')->all();
    $slots = [];
    foreach ($round->answer_order as $slot => $answerId) {
        $slots[$authors[$answerId]] = $slot;
    }

    return $slots;
}

/** A round asked by `ask` with answers from the others and the AI; returns [round id, slots by author]. */
function round_with(string $ruleset, array $players, mixed $test): array
{
    $room = Room::firstOrCreate(['code' => 'KX7Q'], ['name' => 'KX7Q', 'slug' => 'kx7q']);
    $r = $test->withHeaders(as_player('ask'))->postJson('/rooms/KX7Q/rounds', ['question' => 'what do you secretly judge people for', 'ruleset' => $ruleset, 'players' => $players])->assertCreated();
    $id = $r->json('round_id');
    foreach (array_diff($players, ['ask']) as $p) {
        $test->withHeaders(as_player($p))->postJson("/rounds/$id/answers", ['text' => "answer from $p here now"])->assertCreated()->assertExactJson(['ok' => true]);
    }
    ai_ready(array_values(array_diff($players, ['ask']))[0]);
    $test->withHeaders(as_player(array_values(array_diff($players, ['ask']))[0]))->postJson("/rounds/$id/answers", ['text' => 'the stand-in ai answer', 'ai' => true])->assertCreated();
    $test->withHeaders(as_player('ask'))->postJson("/rounds/$id/voting")->assertOk();

    return [$id, slots_by_author($id), $r->json()];
}

beforeEach(fn () => Event::fake([GuessMade::class, RoundClosed::class]));

test('requests without a signed player id are refused', function () {
    Room::create(['name' => 'KX7Q', 'slug' => 'kx7q', 'code' => 'KX7Q']);
    $this->postJson('/rooms/KX7Q/rounds', ['question' => 'q', 'ruleset' => 'one', 'players' => ['x']], ['X-Guest-ID' => 'ask', 'X-Guest-Sig' => 'nope'])->assertUnauthorized();
});

test('one guesses: the asker guesses and the round closes with the points', function () {
    [$id, $a] = round_with('one', ['ask', 'ann', 'bob'], $this);
    $this->withHeaders(as_player('ann'))->postJson("/rounds/$id/guesses", ['slot' => $a['AI']])->assertForbidden();
    $res = $this->withHeaders(as_player('ask'))->postJson("/rounds/$id/guesses", ['slot' => $a['AI']])->assertOk();
    expect($res->json('closed'))->toBeTrue();
    expect($res->json('result.points'))->toBe(['ask' => 1]);
    expect($res->json('result.found'))->toBe(1);
    Event::assertDispatched(RoundClosed::class);
});

test('everyone guesses: nobody can pick their own answer', function () {
    [$id, $a] = round_with('all', ['ask', 'ann', 'bob'], $this);
    $this->withHeaders(as_player('ann'))->postJson("/rounds/$id/guesses", ['slot' => $a['ann']])
        ->assertStatus(422)->assertJson(['error' => 'own_answer']);
});

test('everyone guesses: guesses stay hidden until all have guessed', function () {
    [$id, $a] = round_with('all', ['ask', 'ann', 'bob'], $this);
    $first = $this->withHeaders(as_player('ann'))->postJson("/rounds/$id/guesses", ['slot' => $a['bob']])->assertOk();
    expect($first->json())->not->toHaveKey('result')->and($first->json('voted'))->toBe(['ann']);
    expect(json_encode($first->json()))->not->toContain('answer_id')->not->toContain('author');
    Event::assertDispatched(GuessMade::class, fn ($e) => $e->broadcastWith() === ['round_id' => $id, 'voter_id' => 'ann']);
    $peek = $this->withHeaders(as_player('bob'))->getJson("/rounds/$id")->assertOk();
    expect($peek->json('closed'))->toBeFalse()->and($peek->json())->not->toHaveKey('result');
    Event::assertNotDispatched(RoundClosed::class);

    $this->withHeaders(as_player('ask'))->postJson("/rounds/$id/guesses", ['slot' => $a['AI']]);
    $last = $this->withHeaders(as_player('bob'))->postJson("/rounds/$id/guesses", ['slot' => $a['AI']])->assertOk();
    expect($last->json('closed'))->toBeTrue();
    expect($last->json('result.points'))->toBe(['bob' => 2, 'ask' => 1]);
    expect($last->json('result.found'))->toBe(2);
    expect($last->json('result.guesses'))->toHaveCount(3);
});

test('everyone guesses: when time is up the round closes with the guesses so far', function () {
    [$id, $a] = round_with('all', ['ask', 'ann', 'bob'], $this);
    $this->withHeaders(as_player('ann'))->postJson("/rounds/$id/guesses", ['slot' => $a['AI']]);
    $this->travel(46)->seconds();
    $res = $this->withHeaders(as_player('bob'))->getJson("/rounds/$id")->assertOk();
    expect($res->json('closed'))->toBeTrue()->and($res->json('result.points'))->toBe(['ann' => 1]);
    $this->withHeaders(as_player('bob'))->postJson("/rounds/$id/guesses", ['slot' => $a['AI']])->assertStatus(409);
});

test('everyone guesses: a player who leaves no longer counts as missing and their guess stays', function () {
    [$id, $a] = round_with('all', ['ask', 'ann', 'bob', 'cat'], $this);
    $this->withHeaders(as_player('cat'))->postJson("/rounds/$id/guesses", ['slot' => $a['ann']]);
    $this->withHeaders(as_player('ann'))->postJson("/rounds/$id/guesses", ['slot' => $a['AI']]);
    $this->withHeaders(as_player('ask'))->postJson("/rounds/$id/absent", ['player_id' => 'cat'])->assertJson(['closed' => false]);
    $this->withHeaders(as_player('ask'))->postJson("/rounds/$id/guesses", ['slot' => $a['AI']]);
    $res = $this->withHeaders(as_player('ann'))->postJson("/rounds/$id/absent", ['player_id' => 'bob'])->assertOk();
    expect($res->json('closed'))->toBeTrue();
    expect($res->json('result.points'))->toBe(['ann' => 2, 'ask' => 1]);
});

test('everyone guesses falls back to one guesses with two players', function () {
    [$id, $a, $created] = round_with('all', ['ask', 'ann'], $this);
    expect($created)->toMatchArray(['ruleset' => 'one', 'fell_back' => true]);
    expect(Round::find($id)->voters)->toBe(['ask']);
});

test('the asker does not answer and nobody answers twice', function () {
    [$id] = round_with('one', ['ask', 'ann'], $this);
    $this->withHeaders(as_player('ann'))->postJson("/rounds/$id/answers", ['text' => 'again'])->assertStatus(409);
});

test('the room tells its open round to a device that missed it, without saying whose answer is whose', function () {
    Room::create(['name' => 'KX7Q', 'slug' => 'kx7q', 'code' => 'KX7Q']);
    $this->withHeaders(as_player('ann'))->getJson('/rooms/KX7Q/round')->assertOk()->assertExactJson(['round' => null]);
    $id = $this->withHeaders(as_player('ask'))->postJson('/rooms/KX7Q/rounds', ['question' => 'what do you secretly judge people for', 'ruleset' => 'one', 'players' => ['ask', 'ann', 'bob']])->json('round_id');
    ai_ready('bob');
    $this->withHeaders(as_player('bob'))->postJson("/rounds/$id/answers", ['text' => 'the stand-in ai answer', 'ai' => true]);
    $this->withHeaders(as_player('ann'))->postJson("/rounds/$id/answers", ['text' => 'people who clap when planes land']);

    $r = $this->withHeaders(as_player('ann'))->getJson('/rooms/KX7Q/round')->assertOk()->json('round');
    expect($r['round_id'])->toBe($id)->and($r['question'])->toBe('what do you secretly judge people for')->and($r['asker_id'])->toBe('ask');
    // Before the reveal: who has answered (sorted, not in the order of the answers) and only my own text.
    expect($r['answered'])->toBe(['AI', 'ann'])->and($r['answers'])->toBe([])->and($r['locked'])->toBeFalse();
    expect($r['mine_text'])->toBe('people who clap when planes land')->and($r['voting'])->toBeFalse();
    expect($r['answer_seconds_left'])->toBeGreaterThan(50);
    expect(json_encode($r))->not->toContain('stand-in')->not->toContain('author');
    expect($this->withHeaders(as_player('bob'))->getJson('/rooms/KX7Q/round')->json('round.mine_text'))->toBeNull();

    // From the reveal on: slots with texts, no ids, no authors.
    $this->withHeaders(as_player('ask'))->postJson("/rounds/$id/reveal")->assertOk();
    $r = $this->withHeaders(as_player('ann'))->getJson('/rooms/KX7Q/round')->json('round');
    expect($r['locked'])->toBeTrue()->and(array_column($r['answers'], 'slot'))->toBe([0, 1]);
    expect($r['answers'][$r['mine']]['text'])->toBe('people who clap when planes land');
    expect(json_encode($r['answers']))->not->toContain('author')->not->toContain('"id"');
    $this->withHeaders(as_player('ann'))->postJson("/rounds/$id/answers", ['text' => 'too late'])->assertStatus(409);
});

test('the game calls work without a session or CSRF token (signed player headers only)', function () {
    Room::create(['name' => 'KX7Q', 'slug' => 'kx7q', 'code' => 'KX7Q']);
    $this->withHeaders(as_player('ask'))->postJson('/rooms/KX7Q/rounds', ['question' => 'a question with enough words in it', 'ruleset' => 'one', 'players' => ['ask', 'ann']])->assertCreated();
    expect(app('session.store')->isStarted())->toBeFalse();
});
