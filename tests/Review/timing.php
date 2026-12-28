<?php

// Review: does the time of a reply tell the attacker that a Shield or Mirror worked? Same use as parallel.php:
//   php tests/Review/timing.php http://127.0.0.1:8000 [pairs]
$argv = [$argv[0], $argv[1], '0', 'none', $argv[2] ?? 200];
ob_start();
require __DIR__.'/parallel.php';
ob_end_clean();

$ms = ['nothing' => [], 'shield' => [], 'mirror and own shield' => []];
$hands = ['nothing' => ['ann' => ['frame', 'shield'], 'bob' => ['double']], 'shield' => ['ann' => ['frame', 'shield'], 'bob' => ['shield']], 'mirror and own shield' => ['ann' => ['frame', 'shield'], 'bob' => ['mirror']]];
for ($i = 0; $i < (int) $argv[4]; $i++) {
    $kinds = array_keys($ms);
    shuffle($kinds);
    foreach ($kinds as $kind) {
        [$id, $c] = table($hands[$kind]);
        $t = hrtime(true);
        one('ann', 'POST', "/rounds/$id/cards", ['card' => $c['ann'][0], 'target' => 'bob']);
        $ms[$kind][] = (hrtime(true) - $t) / 1e6;
    }
}
foreach ($ms as $kind => $list) {
    sort($list);
    $q = fn (float $p) => $list[(int) floor($p * (count($list) - 1))];
    printf("%-22s n=%d  p10 %.2f  median %.2f  p90 %.2f ms\n", $kind, count($list), $q(.1), $q(.5), $q(.9));
}
// How often one single reply tells it: guess "defence" above the best limit (0.5 = no better than a coin).
foreach (['shield', 'mirror and own shield'] as $kind) {
    $best = 0;
    foreach (array_merge($ms['nothing'], $ms[$kind]) as $limit) {
        $right = count(array_filter($ms[$kind], fn ($x) => $x > $limit)) + count(array_filter($ms['nothing'], fn ($x) => $x <= $limit));
        $best = max($best, $right / (2 * count($ms[$kind])));
    }
    printf("one reply tells '%s' from nothing: right in %.0f %%\n", $kind, 100 * $best);
}
