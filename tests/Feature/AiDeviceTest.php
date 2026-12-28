<?php

use App\Events\GuessMade;
use App\Events\RoundClosed;
use App\Game\AiDevices;
use App\Models\Room;
use App\Models\Round;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;

// The AI's answer comes from one chosen device, once per round, and the job moves on when that device drops out.
// as_player() is in RoundTest.php.

const AI_TEXT = 'a line only the model could write';

beforeEach(function () {
    Event::fake([GuessMade::class, RoundClosed::class]);
    Room::create(['name' => 'KX7Q', 'slug' => 'kx7q', 'code' => 'KX7Q']);
});

/** What the page of a player says about the AI on its device. */
function ai_report(mixed $test, string $player, array $data = [])
{
    return $test->withHeaders(as_player($player))->postJson('/rooms/KX7Q/ai', ['page' => "page-$player", 'can' => 'webgpu', 'state' => 'ready', 'model' => 'm', ...$data]);
}

/** A round in a room where only this device can run the AI (the server chooses it; null: no device can). */
function ai_round(mixed $test, ?string $device = 'ann', string $ruleset = 'auto'): int
{
    if ($device !== null) {
        ai_report($test, $device)->assertOk();
    }

    return $test->withHeaders(as_player('host'))->postJson('/rooms/KX7Q/rounds', [
        'question' => 'what do you never throw away', 'ruleset' => $ruleset, 'players' => ['host', 'ann', 'bob'],
    ])->assertCreated()->json('round_id');
}

function send_ai(mixed $test, int $id, string $player)
{
    return $test->withHeaders(as_player($player))->postJson("/rounds/$id/answers", ['text' => AI_TEXT, 'ai' => true]);
}

test('only the chosen device may send the answer of the AI, and only once', function (string $ruleset) {
    $id = ai_round($this, 'ann', $ruleset);
    send_ai($this, $id, 'bob')->assertForbidden();
    send_ai($this, $id, 'host')->assertForbidden();
    expect(Round::find($id)->hasAiAnswer())->toBeFalse();

    send_ai($this, $id, 'ann')->assertCreated()->assertExactJson(['ok' => true]);
    send_ai($this, $id, 'ann')->assertStatus(409);
    send_ai($this, $id, 'bob')->assertStatus(409);
    expect(Round::find($id)->answers()->where('author_id', 'AI')->count())->toBe(1);
})->with(['one', 'all', 'auto']);

test('the chosen device still answers as a player too', function () {
    $id = ai_round($this);
    send_ai($this, $id, 'ann')->assertCreated();
    $this->withHeaders(as_player('ann'))->postJson("/rounds/$id/answers", ['text' => 'my own words'])->assertCreated();
    $this->withHeaders(as_player('ann'))->postJson("/rounds/$id/answers", ['text' => 'my own words'])->assertStatus(409);
    expect(Round::find($id)->answers()->count())->toBe(2);
});

test('nobody outside the round gets the job, also when it is free', function () {
    $id = ai_round($this, null);
    $this->withHeaders(as_player('eve'))->postJson("/rounds/$id/ai")->assertOk()->assertExactJson(['yours' => false]);
    send_ai($this, $id, 'eve')->assertForbidden();
    // Whose player is not in the round does not write its answer.
    expect(Round::find(ai_round($this, 'eve'))->ai_device)->toBeNull();
});

test('without a chosen device nobody gets the job by asking, only by being chosen', function () {
    $id = ai_round($this, null);
    $this->withHeaders(as_player('bob'))->postJson("/rounds/$id/ai")->assertExactJson(['yours' => false]);
    send_ai($this, $id, 'bob')->assertForbidden();
    // A device that can run the AI turns up during the round.
    ai_report($this, 'bob')->assertJsonPath('yours', true);
    ai_report($this, 'ann')->assertJsonPath('yours', false)->assertJsonPath('device', 'bob');
    $this->withHeaders(as_player('ann'))->postJson("/rounds/$id/ai")->assertExactJson(['yours' => false]);
    send_ai($this, $id, 'ann')->assertForbidden();
    send_ai($this, $id, 'bob')->assertCreated();
});

