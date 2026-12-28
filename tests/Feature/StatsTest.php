<?php

use App\Events\GuessMade;
use App\Events\RoundClosed;
use App\Game\Questions;
use App\Game\RoundStats;
use App\Http\Controllers\StatsController;
use App\Models\Room;
use App\Models\Round;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;

// Analytics: one row per finished round, counted on the server; the /stats page behind its own password.
// as_player()/slots_by_author() come from RoundTest.php, auto_room() from NoAskerTest.php.

beforeEach(function () {
    Event::fake([GuessMade::class, RoundClosed::class]);
    config(['spy.stats_password_hash' => Hash::make('right horse'), 'spy.test_token_hash' => hash('sha256', 'agent-token')]);
    RateLimiter::clear('stats-login');
});

/** A finished 'auto' round: everyone answers, the AI too (with model and source), then each votes as told. */
function stats_round(array $votes, array $headers = [], string $model = 'SmolLM2-360M', string $source = 'model'): Round
{
    auto_room();
    test()->flushHeaders();   // withHeaders() sticks between requests: start every round clean
    $players = array_keys($votes);
    $h = fn ($p) => [...as_player($p), ...$headers];
    $id = test()->withHeaders($h($players[0]))->postJson('/rooms/QW3E/rounds', ['ruleset' => 'auto', 'players' => $players])->json('round_id');
    foreach ($players as $p) {
        test()->withHeaders($h($p))->postJson("/rounds/$id/answers", ['text' => "my own answer, $p"])->assertCreated();
    }
    ai_ready($players[0]);
    test()->withHeaders($h($players[0]))->postJson("/rounds/$id/answers", ['text' => 'cold toast <b>and</b> regret', 'ai' => true, 'model' => $model, 'source' => $source])->assertCreated();
    test()->withHeaders($h($players[0]))->postJson("/rounds/$id/voting")->assertOk();
    $s = slots_by_author($id);
    foreach ($votes as $p => $pick) {
        test()->withHeaders($h($p))->postJson("/rounds/$id/guesses", ['slot' => $s[$pick]])->assertOk();
    }

    return Round::find($id);
}

test('a finished round is stored once, with the counts made on the server and no names', function () {
    $round = stats_round(['ann' => 'AI', 'bob' => 'ann', 'cat' => 'AI']);
    $row = DB::table('round_stats')->where('round_id', $round->id)->first();
    expect($row)->not->toBeNull()
        ->and($row->question_key)->toBe(Questions::key($round->question))
        ->and((bool) $row->typed)->toBeFalse()
        ->and($row->mode)->toBe('auto')
        ->and($row->model)->toBe('SmolLM2-360M')
        ->and($row->players)->toBe(3)
        ->and($row->guesses)->toBe(3)
        ->and($row->caught)->toBe(2)
        ->and($row->ai_words)->toBe(4)
        ->and((bool) $row->test)->toBeFalse()
        ->and((bool) $row->cards_used)->toBeFalse();
    // No player ids or people's answers anywhere in the row.
    expect(json_encode($row))->not->toContain('ann')->not->toContain('my own answer');
    // A second report of the same round (another client, a late close) does not add a row.
    RoundStats::record($round);
    $round->closeIfDone();
    expect(DB::table('round_stats')->where('round_id', $round->id)->count())->toBe(1);
});

test('the browser\'s model name is cleaned and the stored answer is named as such', function () {
    $r = stats_round(['ann' => 'bob', 'bob' => 'ann'], [], '<script>x</script>'.str_repeat('m', 80), 'stored');
    expect(DB::table('round_stats')->where('round_id', $r->id)->value('model'))->toBe('stored answer');
    expect(RoundStats::cleanModel('<img src=x onerror=1>'.str_repeat('a', 60)))->toBe('img srcx onerror1'.str_repeat('a', 23));
    test()->withHeaders(as_player('ann'))->postJson("/rounds/{$r->id}/answers", ['text' => 'x', 'ai' => true, 'source' => 'evil'])->assertStatus(422);
});

test('rounds from test browsers are marked by the server and never counted', function () {
    stats_round(['ann' => 'AI', 'bob' => 'AI'], ['X-Spy-Test' => 'agent-token']);
    stats_round(['ann' => 'AI', 'bob' => 'AI'], ['X-Spy-Test' => 'a wrong token']);
    expect(DB::table('round_stats')->orderBy('round_id')->pluck('test')->map(fn ($t) => (bool) $t)->all())->toBe([true, false]);
    expect((new StatsController)->data()['total']['plays'])->toBe(1);
});

