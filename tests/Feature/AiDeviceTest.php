<?php

use App\Events\GuessMade;
use App\Events\RoundClosed;
use App\Models\Room;
use App\Models\Round;
use Illuminate\Support\Facades\Event;

// The AI's answer comes from one chosen device, once per round, and the job moves on when that device drops out.
// as_player() is in RoundTest.php.

const AI_TEXT = 'a line only the model could write';

beforeEach(function () {
    Event::fake([GuessMade::class, RoundClosed::class]);
    Room::create(['name' => 'KX7Q', 'slug' => 'kx7q', 'code' => 'KX7Q']);
});

function ai_round(mixed $test, ?string $device = 'ann', string $ruleset = 'auto'): int
{
    return $test->withHeaders(as_player('host'))->postJson('/rooms/KX7Q/rounds', [
        'question' => 'what do you never throw away', 'ruleset' => $ruleset, 'players' => ['host', 'ann', 'bob'], 'ai_device' => $device,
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
    // A named device that is not in the round is not taken.
    expect(Round::find(ai_round($this, 'eve'))->ai_device)->toBeNull();
});

test('without a chosen device the first one that asks gets the job', function () {
    $id = ai_round($this, null);
    $this->withHeaders(as_player('bob'))->postJson("/rounds/$id/ai")->assertExactJson(['yours' => true]);
    $this->withHeaders(as_player('ann'))->postJson("/rounds/$id/ai")->assertExactJson(['yours' => false]);
    $this->withHeaders(as_player('bob'))->postJson("/rounds/$id/ai")->assertExactJson(['yours' => true]);
    send_ai($this, $id, 'ann')->assertForbidden();
    send_ai($this, $id, 'bob')->assertCreated();
});

test('handover: the job moves when the chosen device is gone, and the old one is refused', function () {
    $id = ai_round($this);
    // Saying that a device left does not move the job: only its silence does.
    $this->withHeaders(as_player('bob'))->postJson("/rounds/$id/absent", ['player_id' => 'ann'])->assertOk();
    $this->withHeaders(as_player('bob'))->postJson("/rounds/$id/ai")->assertExactJson(['yours' => false]);

    $this->travel(Round::AI_GONE_SECONDS + 1)->seconds();
    $this->withHeaders(as_player('bob'))->getJson('/rooms/KX7Q/round')->assertJsonPath('round.ai_free', true)->assertJsonPath('round.ai_device', 'ann');
    $this->withHeaders(as_player('bob'))->postJson("/rounds/$id/ai")->assertExactJson(['yours' => true]);
    $this->withHeaders(as_player('host'))->postJson("/rounds/$id/ai")->assertExactJson(['yours' => false]);

    // The old device comes back with its finished text: too late, the job is not its own any more.
    send_ai($this, $id, 'ann')->assertForbidden();
    send_ai($this, $id, 'bob')->assertCreated();
    expect(Round::find($id)->answers()->where('author_id', 'AI')->count())->toBe(1);
});

test('a device that keeps asking for the round keeps the job, up to its time to write', function () {
    $id = ai_round($this);
    foreach (range(1, 5) as $i) {
        $this->travel(8)->seconds();
        $this->withHeaders(as_player('ann'))->getJson('/rooms/KX7Q/round')->assertOk();
        $this->withHeaders(as_player('bob'))->postJson("/rounds/$id/ai")->assertExactJson(['yours' => false]);
    }
    $this->travel(6)->seconds();   // 46 s: alive, but it never wrote
    $this->withHeaders(as_player('ann'))->getJson('/rooms/KX7Q/round')->assertOk();
    $this->withHeaders(as_player('bob'))->postJson("/rounds/$id/ai")->assertExactJson(['yours' => true]);
    send_ai($this, $id, 'bob')->assertCreated();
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