test('handover: the job moves when the chosen device is gone, and the old one is refused', function () {
    $id = ai_round($this);
    ai_report($this, 'bob', ['state' => 'idle'])->assertJsonPath('yours', false);
    // Saying that a device left does not move the job: only its silence does.
    $this->withHeaders(as_player('bob'))->postJson("/rounds/$id/absent", ['player_id' => 'ann'])->assertOk();
    $this->withHeaders(as_player('bob'))->postJson("/rounds/$id/ai")->assertExactJson(['yours' => false]);

    $this->travel(AiDevices::GONE_SECONDS + 1)->seconds();
    ai_report($this, 'bob', ['state' => 'idle'])->assertJsonPath('yours', true)->assertJsonPath('before', 'ann')->assertJsonPath('why', 'gone');
    $this->withHeaders(as_player('bob'))->getJson('/rooms/KX7Q/round')->assertJsonPath('round.ai_device', 'bob');
    $this->withHeaders(as_player('bob'))->postJson("/rounds/$id/ai")->assertExactJson(['yours' => true]);
    $this->withHeaders(as_player('host'))->postJson("/rounds/$id/ai")->assertExactJson(['yours' => false]);

    // The old device comes back with its finished text: too late, the job is not its own any more.
    send_ai($this, $id, 'ann')->assertForbidden();
    send_ai($this, $id, 'bob')->assertCreated();
    expect(Round::find($id)->answers()->where('author_id', 'AI')->count())->toBe(1);
});

test('a slow device that is alive keeps the job, however long it takes', function () {
    $id = ai_round($this);
    foreach (range(1, 15) as $i) {
        $this->travel(8)->seconds();
        $this->withHeaders(as_player('ann'))->getJson('/rooms/KX7Q/round')->assertOk();
        ai_report($this, 'bob')->assertJsonPath('device', 'ann');
        $this->withHeaders(as_player('bob'))->postJson("/rounds/$id/ai")->assertExactJson(['yours' => false]);
    }
    send_ai($this, $id, 'bob')->assertForbidden();
    send_ai($this, $id, 'ann')->assertCreated();
});

test('a slow device whose job nobody took over may still answer', function () {
    $id = ai_round($this);
    $this->travel(80)->seconds();
    send_ai($this, $id, 'ann')->assertCreated();
});

test('a room where the chosen device never answers plays on without the AI', function () {
    $id = ai_round($this);
    foreach (['host', 'ann', 'bob'] as $p) {
        $this->withHeaders(as_player($p))->postJson("/rounds/$id/answers", ['text' => "words of $p"])->assertCreated();
    }
    $this->travel(91)->seconds();
    $this->withHeaders(as_player('host'))->postJson("/rounds/$id/voting")->assertOk()->assertJsonCount(3, 'answers')->assertJsonPath('ai_free', false);
    send_ai($this, $id, 'ann')->assertStatus(409);
    $this->withHeaders(as_player('bob'))->postJson("/rounds/$id/ai")->assertExactJson(['yours' => false]);
    $this->travel(46)->seconds();
    $res = $this->withHeaders(as_player('bob'))->getJson("/rounds/$id")->assertOk()->assertJsonPath('closed', true);
    expect($res->json('result.ai_answer_id'))->toBeNull()->and($res->json('result.answers'))->toHaveCount(3);
});