test('a small game counted by hand matches the page', function () {
    // Round 1: 3 guesses, 2 caught. Round 2: 2 guesses, 0 caught. Round 3 (test): ignored. Round 4: 'one' mode, typed.
    stats_round(['ann' => 'AI', 'bob' => 'ann', 'cat' => 'AI']);
    stats_round(['ann' => 'bob', 'bob' => 'ann']);
    stats_round(['ann' => 'AI', 'bob' => 'AI'], ['X-Spy-Test' => 'agent-token']);
    test()->flushHeaders();
    $id = test()->withHeaders(as_player('ann'))->postJson('/rooms/QW3E/rounds', ['question' => 'Your worst habit?', 'ruleset' => 'one', 'players' => ['ann', 'bob']])->json('round_id');
    test()->withHeaders(as_player('bob'))->postJson("/rounds/$id/answers", ['text' => 'biting my nails'])->assertCreated();
    ai_ready('bob');
    test()->withHeaders(as_player('bob'))->postJson("/rounds/$id/answers", ['text' => 'snoozing the alarm forever', 'ai' => true, 'model' => 'm', 'source' => 'cut'])->assertCreated();
    test()->withHeaders(as_player('ann'))->postJson("/rounds/$id/voting")->assertOk();
    test()->withHeaders(as_player('ann'))->postJson("/rounds/$id/guesses", ['slot' => slots_by_author($id)['AI']])->assertOk();

    $d = (new StatsController)->data();
    expect($d['total'])->toBe(['plays' => 3, 'guesses' => 6, 'caught' => 3, 'rate' => 50.0]);
    $modes = collect($d['modes'])->keyBy('mode');
    expect($modes['auto']['rate'])->toBe(40.0)->and($modes['auto']['plays'])->toBe(2)
        ->and($modes['one']['rate'])->toBe(100.0)->and($modes['one']['guesses'])->toBe(1);
    $typed = collect($d['questions'])->firstWhere('question', 'Your worst habit?');
    expect($typed['typed'])->toBeTrue()->and($typed['enough'])->toBeFalse()->and($typed['answers'][0]['words'])->toBe(4);
    expect(collect($d['questions'])->every(fn ($q) => ! $q['enough']))->toBeTrue();   // nothing has 5 plays yet
});

test('rounds with and without cards are never mixed in one rate, and test rounds with cards do not count', function () {
    auto_room();
    $row = fn (array $x) => DB::table('round_stats')->insert([
        'round_id' => Round::create(['room_id' => auto_room()->id, 'asker_id' => '', 'question' => 'q', 'ruleset' => 'auto', 'voters' => ['a']])->id,
        'question_key' => 'q', 'question' => 'q', 'typed' => false, 'mode' => 'auto', 'word_limit' => false, 'players' => 4,
        'guesses' => 4, 'caught' => 0, 'test' => false, 'cards_used' => false, 'cards' => null, 'created_at' => now(), ...$x]);
    $row(['caught' => 1]);
    $row(['caught' => 4, 'cards_used' => true, 'cards' => json_encode(['gag', 'gag', 'swap'])]);
    $row(['caught' => 2, 'cards_used' => true, 'cards' => json_encode(['gag'])]);
    $row(['caught' => 0, 'cards_used' => true, 'cards' => json_encode([])]);
    $row(['caught' => 4, 'cards_used' => true, 'cards' => json_encode(['peek']), 'test' => true]);

    $without = (new StatsController)->data();
    $with = (new StatsController)->data(true);
    expect($without['total'])->toBe(['plays' => 1, 'guesses' => 4, 'caught' => 1, 'rate' => 25.0])
        ->and($with['total'])->toBe(['plays' => 3, 'guesses' => 12, 'caught' => 6, 'rate' => 50.0])
        ->and($with['kinds'])->toBe(['without' => $without['total'], 'with' => $with['total']])
        ->and($without['questions'][0]['plays'])->toBe(1)->and($with['questions'][0]['plays'])->toBe(3)
        ->and($with['modes'][0]['rate'])->toBe(50.0)->and($without['modes'][0]['rate'])->toBe(25.0);
    expect($with['playedCards'])->toBe([
        ['card' => 'gag', 'name' => 'Gag', 'times' => 3, 'plays' => 2, 'guesses' => 8, 'caught' => 6, 'rate' => 75.0],
        ['card' => 'swap', 'name' => 'Swap', 'times' => 1, 'plays' => 1, 'guesses' => 4, 'caught' => 4, 'rate' => 100.0],
    ]);
    $this->withSession(['spy_stats' => true])->get('/stats?cards=1')->assertInertia(fn ($p) => $p->where('cards', true)->where('total.plays', 3));
});

