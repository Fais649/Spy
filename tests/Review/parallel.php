<?php

// Review: real requests at the same time, against a running server (several workers) on the kind of database the live
// game uses (SQLite in WAL mode). Run it inside the app folder of the machine that runs `artisan serve`:
//   php tests/Review/parallel.php http://127.0.0.1:8000 [repeats] [case ...]
// It sets hands directly in the database, so never point it at a real game.

use App\Game\Guest;
use App\Game\RoomCode;
use App\Models\HandCard;
use App\Models\Room;
use App\Models\Round;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\DB;

require __DIR__.'/../../vendor/autoload.php';
$app = require __DIR__.'/../../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

$base = $argv[1];
$n = (int) ($argv[2] ?? 20);
$only = array_slice($argv, 3);
$codes = [];

/** @param array<int, array{0: string, 1: string, 2: string, 3?: array}> $calls player, method, path, body; all at once */
function at_once(array $calls): array
{
    global $base, $codes;
    $multi = curl_multi_init();
    $handles = [];
    foreach ($calls as [$who, $method, $path, $body]) {
        $c = curl_init($base.$path);
        curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => true, CURLOPT_CUSTOMREQUEST => $method, CURLOPT_TIMEOUT => 30, CURLOPT_HTTPHEADER => [
            'Accept: application/json', 'Content-Type: application/json', "X-Guest-ID: $who", 'X-Guest-Sig: '.Guest::sign($who), 'X-Forwarded-For: 10.0.'.random_int(0, 250).'.'.random_int(1, 250)]]);
        if ($method === 'POST') {
            curl_setopt($c, CURLOPT_POSTFIELDS, json_encode((object) $body));
        }
        curl_multi_add_handle($multi, $c);
        $handles[] = $c;
    }
    do {
        curl_multi_exec($multi, $running);
        curl_multi_select($multi, 0.05);
    } while ($running > 0);
    $out = [];
    foreach ($handles as $c) {
        $status = curl_getinfo($c, CURLINFO_RESPONSE_CODE);
        $codes[$status] = ($codes[$status] ?? 0) + 1;
        $out[] = ['status' => $status, 'body' => json_decode(curl_multi_getcontent($c), true)];
    }

    return $out;
}

function one(string $who, string $method, string $path, array $body = []): array
{
    return at_once([[$who, $method, $path, $body]])[0];
}

const P = ['ann', 'bob', 'cat', 'dan'];

function room(): string
{
    do {
        $code = RoomCode::random();
    } while (Room::where('code', $code)->exists());
    Room::create(['name' => $code, 'slug' => strtolower($code), 'code' => $code]);
    one('ann', 'POST', "/rooms/$code/games", ['target' => 10, 'cards' => true]);

    return $code;
}

/** @return array{0: int, 1: array<string, array<int, int>>, 2: string} round id, card ids by player, room code */
function table(array $hands, string $state = 'hand'): array
{
    $code = room();
    $id = one('ann', 'POST', "/rooms/$code/rounds", ['ruleset' => 'auto', 'players' => P, 'ai_device' => 'ann'])['body']['round_id'];
    $r = Round::find($id);
    HandCard::where('room_id', $r->room_id)->delete();
    $r->update(['game_round' => 5]);
    $ids = [];
    foreach ($hands as $p => $cards) {
        foreach ($cards as $card) {
            $ids[$p][] = HandCard::create(['room_id' => $r->room_id, 'game' => $r->game, 'player_id' => $p, 'card' => $card, 'state' => $state])->id;
        }
    }

    return [$id, $ids, $code];
}

function write_all(int $id, array $skip = []): void
{
    foreach (array_diff(P, $skip) as $p) {
        one($p, 'POST', "/rounds/$id/answers", ['text' => "words of $p"]);
    }
    one('ann', 'POST', "/rounds/$id/answers", ['text' => 'the AI wrote this', 'ai' => true]);
}

function slots(int $id): array
{
    $r = Round::find($id);
    $a = $r->answers()->pluck('author_id', 'id')->all();

    return array_flip(array_map(fn ($x) => $a[$x], $r->answer_order));
}

$plays = fn (int $id, ?string $card = null) => DB::table('card_plays')->where('round_id', $id)->when($card, fn ($q) => $q->where('card', $card));
$in = fn (int $id, string $p, string $state) => DB::table('hand_cards')->where(['room_id' => Round::find($id)->room_id, 'player_id' => $p, 'state' => $state])->count();

