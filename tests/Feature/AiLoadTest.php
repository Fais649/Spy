<?php

use App\Http\Controllers\AiLoadController;
use App\Models\Room;
use Illuminate\Log\LogManager;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\RateLimiter;

// How loading the AI went, as log lines. as_player() is in RoundTest.php.

beforeEach(function () {
    Room::create(['name' => 'KX7Q', 'slug' => 'kx7q', 'code' => 'KX7Q']);
    RateLimiter::clear(md5('ai-load'.'ai-load|127.0.0.1'));
    $this->lines = [];
    Log::shouldReceive('channel')->with('ai_load')->andReturnSelf();
    Log::shouldReceive('notice')->andReturnUsing(function (string $line) {
        $this->lines[] = $line;
    });
});

function report_load(mixed $test, array $data = [], ?string $player = 'ann')
{
    return $test->withHeaders($player === null ? [] : as_player($player))->postJson('/rooms/KX7Q/ai-load',
        ['event' => 'started', 'device' => 'computer', 'webgpu' => true, 'model' => 'smollm2-360m-instruct', ...$data]);
}

test('each event is one log line without names, ids or addresses', function () {
    report_load($this, ['seconds' => 0])->assertNoContent();
    report_load($this, ['event' => 'ready', 'seconds' => 83, 'name' => 'Ann'])->assertNoContent();
    report_load($this, ['event' => 'failed', 'webgpu' => false, 'seconds' => 12, 'reason' => "no \"memory\" at https://spy.punk.systems/models/x?u=1\nfrom 10.0.0.5 ".str_repeat('x', 200)])->assertNoContent();
    report_load($this, ['event' => 'start_waiting', 'device' => 'phone', 'webgpu' => false, 'reason' => 'ai_loading'])->assertNoContent();
    expect($this->lines)->toHaveCount(4)
        ->and($this->lines[0])->toBe('ai-load event=started room=KX7Q device=computer webgpu=yes model=smollm2-360m-instruct seconds=0')
        ->and($this->lines[1])->toBe('ai-load event=ready room=KX7Q device=computer webgpu=yes model=smollm2-360m-instruct seconds=83')
        ->and($this->lines[2])->toStartWith('ai-load event=failed room=KX7Q device=computer webgpu=no model=smollm2-360m-instruct seconds=12 reason="no memory at [url] from [ip] xxx')
        ->and($this->lines[3])->toBe('ai-load event=start_waiting room=KX7Q device=phone webgpu=no model=smollm2-360m-instruct reason=ai_loading');
    foreach ($this->lines as $line) {
        expect($line)->not->toContain('ann')->not->toContain('Ann')->not->toContain("\n")->not->toContain('127.0.0.1');
    }
    expect(strlen(AiLoadController::short(str_repeat('y', 500))))->toBe(120);
});

test('unknown values, strangers and unknown rooms write nothing', function () {
    report_load($this, ['event' => 'hello'])->assertStatus(422);
    report_load($this, ['model' => "x\nevent=ready"])->assertStatus(422);
    report_load($this, ['event' => 'start_waiting', 'reason' => 'waiting for Ann'])->assertStatus(422);
    $this->withHeaders(as_player('ann'))->postJson('/rooms/ZZZZ/ai-load', [])->assertNotFound();
    $this->flushHeaders();
    report_load($this, [], null)->assertUnauthorized();
    expect($this->lines)->toBe([]);
});

test('a flood is braked', function () {
    for ($i = 0; $i < 30; $i++) {
        report_load($this)->assertNoContent();
    }
    report_load($this)->assertStatus(429);
    expect($this->lines)->toHaveCount(30);
});

test('the lines reach the output of the container whatever the log settings are, and nothing else does', function () {
    $file = tempnam(sys_get_temp_dir(), 'ai');
    config(['logging.default' => 'single', 'logging.channels.single' => ['driver' => 'single', 'path' => $file.'.log', 'level' => 'warning'],
        'logging.channels.ai_load_output.handler_with.stream' => $file]);
    Log::swap(new LogManager(app()));
    report_load($this, ['event' => 'ready', 'seconds' => 40])->assertNoContent();
    Log::error('SQL error', ['text' => 'an answer of a player']);
    expect(file_get_contents($file))->toContain('ai-load event=ready room=KX7Q')->not->toContain('SQL')->and(substr_count(file_get_contents($file), "\n"))->toBe(1);
    array_map(unlink(...), [$file, $file.'.log']);
});