test('no reply before the reveal carries the text of the AI, also not to the device that wrote it', function () {
    $id = ai_round($this);
    $replies = [send_ai($this, $id, 'ann')->getContent()];
    foreach (['ann', 'bob', 'host'] as $p) {
        $h = $this->withHeaders(as_player($p));
        $replies[] = $h->getJson('/rooms/KX7Q/round')->getContent();
        $replies[] = $h->getJson("/rounds/$id")->getContent();
        $replies[] = $h->postJson("/rounds/$id/ai")->getContent();
        $replies[] = $h->postJson("/rounds/$id/absent", ['player_id' => 'nobody'])->getContent();
        $replies[] = send_ai($this, $id, $p)->getContent();
    }
    expect(implode("\n", $replies))->not->toContain(AI_TEXT);
    // From the reveal on it is one of the anonymous answers.
    $this->withHeaders(as_player('ann'))->postJson("/rounds/$id/reveal")->assertJsonPath('answers.0.text', AI_TEXT)->assertDontSee('author');
});

// ---------- which device gets the job ----------

test('one device per room: the first that can, WebGPU before a computer without it, never a phone', function () {
    ai_report($this, 'phone', ['can' => 'none', 'state' => 'idle'])->assertJsonPath('device', null)->assertJsonPath('state', 'none');
    ai_report($this, 'old', ['can' => 'wasm', 'state' => 'idle'])->assertJsonPath('yours', true)->assertJsonPath('state', 'loading');
    // It keeps the job although a better device comes later.
    ai_report($this, 'ann', ['state' => 'idle'])->assertJsonPath('device', 'old')->assertJsonPath('yours', false);
    ai_report($this, 'bob', ['state' => 'idle'])->assertJsonPath('device', 'old');
    ai_report($this, 'old', ['can' => 'wasm', 'state' => 'failed'])->assertJsonPath('device', 'ann')->assertJsonPath('before', 'old')->assertJsonPath('why', 'failed');
});

test('everybody hears how far the device is', function () {
    ai_report($this, 'ann', ['state' => 'loading', 'percent' => 42, 'seconds_left' => 60, 'bytes' => 9]);
    ai_report($this, 'phone', ['can' => 'none', 'state' => 'idle'])->assertExactJson([
        'device' => 'ann', 'state' => 'loading', 'percent' => 42, 'seconds_left' => 60, 'model' => 'm', 'before' => null, 'why' => null, 'try' => 0, 'yours' => false,
    ]);
    ai_report($this, 'ann', ['state' => 'starting']);
    ai_report($this, 'phone', ['can' => 'none', 'state' => 'idle'])->assertJsonPath('state', 'starting')->assertJsonPath('percent', null);
});

test('everybody hears which model the device uses, also after it takes the small one or another device takes over', function () {
    ai_report($this, 'ann', ['state' => 'starting', 'model' => 'gemma-3-1b-it']);
    ai_report($this, 'bob', ['can' => 'wasm', 'state' => 'idle'])->assertJsonPath('device', 'ann')->assertJsonPath('model', 'gemma-3-1b-it');
    // The large one does not start: the same device goes on with the small one and keeps the job.
    ai_report($this, 'ann', ['state' => 'loading', 'model' => 'smollm2-360m-instruct', 'percent' => 3])->assertJsonPath('yours', true);
    ai_report($this, 'bob', ['can' => 'wasm', 'state' => 'idle'])->assertJsonPath('device', 'ann')->assertJsonPath('model', 'smollm2-360m-instruct');
    ai_report($this, 'ann', ['state' => 'ready', 'model' => 'gemma-3-1b-it']);
    ai_report($this, 'ann', ['state' => 'failed', 'model' => 'gemma-3-1b-it'])->assertJsonPath('device', 'bob')->assertJsonPath('model', 'm');
});

test('a request cannot name a device: ai_device of older pages and of hand-made requests is not read', function () {
    ai_report($this, 'ann');
    $id = $this->withHeaders(as_player('host'))->postJson('/rooms/KX7Q/rounds', ['ruleset' => 'auto', 'players' => ['host', 'ann', 'bob'], 'ai_device' => 'host'])
        ->assertCreated()->assertJsonPath('ai_device', 'ann')->json('round_id');
    send_ai($this, $id, 'host')->assertForbidden();
});

