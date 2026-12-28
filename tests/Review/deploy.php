<?php

// Review: v2 and the new code side by side, and a deploy with running games. Usage (deploy.sh does it):
//   php deploy.php same|before|after|cards|rolled <v2 url> <new url> <state file>
require __DIR__.'/compare.php';
[, $step, $old, $new, $file] = $argv;
$say = fn (string $what, bool $ok, string $more = '') => print ($ok ? 'ok    ' : 'WRONG ').$what.($ok ? '' : "  $more")."\n";
$sorted = function (array $v) use (&$sorted) {
    foreach ($v as $k => $x) {
        if (is_array($x)) {
            $v[$k] = $sorted($x);
        }
    }

    return $v;
};

if ($step === 'same') {
    foreach (['one' => 'AAAA', 'all' => 'CCCC', 'auto' => 'EEEE'] as $mode => $room) {
        $a = script($old, $room, $mode);
        $b = script($new, $room, $mode);
        $fields = [];
        $diff = [];
        foreach ($a as $i => $row) {
            $n = $b[$i];
            $n[2] = without_new($n[2], $fields);
            if (json_encode($row) !== json_encode($n)) {
                $diff[] = json_encode($row)."\n        ".json_encode($n);
            }
        }
        $say("$mode: ".count($a).' replies the same as on v2; the new field "cards" was only '.implode(' / ', array_unique($fields)), $diff === [], count($diff)." differ:\n        ".implode("\n        ", $diff));
    }
}
if ($step === 'before') {
    $s = [];
    // AAAA: a closed game. CCCC: open, two have answered. EEEE: in the vote, one vote given. (Rounds without `players` are made by deploy.sh.)
    foreach (['CCCC' => 0, 'EEEE' => 1] as $room => $votes) {
        ask($old, 'ann', 'POST', "/rooms/$room/games", ['target' => 5]);
        $id = ask($old, 'ann', 'POST', "/rooms/$room/rounds", ['ruleset' => 'auto', 'players' => P, 'ai_device' => 'bob'])[1]['round_id'];
        foreach ($votes ? P : ['ann', 'bob'] as $p) {
            ask($old, $p, 'POST', "/rounds/$id/answers", ['text' => "words of $p"]);
        }
        if ($votes) {
            ask($old, 'bob', 'POST', "/rounds/$id/answers", ['text' => 'the AI', 'ai' => true]);
            $view = ask($old, 'ann', 'POST', "/rounds/$id/voting")[1];
            ask($old, 'ann', 'POST', "/rounds/$id/guesses", ['slot' => slot($view, 'the AI')]);
        }
        $s['open'][$room] = [$id, ask($old, 'bob', 'GET', "/rounds/$id")[1]];
    }
    for ($i = 1; $i < $s['open']['CCCC'][0]; $i++) {
        $s['closed'][$i] = ask($old, 'eve', 'GET', "/rounds/$i");
    }
    file_put_contents($file, json_encode($s));
}
if ($step === 'after' || $step === 'rolled') {
    $base = $step === 'after' ? $new : $old;
    $s = json_decode(file_get_contents($file), true);
    $bad = [];
    foreach ($s['closed'] as $i => $was) {
        $x = [];
        $is = without_new(ask($base, 'eve', 'GET', "/rounds/$i"), $x);
        if (json_encode($is) !== json_encode($was)) {
            $bad[] = $i;
        }
    }
    $say(count($s['closed']).' closed rounds from before: result, points and totals as they were', $bad === [], json_encode($bad));
}
if ($step === 'after') {
    foreach ($s['open'] as $room => [$id, $was]) {
        $x = [];
        $is = without_new(ask($new, 'bob', 'GET', "/rounds/$id")[1], $x);
        foreach (['seconds_left', 'answer_seconds_left', 'ai_free'] as $clock) {
            unset($is[$clock], $was[$clock]);
        }
        unset($is['ai_device'], $was['ai_device']);   // deploy.sh empties it in one of them
        $say("$room: the open round looks the same after the deploy", $is == $was, json_encode([$was, $is]));
    }
    [$id] = $s['open']['CCCC'];
    foreach (['cat', 'dan'] as $p) {
        ask($new, $p, 'POST', "/rounds/$id/answers", ['text' => "words of $p"]);
    }
    ask($new, 'bob', 'POST', "/rounds/$id/answers", ['text' => 'the AI', 'ai' => true]);
    foreach ($s['open'] as $room => [$id]) {
        $view = ask($new, 'ann', 'POST', "/rounds/$id/voting")[1];
        foreach (P as $p) {
            ask($new, $p, 'POST', "/rounds/$id/guesses", ['slot' => slot($view, 'the AI')]);
        }
        $r = ask($new, 'dan', 'GET', "/rounds/$id")[1];
        $say("$room: the round is played to its end by pages that know no cards", ($r['closed'] ?? false) && $r['result']['points'] == array_fill_keys(P, 1), json_encode($r));
        // The next round and a new game from an old page.
        $n = ask($new, 'bob', 'POST', "/rooms/$room/rounds", ['ruleset' => 'auto', 'players' => P])[1]['round_id'];
        $g = ask($new, 'bob', 'POST', "/rooms/$room/games", ['target' => 5]);
        $say("$room: next round without cards, new game from an old page without cards", ask($new, 'bob', 'GET', "/rounds/$n")[1]['cards'] === null && $g[0] === 201 && $g[1]['cards'] === false);
    }
}
if ($step === 'cards') {
    // A game with cards: one closed round, one open round with a card played (hands by deploy.sh).
    ask($new, 'ann', 'POST', '/rooms/GGGG/games', ['target' => 10, 'cards' => true]);
    $id = ask($new, 'ann', 'POST', '/rooms/GGGG/rounds', ['ruleset' => 'auto', 'players' => P, 'ai_device' => 'bob'])[1]['round_id'];
    $hand = ask($new, 'ann', 'GET', "/rounds/$id")[1]['cards'];
    echo "round with cards: $id, ann holds ".count($hand['hand'])." cards\n";
}
if ($step === 'finish') {
    $id = (int) $file;
    foreach (P as $p) {
        ask($new, $p, 'POST', "/rounds/$id/answers", ['text' => "words of $p"]);
    }
    ask($new, 'bob', 'POST', "/rounds/$id/answers", ['text' => 'the AI', 'ai' => true]);
    $view = ask($new, 'ann', 'POST', "/rounds/$id/voting")[1];
    foreach (['bob' => 'the AI', 'cat' => 'words of bob', 'dan' => 'the AI', 'ann' => 'the AI'] as $p => $pick) {
        ask($new, $p, 'POST', "/rounds/$id/guesses", ['slot' => slot($view, $pick)]);
    }
}
if ($step === 'show') {
    [, , $base, , $id] = $argv;
    [$code, $r] = ask($base, 'ann', 'GET', "/rounds/$id");
    echo "$code points ".json_encode($r['result']['points'] ?? null).' totals '.json_encode($r['result']['totals'] ?? null).(($r['closed'] ?? null) === false ? ' open' : '')."\n";
}