test('a round with cards stores which cards were played, without who', function () {
    Room::create(['name' => 'KX7Q', 'slug' => 'kx7q', 'code' => 'KX7Q']);
    card_game($this);
    $id = card_round($this, ['ann' => ['double'], 'bob' => ['frame']]);
    play_card($this, $id, 'ann', 'double')->assertOk();
    play_card($this, $id, 'bob', 'frame', 'cat')->assertOk();
    write_as($this, $id, FOUR);
    write_ai($this, $id);
    vote_all($this, $id, VOTES);
    $row = DB::table('round_stats')->where('round_id', $id)->first();
    expect((bool) $row->cards_used)->toBeTrue()->and($row->cards)->toBe('["double","frame"]')->and(json_encode($row))->not->toContain('ann')->not->toContain('bob');
});

test('five plays of one question give it a rate', function () {
    $q = Questions::all()[0];
    foreach (range(1, 5) as $i) {
        DB::table('round_stats')->insert(['round_id' => Round::create(['room_id' => auto_room()->id, 'asker_id' => '', 'question' => $q, 'ruleset' => 'auto', 'voters' => ['a']])->id,
            'question_key' => Questions::key($q), 'question' => $q, 'typed' => false, 'mode' => 'auto', 'word_limit' => false, 'players' => 3,
            'guesses' => 3, 'caught' => $i === 1 ? 3 : 0, 'test' => false, 'created_at' => now()]);
    }
    $row = collect((new StatsController)->data()['questions'])->firstWhere('key', Questions::key($q));
    expect($row['enough'])->toBeTrue()->and($row['plays'])->toBe(5)->and($row['rate'])->toBe(20.0);
});

test('the page and its data need the password; wrong tries are braked', function () {
    stats_round(['ann' => 'AI', 'bob' => 'ann']);
    $this->get('/stats')->assertOk()->assertInertia(fn ($p) => $p->component('stats/Login')->missing('questions')->missing('total'));
    $this->post('/stats/login', ['password' => 'wrong'])->assertRedirect('/stats')->assertSessionHasErrors('password');
    $this->get('/stats')->assertInertia(fn ($p) => $p->component('stats/Login'));
    $this->post('/stats/login', ['password' => 'right horse'])->assertRedirect('/stats');
    $this->get('/stats')->assertInertia(fn ($p) => $p->component('stats/Index')->where('total.plays', 1)->where('total.caught', 1));
    $this->post('/stats/logout')->assertRedirect('/stats');
    $this->get('/stats')->assertInertia(fn ($p) => $p->component('stats/Login'));
    // Five tries a minute per address, then 429 even with the right password.
    foreach (range(1, 3) as $_) {
        $this->post('/stats/login', ['password' => 'wrong']);
    }
    $this->post('/stats/login', ['password' => 'right horse'])->assertStatus(429);
});

test('without a password set the page stays closed', function () {
    config(['spy.stats_password_hash' => '']);
    $this->get('/stats')->assertInertia(fn ($p) => $p->component('stats/Login')->where('closed', true));
    $this->post('/stats/login', ['password' => ''])->assertSessionHasErrors('password');
    $this->post('/stats/login', ['password' => 'anything'])->assertSessionHasErrors('password');
});

test('the proxy key opens the page for that request only; wrong, missing or unset keys get the login', function () {
    config(['spy.stats_proxy_key_sha256' => hash('sha256', 'proxy-secret')]);
    $this->withHeaders(['X-Spy-Stats-Key' => 'proxy-secret'])->get('/stats')
        ->assertInertia(fn ($p) => $p->component('stats/Index')->where('viaProxy', true));
    $this->get('/stats?cards=1')->assertInertia(fn ($p) => $p->where('viaProxy', true)->where('cards', true));
    expect(session('spy_stats'))->toBeNull();   // nothing kept: without the key it is the login again
    $this->flushHeaders();
    $this->get('/stats')->assertInertia(fn ($p) => $p->component('stats/Login'));
    $this->withHeaders(['X-Spy-Stats-Key' => 'not-it'])->get('/stats')->assertInertia(fn ($p) => $p->component('stats/Login'));
    $this->withHeaders(['X-Spy-Stats-Key' => ''])->get('/stats')->assertInertia(fn ($p) => $p->component('stats/Login'));
    config(['spy.stats_proxy_key_sha256' => '']);
    $this->withHeaders(['X-Spy-Stats-Key' => ''])->get('/stats')->assertInertia(fn ($p) => $p->component('stats/Login'));
    $this->withHeaders(['X-Spy-Stats-Key' => 'proxy-secret'])->get('/stats')->assertInertia(fn ($p) => $p->component('stats/Login'));
});