test('a device that leaves gives the job up at once, one that reloads keeps it', function () {
    ai_report($this, 'ann');
    ai_report($this, 'bob', ['state' => 'idle']);
    ai_report($this, 'ann', ['closing' => true]);
    ai_report($this, 'bob', ['state' => 'idle'])->assertJsonPath('device', 'ann');
    ai_report($this, 'ann', ['page' => 'after-reload', 'state' => 'idle'])->assertJsonPath('yours', true);
    $this->withHeaders(as_player('ann'))->deleteJson('/rooms/KX7Q/seat')->assertOk();
    ai_report($this, 'bob', ['state' => 'idle'])->assertJsonPath('yours', true)->assertJsonPath('why', 'gone');
});

test('two open pages of the same player: only the first has the job, the second takes over when it falls silent', function () {
    ai_report($this, 'ann', ['page' => 'one'])->assertJsonPath('yours', true);
    ai_report($this, 'ann', ['page' => 'two', 'state' => 'idle'])->assertJsonPath('yours', false)->assertJsonPath('state', 'ready');
    $this->travel(AiDevices::GONE_SECONDS + 1)->seconds();
    ai_report($this, 'ann', ['page' => 'two', 'state' => 'idle'])->assertJsonPath('yours', true);
});

test('a silent device that is still connected keeps the job until it must be asleep', function () {
    ai_report($this, 'ann');
    connected(['ann', 'bob']);
    $this->travel(AiDevices::ASLEEP_SECONDS - 5)->seconds();
    ai_report($this, 'bob', ['state' => 'idle'])->assertJsonPath('device', 'ann');
    $this->travel(10)->seconds();
    ai_report($this, 'bob', ['state' => 'idle'])->assertJsonPath('device', 'bob');
});

test('slow loading keeps the job, loading without any progress loses it', function () {
    foreach (range(1, 40) as $i) {   // 10 minutes, a little more each time
        ai_report($this, 'ann', ['state' => 'loading', 'percent' => 3, 'bytes' => $i])->assertJsonPath('yours', true);
        ai_report($this, 'bob', ['state' => 'idle'])->assertJsonPath('device', 'ann');
        $this->travel(15)->seconds();
    }
    foreach (range(1, 9) as $i) {    // alive, but nothing arrives any more
        $last = ai_report($this, 'ann', ['state' => 'loading', 'percent' => 3, 'bytes' => 40]);
        $other = ai_report($this, 'bob', ['state' => 'idle']);
        $this->travel(15)->seconds();
    }
    $last->assertJsonPath('yours', false);
    $other->assertJsonPath('yours', true)->assertJsonPath('before', 'ann')->assertJsonPath('why', 'failed');
});

test('when every device has failed the room hears it, and "Try again" lets them try once more', function () {
    ai_report($this, 'ann', ['state' => 'failed']);
    ai_report($this, 'phone', ['can' => 'none', 'state' => 'idle'])->assertJsonPath('state', 'failed')->assertJsonPath('device', null);
    ai_report($this, 'phone', ['can' => 'none', 'state' => 'idle', 'retry' => true])->assertJsonPath('device', 'ann')->assertJsonPath('state', 'loading')->assertJsonPath('try', 1);
    // Its page has not heard yet that it may try again: the old failure does not count.
    ai_report($this, 'ann', ['state' => 'failed', 'try' => 0])->assertJsonPath('yours', true);
    ai_report($this, 'ann', ['state' => 'failed', 'try' => 1])->assertJsonPath('state', 'failed');
});

test('a device that wrote answers before and then fails is not taken for ready', function () {
    send_ai($this, ai_round($this), 'ann')->assertCreated();
    ai_report($this, 'ann', ['state' => 'failed'])->assertJsonPath('state', 'failed')->assertJsonPath('device', null);
    expect(Round::find(ai_round($this, null))->ai_device)->toBeNull();
});

