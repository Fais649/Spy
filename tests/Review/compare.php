<?php

// Review: the same requests to two servers (v2 and the new code), and a game that goes on over the deploy. Used by
// deploy.sh. No Laravel here: only requests, signed with the APP_KEY of .env.

$key = trim(explode('=', array_values(preg_grep('/^APP_KEY=/', file(__DIR__.'/../../.env')))[0], 2)[1]);
const P = ['ann', 'bob', 'cat', 'dan'];

function ask(string $base, string $who, string $method, string $path, ?array $body = null): array
{
    global $key;
    $c = curl_init($base.$path);
    curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => true, CURLOPT_CUSTOMREQUEST => $method, CURLOPT_HTTPHEADER => ['Accept: application/json', 'Content-Type: application/json',
        "X-Guest-ID: $who", 'X-Guest-Sig: '.hash_hmac('sha256', 'guest:'.$who, config_key($key))]]);
    if ($body !== null) {
        curl_setopt($c, CURLOPT_POSTFIELDS, json_encode((object) $body));
    }
    $text = curl_exec($c);

    return [curl_getinfo($c, CURLINFO_RESPONSE_CODE), json_decode($text, true) ?? substr((string) $text, 0, 200)];
}

/** Laravel signs with the config value as it stands (with "base64:"). */
function config_key(string $key): string
{
    return $key;
}

function slot(array $view, string $text): int
{
    return array_values(array_filter($view['answers'], fn ($a) => $a['text'] === $text))[0]['slot'];
}

/** Replies without what is random or a clock: question, order, times. */
function plain(mixed $v, bool $top = true): mixed
{
    if (! is_array($v)) {
        return $v;
    }
    $out = [];
    foreach ($v as $k => $x) {
        if (in_array($k, ['question', 'vote_ends_at', 'seconds_left', 'answer_seconds_left', 'mine', 'slot', 'id', 'answer_id', 'ai_answer_id'], true) && is_string($k)) {
            $x = $x === null ? null : gettype($x);
        }
        $out[$k] = plain($x, false);
    }
    if (isset($out['answers'])) {
        usort($out['answers'], fn ($a, $b) => strcmp($a['text'], $b['text']));
    }

    return $out;
}

/** One whole game in a mode with odd requests in between; every reply in order. */
function script(string $base, string $room, string $mode): array
{
    $log = [];
    $do = function (string $who, string $method, string $path, ?array $body = null) use ($base, &$log) {
        $r = ask($base, $who, $method, $path, $body);
        $log[] = ["$who $method ".preg_replace('~/\d+~', '/N', $path).' '.preg_replace('~"slot":\d+~', '"slot":N', json_encode($body)), $r[0], plain($r[1])];

        return $r[1];
    };
    $do('ann', 'GET', "/rooms/$room/round");
    $do('ann', 'POST', "/rooms/$room/games", ['target' => 4]);
    $do('ann', 'POST', "/rooms/$room/games", ['target' => 3]);
    for ($n = 0; $n < 3; $n++) {
        $r = $do('ann', 'POST', "/rooms/$room/rounds", ['ruleset' => $mode, 'question' => 'why', 'players' => P, 'ai_device' => 'bob']);
        $id = $r['round_id'];
        $do('bob', 'POST', "/rounds/$id/answers", ['text' => '']);
        $do('bob', 'POST', "/rounds/$id/answers", ['text' => '   ']);
        $do('bob', 'POST', "/rounds/$id/answers", []);
        $do('bob', 'POST', "/rounds/$id/answers", ['text' => str_repeat('x', 201)]);
        $do('bob', 'POST', "/rounds/$id/answers", ['text' => ['x']]);
        $do('cat', 'POST', "/rounds/$id/answers", ['text' => 'no', 'ai' => true]);
        $do('bob', 'POST', "/rounds/$id/answers", ['text' => '', 'ai' => true]);
        foreach (P as $p) {
            $do($p, 'POST', "/rounds/$id/answers", ['text' => "words of $p"]);
        }
        $do('bob', 'POST', "/rounds/$id/answers", ['text' => 'again']);
        $do('eve', 'POST', "/rounds/$id/answers", ['text' => 'words of eve']);
        $do('bob', 'POST', "/rounds/$id/answers", ['text' => 'the AI', 'ai' => true, 'model' => 'm', 'source' => 'model']);
        $do('cat', 'GET', "/rounds/$id");
        $do('cat', 'POST', "/rounds/$id/guesses", ['slot' => 0]);
        $do('cat', 'POST', "/rounds/$id/reveal");
        $view = $do('ann', 'POST', "/rounds/$id/voting");
        $do('bob', 'POST', "/rounds/$id/answers", ['text' => 'late']);
        $do('bob', 'POST', "/rounds/$id/answers", ['text' => 'late', 'ai' => true]);
        $do('bob', 'POST', "/rounds/$id/guesses", ['slot' => slot($view, 'words of bob')]);
        $do('bob', 'POST', "/rounds/$id/guesses", ['slot' => 99]);
        if ($n === 1) {
            $do('ann', 'POST', "/rounds/$id/absent", ['player_id' => 'dan']);
        }
        foreach (['bob' => 'the AI', 'cat' => 'words of bob', 'dan' => 'the AI', 'ann' => 'the AI'] as $p => $pick) {
            $do($p, 'POST', "/rounds/$id/guesses", ['slot' => slot($view, $pick)]);
        }
        $do('cat', 'GET', "/rounds/$id");
        $do('eve', 'GET', "/rooms/$room/round");
    }

    return $log;
}

/** Drops the new fields that are null (or false) with cards off. */
function without_new(mixed $v, array &$new): mixed
{
    if (! is_array($v)) {
        return $v;
    }
    foreach ($v as $k => $x) {
        if ($k === 'cards' || $k === 'all_answered') {
            $new[] = $k.' '.json_encode($x);
            unset($v[$k]);

            continue;
        }
        $v[$k] = without_new($x, $new);
    }

    return $v;
}