// Each case returns true when all is right.
$cases = [
    'same card, 12 taps on three targets: one play, energy paid once' => function () use ($plays) {
        [$id, $c] = table(['ann' => ['frame']]);
        at_once(array_map(fn ($i) => ['ann', 'POST', "/rounds/$id/cards", ['card' => $c['ann'][0], 'target' => P[1 + $i % 3]]], range(0, 11)));

        return $plays($id)->count() === 1 && one('ann', 'GET', "/rounds/$id")['body']['cards']['energy']['left'] === 1;
    },
    'four cards of 9 energy at once: never more than 5 spent' => function () use ($plays) {
        [$id, $c] = table(['ann' => ['frame', 'pickpocket', 'double', 'second']]);
        at_once([['ann', 'POST', "/rounds/$id/cards", ['card' => $c['ann'][0], 'target' => 'bob']], ['ann', 'POST', "/rounds/$id/cards", ['card' => $c['ann'][1], 'target' => 'cat']],
            ['ann', 'POST', "/rounds/$id/cards", ['card' => $c['ann'][2]]], ['ann', 'POST', "/rounds/$id/cards", ['card' => $c['ann'][3]]]]);

        return $plays($id)->sum('cost') <= 5;
    },
    'taking back and playing at once: the card is in the hand or played, never both or neither' => function () use ($plays, $in) {
        [$id, $c] = table(['ann' => ['double']]);
        $play = one('ann', 'POST', "/rounds/$id/cards", ['card' => $c['ann'][0]])['body']['cards']['played'][0]['id'];
        $calls = [];
        for ($i = 0; $i < 5; $i++) {
            $calls[] = ['ann', 'POST', "/rounds/$id/cards/back", ['play' => $play]];
            $calls[] = ['ann', 'POST', "/rounds/$id/cards", ['card' => $c['ann'][0]]];
        }
        at_once($calls);

        return $plays($id)->count() + $in($id, 'ann', 'hand') === 1 && $plays($id)->count() === $in($id, 'ann', 'played');
    },
    'two Disguises at once: one works, the other card stays' => function () use ($plays, $in) {
        [$id, $c] = table(['ann' => ['disguise'], 'bob' => ['disguise']]);
        at_once([['ann', 'POST', "/rounds/$id/cards", ['card' => $c['ann'][0]]], ['bob', 'POST', "/rounds/$id/cards", ['card' => $c['bob'][0]]]]);

        return $plays($id, 'disguise')->count() === 1 && $in($id, 'ann', 'hand') + $in($id, 'bob', 'hand') === 1;
    },
    'three attacks at once on one Shield: it works once' => function () use ($plays) {
        [$id, $c] = table(['ann' => ['frame'], 'cat' => ['frame'], 'dan' => ['frame'], 'bob' => ['shield']]);
        at_once(array_map(fn ($p) => [$p, 'POST', "/rounds/$id/cards", ['card' => $c[$p][0], 'target' => 'bob']], ['ann', 'cat', 'dan']));

        return $plays($id, 'frame')->count() === 3 && $plays($id, 'shield')->count() === 1;
    },
    'both drawn cards chosen at once: one is kept' => function () use ($in) {
        [$id, $c] = table(['ann' => ['frame', 'double']], 'offered');
        at_once(array_map(fn ($i) => ['ann', 'POST', "/rounds/$id/cards/choose", ['card' => $c['ann'][$i % 2]]], range(0, 7)));

        return $in($id, 'ann', 'hand') === 1 && $in($id, 'ann', 'gone') === 1;
    },
    'answers close from everywhere while cards are played: one order, nothing played afterwards, no card lost' => function () use ($plays, $in) {
        [$id, $c] = table(['bob' => ['frame'], 'cat' => ['gag'], 'dan' => ['disguise']]);
        write_all($id, ['dan']);
        $r = at_once([['ann', 'POST', "/rounds/$id/reveal", []], ['bob', 'POST', "/rounds/$id/cards", ['card' => $c['bob'][0], 'target' => 'ann']], ['cat', 'POST', "/rounds/$id/reveal", []],
            ['dan', 'POST', "/rounds/$id/cards", ['card' => $c['dan'][0]]], ['dan', 'POST', "/rounds/$id/voting", []]]);
        $lists = array_unique(array_map(fn ($x) => json_encode($x['body']['answers']), [$r[0], $r[2], $r[4]]));
        $dan = $plays($id, 'disguise')->count();
        $texts = DB::table('answers')->where(['round_id' => $id, 'text' => 'the AI wrote this'])->count();

        return count($lists) === 1 && $texts === 1 + $dan && $dan + $in($id, 'dan', 'hand') === 1 && $plays($id, 'frame')->count() + $in($id, 'bob', 'hand') === 1;
    },
    'last votes, a late Double and many looks at once: closed once, one card stolen once, points stored once' => function () use ($plays, $in) {
        [$id, $c] = table(['ann' => ['pickpocket'], 'bob' => ['frame', 'gag'], 'cat' => ['double']]);
        one('ann', 'POST', "/rounds/$id/cards", ['card' => $c['ann'][0], 'target' => 'bob']);
        write_all($id);
        one('ann', 'POST', "/rounds/$id/voting");
        $s = slots($id);
        $calls = [['cat', 'POST', "/rounds/$id/cards", ['card' => $c['cat'][0]]]];
        foreach (P as $p) {
            $calls[] = [$p, 'POST', "/rounds/$id/guesses", ['slot' => $s['AI']]];
            $calls[] = [$p, 'POST', "/rounds/$id/guesses", ['slot' => $s['AI']]];
            $calls[] = [$p, 'GET', "/rounds/$id", []];
        }
        at_once($calls);
        $res = one('ann', 'GET', "/rounds/$id")['body'];
        $double = $plays($id, 'double')->count();

        return $res['closed'] && $res['result']['points'] == ['ann' => 1, 'bob' => 1, 'cat' => 1 + $double, 'dan' => 1]
            && $in($id, 'ann', 'hand') === 1 && $in($id, 'bob', 'hand') === 1 && DB::table('round_stats')->where('round_id', $id)->count() === 1;
    },
    'Second guess used twice at once: one change' => function () {
        [$id, $c] = table(['ann' => ['second']]);
        one('ann', 'POST', "/rounds/$id/cards", ['card' => $c['ann'][0]]);
        write_all($id);
        one('ann', 'POST', "/rounds/$id/voting");
        $s = slots($id);
        foreach (P as $p) {
            one($p, 'POST', "/rounds/$id/guesses", ['slot' => $s['AI']]);
        }
        $r = at_once([['ann', 'POST', "/rounds/$id/second", ['slot' => $s['bob']]], ['ann', 'POST', "/rounds/$id/second", ['slot' => $s['cat']]], ['ann', 'POST', "/rounds/$id/second", []], ['bob', 'GET', "/rounds/$id", []]]);

        return count(array_filter(array_slice($r, 0, 3), fn ($x) => $x['status'] === 200)) === 1 && Round::find($id)->isClosed();
    },
    'M7 a Gag and the answer at once: no long answer from a gagged player' => function () use ($plays) {
        [$id, $c] = table(['ann' => ['gag']]);
        at_once([['bob', 'POST', "/rounds/$id/answers", ['text' => 'this answer has far more than three words']], ['ann', 'POST', "/rounds/$id/cards", ['card' => $c['ann'][0], 'target' => 'bob']]]);

        return ! ($plays($id, 'gag')->exists() && DB::table('answers')->where(['round_id' => $id, 'author_id' => 'bob'])->exists());
    },
    'M8 Disguise taken back and the empty answer at once: no empty answer' => function () use ($plays) {
        [$id, $c] = table(['ann' => ['disguise']]);
        $play = one('ann', 'POST', "/rounds/$id/cards", ['card' => $c['ann'][0]])['body']['cards']['played'][0]['id'];
        at_once([['ann', 'POST', "/rounds/$id/answers", ['text' => '']], ['ann', 'POST', "/rounds/$id/cards/back", ['play' => $play]]]);

        return $plays($id)->exists() || ! DB::table('answers')->where(['round_id' => $id, 'text' => ''])->exists();
    },
    'M4 the round opened twice at once: one round' => function () {
        $code = room();
        $body = ['ruleset' => 'auto', 'players' => P];
        at_once([['ann', 'POST', "/rooms/$code/rounds", $body], ['ann', 'POST', "/rooms/$code/rounds", $body]]);

        return Round::whereHas('room', fn ($q) => $q->where('code', $code))->count() === 1;
    },
    'letters: six people join with the same letters at once: one has them, the others are asked for other ones' => function () {
        $code = room();
        $who = array_map(fn ($i) => "new$i", range(1, 6));
        $all = at_once(array_map(fn ($p) => [$p, 'POST', "/rooms/$code/seat", ['letters' => 'MAX', 'typed' => true]], $who));
        $asked = array_filter($all, fn ($r) => $r['status'] === 409 && $r['body']['message'] === 'letters_taken');
        $again = at_once(array_map(fn ($p, $i) => [$p, 'POST', "/rooms/$code/seat", ['letters' => 'MA'.chr(65 + $i), 'typed' => true]], $who, array_keys($who)));
        $sits = DB::table('room_seats')->where('room_id', Room::where('code', $code)->value('id'));

        return count(array_filter($all, fn ($r) => $r['status'] === 200)) === 1 && count($asked) === 5
            && count(array_filter($again, fn ($r) => $r['status'] === 200)) === 6 && $sits->count() === 6 && $sits->distinct()->count('letters') === 6;
    },
];

echo 'database: '.DB::connection()->getDriverName().' '.DB::selectOne('select sqlite_version() v')->v.', journal '.DB::selectOne('pragma journal_mode')->journal_mode."\n";
foreach ($cases as $name => $case) {
    if ($only && ! array_filter($only, fn ($o) => str_contains($name, $o))) {
        continue;
    }
    $bad = 0;
    $t = microtime(true);
    for ($i = 0; $i < $n; $i++) {
        $bad += $case() ? 0 : 1;
    }
    printf("%-4s %3d of %d wrong  %5.1fs  %s\n", $bad ? 'BAD' : 'ok', $bad, $n, microtime(true) - $t, $name);
}
ksort($codes);
echo 'status codes: '.json_encode($codes)."\n";