test('"Try again" changes nothing while a device has the job', function () {
    ai_report($this, 'ann', ['state' => 'loading']);
    ai_report($this, 'bob', ['state' => 'idle', 'retry' => true])->assertJsonPath('device', 'ann')->assertJsonPath('try', 0);
});

test('a game from before the update: the accepted device writes on, in the open round and in the next ones', function () {
    $room = Room::first();
    $open = fn (?string $device) => Round::create(['room_id' => $room->id, 'asker_id' => '', 'question' => 'q', 'ruleset' => 'auto', 'voters' => ['host', 'ann', 'bob'],
        'game' => 0, 'players' => ['host', 'ann', 'bob'], 'ai_device' => $device, 'ai_claimed_at' => now(), 'ai_seen_at' => now()])->id;
    $id = $open('ann');
    send_ai($this, $id, 'bob')->assertForbidden();
    send_ai($this, $id, 'ann')->assertCreated();
    expect(Round::find(ai_round($this, null))->ai_device)->toBe('ann');
    // A reloaded page of somebody else does not take the job away.
    ai_report($this, 'bob', ['state' => 'idle'])->assertJsonPath('device', 'ann')->assertJsonPath('state', 'ready');
    connected([]);   // right after a restart of the server: nobody is connected yet
    ai_report($this, 'bob', ['state' => 'idle'])->assertForbidden();
    connected(['host', 'bob']);
    ai_report($this, 'bob', ['state' => 'idle'])->assertJsonPath('device', 'ann');
    $this->travel(AiDevices::GONE_SECONDS + 1)->seconds();
    ai_report($this, 'bob', ['state' => 'idle'])->assertJsonPath('yours', true);
});

test('strangers and odd values change nothing', function () {
    connected(['ann']);
    ai_report($this, 'eve')->assertForbidden();
    ai_report($this, 'ann', ['can' => 'magic'])->assertStatus(422);
    ai_report($this, 'ann', ['state' => 'king'])->assertStatus(422);
    ai_report($this, 'ann', ['percent' => 101])->assertStatus(422);
    $this->flushHeaders()->postJson('/rooms/KX7Q/ai', ['page' => 'p'])->assertUnauthorized();
    expect(DB::table('ai_devices')->count())->toBe(0);
});

// The two holes found in the review of the cards (tests/Review on review/cards-server, finding 10).

test('S6 who opens the round cannot name their own device and send the answer of the AI', function () {
    $id = $this->withHeaders(as_player('ann'))->postJson('/rooms/KX7Q/rounds', ['question' => 'why', 'ruleset' => 'all', 'players' => ['ann', 'bob', 'cat'], 'ai_device' => 'ann'])->json('round_id');
    send_ai($this, $id, 'ann')->assertForbidden();
});

test('S7 while the chosen device is alive nobody else can send the answer of the AI', function () {
    $id = ai_round($this, 'bob');
    for ($s = 0; $s < 60; $s += 2) {
        $this->travel(2)->seconds();
        $this->withHeaders(as_player('bob'))->getJson("/rounds/$id")->assertOk();
    }
    ai_report($this, 'ann')->assertJsonPath('yours', false);
    send_ai($this, $id, 'ann')->assertForbidden();
});

test('a new room starts with "Nobody asks", a room from before keeps its mode, and a room keeps what it plays', function () {
    $mode = fn (string $code) => $this->get("/rooms/$code")->viewData('page')['props']['ruleset'];
    $this->post('/rooms')->assertRedirect();
    $new = Room::latest('id')->first();
    expect($mode($new->code))->toBe('auto')->and($mode('KX7Q'))->toBe('one');
    $this->withHeaders(as_player('ann'))->postJson("/rooms/{$new->code}/rounds", ['question' => 'why', 'ruleset' => 'all', 'players' => ['ann', 'bob', 'cat']])->assertCreated();
    expect($mode($new->code))->toBe('all');
});
