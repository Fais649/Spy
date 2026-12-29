<?php

use App\Game\Cards\Resolver;

/**
 * Four players (ann=2, bob=3, cat=4, dan=5) and the AI (1) unless overridden.
 *
 * @param  array<int, array{player: string, card: string, target?: ?string}>  $plays
 * @param  array<string, int>  $votes  voter => answer id
 * @param  array<string, mixed>  $extra
 */
function resolveRound(array $plays, array $votes = [], array $extra = []): array
{
    $players = $extra['players'] ?? ['ann', 'bob', 'cat', 'dan'];
    $answers = [['id' => 1, 'author' => 'AI', 'text' => 'ai text']];
    $id = 2;
    foreach ($players as $player) {
        $answers[] = ['id' => $id++, 'author' => $player, 'text' => $player.' text'];
    }
    $voteRows = [];
    foreach ($votes as $voter => $answerId) {
        $voteRows[] = ['voter' => $voter, 'answer' => $answerId];
    }

    return Resolver::resolve(array_merge([
        'players' => $players,
        'asker' => null,
        'plays' => $plays,
        'answers' => $answers,
        'votes' => $voteRows,
        'hands' => [],
        'totals' => [],
        'changed' => [],
        'random' => fn (): float => 0.0,
    ], $extra));
}

function stepFor(array $result, string $card, ?string $by = null): ?array
{
    foreach ($result['steps'] as $step) {
        if ($step['card'] === $card && ($by === null || $step['by'] === $by)) {
            return $step;
        }
    }

    return null;
}

// ---------- Every card alone ----------

test('Peek alone has no effect and shows in the writing steps', function () {
    $result = resolveRound(
        [['player' => 'ann', 'card' => 'peek', 'target' => 'bob']],
        ['ann' => 1, 'cat' => 3],
    );

    expect($result['peeks'])->toBe([['player' => 'ann', 'target' => 'bob']]);
    expect($result['gagged'])->toBe([]);
    expect($result['disguised'])->toBe([]);
    expect($result['points']['ann'])->toBe(1);
    expect($result['points']['bob'])->toBe(1);
    expect(stepFor($result, 'peek'))->toMatchArray([
        'group' => 'writing',
        'by' => 'ann',
        'target' => 'bob',
        'outcome' => 'peeked',
        'void' => false,
    ]);
});

test('Peek on a disguised player reports no human answer', function () {
    $result = resolveRound([
        ['player' => 'bob', 'card' => 'disguise'],
        ['player' => 'ann', 'card' => 'peek', 'target' => 'bob'],
    ]);

    expect(stepFor($result, 'peek')['outcome'])->toBe('no_human_answer');
});

test('Second guess alone changes steps only, not points', function () {
    $result = resolveRound(
        [['player' => 'ann', 'card' => 'second']],
        ['ann' => 1, 'cat' => 1],
        ['changed' => ['ann']],
    );

    expect($result['seconds'])->toBe(['ann']);
    expect($result['points'])->toBe(['ann' => 1, 'bob' => 0, 'cat' => 1, 'dan' => 0]);
    expect(stepFor($result, 'second'))->toMatchArray([
        'group' => 'votes',
        'outcome' => 'second',
        'changed' => true,
        'void' => false,
    ]);
});

test('Shield alone does nothing and shows as an unused defence', function () {
    $result = resolveRound([['player' => 'ann', 'card' => 'shield']], ['ann' => 1]);

    expect($result['points']['ann'])->toBe(1);
    expect(stepFor($result, 'shield'))->toMatchArray([
        'group' => 'defence',
        'by' => 'ann',
        'outcome' => 'nothing',
        'void' => true,
    ]);
});

test('Double or nothing doubles a right find and costs 1 on a wrong pick', function () {
    $right = resolveRound(
        [['player' => 'ann', 'card' => 'double']],
        ['ann' => 1],
    );
    expect($right['doubles'])->toBe(['ann']);
    expect($right['points']['ann'])->toBe(2);

    $wrong = resolveRound(
        [['player' => 'ann', 'card' => 'double']],
        ['ann' => 3],
        ['totals' => ['ann' => 5]],
    );
    expect($wrong['points']['ann'])->toBe(-1);
    expect($wrong['points']['bob'])->toBe(1);
    expect($wrong['totals']['ann'])->toBe(4);
    expect(stepFor($wrong, 'double'))->toMatchArray(['group' => 'votes', 'outcome' => 'double']);
});

test('Gag alone has no point effect and marks the target gagged', function () {
    $result = resolveRound(
        [['player' => 'ann', 'card' => 'gag', 'target' => 'bob']],
        ['bob' => 1, 'cat' => 1],
    );

    expect($result['gagged'])->toBe(['bob']);
    expect($result['points'])->toBe(['ann' => 0, 'bob' => 1, 'cat' => 1, 'dan' => 0]);
    expect(stepFor($result, 'gag'))->toMatchArray([
        'group' => 'writing',
        'by' => 'ann',
        'target' => 'bob',
        'outcome' => 'gagged',
        'void' => false,
    ]);
});

test('Pickpocket alone takes a random card and respects the hand limit', function () {
    $result = resolveRound(
        [
            ['player' => 'ann', 'card' => 'pickpocket', 'target' => 'bob'],
            ['player' => 'cat', 'card' => 'pickpocket', 'target' => 'bob'],
        ],
        [],
        [
            'hands' => ['ann' => ['shield', 'swap', 'double', 'peek'], 'bob' => ['gag', 'frame'], 'cat' => [], 'dan' => []],
            'random' => function (): float {
                static $rolls = [0.0, 0.5];
                $value = $rolls[0];
                array_shift($rolls);

                return $value;
            },
        ],
    );

    expect($result['steals'][0])->toBe(['play' => 0, 'thief' => 'ann', 'victim' => 'bob', 'card' => 'gag', 'index' => $result['steals'][0]['index']]);
    expect($result['steals'][1])->toBe(['play' => 1, 'thief' => 'cat', 'victim' => 'bob', 'card' => 'frame', 'index' => $result['steals'][1]['index']]);
    expect($result['hands']['bob'])->toBe([]);
    expect($result['hands']['ann'])->toBe(['swap', 'double', 'peek', 'gag']);
    expect($result['hands']['cat'])->toBe(['frame']);
    expect(stepFor($result, 'pickpocket', 'ann'))->toMatchArray([
        'group' => 'after',
        'outcome' => 'stolen',
        'void' => false,
    ]);
});

test('Swap alone moves votes between the two writers', function () {
    $result = resolveRound(
        [['player' => 'ann', 'card' => 'swap', 'target' => 'bob']],
        ['cat' => 2, 'dan' => 3],
    );

    expect($result['names']['ann'])->toBe('bob');
    expect($result['names']['bob'])->toBe('ann');
    expect($result['points']['bob'])->toBe(1);
    expect($result['points']['ann'])->toBe(1);
    expect(stepFor($result, 'swap'))->toMatchArray([
        'group' => 'names',
        'outcome' => 'swapped',
        'void' => false,
    ]);
});

test('Mirror alone does nothing and shows as an unused defence', function () {
    $result = resolveRound([['player' => 'ann', 'card' => 'mirror']]);

    expect(stepFor($result, 'mirror'))->toMatchArray([
        'group' => 'defence',
        'by' => 'ann',
        'outcome' => 'nothing',
        'void' => true,
    ]);
    expect($result['points']['ann'])->toBe(0);
});

test('Disguise alone marks the player disguised without changing the vote', function () {
    $result = resolveRound(
        [['player' => 'ann', 'card' => 'disguise']],
        ['ann' => 1],
    );

    expect($result['disguised'])->toBe(['ann']);
    expect($result['points']['ann'])->toBe(0);
    expect($result['points']['bob'])->toBe(0);
    expect(stepFor($result, 'disguise'))->toMatchArray([
        'group' => 'writing',
        'by' => 'ann',
        'outcome' => 'disguised',
        'void' => false,
    ]);
});

test('Frame alone sends votes on the target answer to the framer', function () {
    $result = resolveRound(
        [['player' => 'ann', 'card' => 'frame', 'target' => 'bob']],
        ['cat' => 3, 'dan' => 4],
    );

    expect($result['framedBy'])->toBe(['bob' => 'ann']);
    expect($result['points']['ann'])->toBe(1);
    expect($result['points']['bob'])->toBe(0);
    expect($result['points']['cat'])->toBe(1);
    expect(stepFor($result, 'frame'))->toMatchArray([
        'group' => 'points',
        'outcome' => 'framed',
        'void' => false,
    ]);
});

// ---------- Hard meetings ----------

test('Mirror against Gag bounces it, and the attacker holding Shield stops the bounce', function () {
    $withShield = resolveRound([
        ['player' => 'ann', 'card' => 'gag', 'target' => 'bob'],
        ['player' => 'bob', 'card' => 'mirror'],
        ['player' => 'ann', 'card' => 'shield'],
    ]);

    expect($withShield['gagged'])->toBe([]);
    expect(stepFor($withShield, 'gag'))->toMatchArray([
        'status' => 'bounced_stopped',
        'final' => 'ann',
        'void' => true,
    ]);
    expect(stepFor($withShield, 'mirror'))->toMatchArray([
        'group' => 'defence',
        'by' => 'bob',
        'outcome' => 'bounced_stopped',
        'void' => false,
    ]);
    expect(stepFor($withShield, 'shield'))->toMatchArray([
        'group' => 'defence',
        'by' => 'ann',
        'outcome' => 'bounced_stopped',
        'void' => false,
    ]);

    $withoutShield = resolveRound([
        ['player' => 'ann', 'card' => 'gag', 'target' => 'bob'],
        ['player' => 'bob', 'card' => 'mirror'],
    ]);
    expect($withoutShield['gagged'])->toBe(['ann']);
    expect(stepFor($withoutShield, 'gag'))->toMatchArray([
        'status' => 'bounced',
        'final' => 'ann',
        'void' => false,
    ]);
});

test('Mirror against Swap still swaps the same two answers', function () {
    $result = resolveRound(
        [
            ['player' => 'ann', 'card' => 'swap', 'target' => 'bob'],
            ['player' => 'bob', 'card' => 'mirror'],
        ],
        ['cat' => 2],
    );

    expect($result['names']['ann'])->toBe('bob');
    expect($result['names']['bob'])->toBe('ann');
    expect($result['points']['bob'])->toBe(1);
    expect(stepFor($result, 'swap'))->toMatchArray([
        'status' => 'bounced',
        'outcome' => 'mirrored_swap',
        'void' => false,
    ]);

    $stopped = resolveRound(
        [
            ['player' => 'ann', 'card' => 'swap', 'target' => 'bob'],
            ['player' => 'bob', 'card' => 'mirror'],
            ['player' => 'ann', 'card' => 'shield'],
        ],
        ['cat' => 2],
    );
    expect($stopped['names']['ann'])->toBe('ann');
    expect($stopped['names']['bob'])->toBe('bob');
    expect($stopped['points']['ann'])->toBe(1);
    expect(stepFor($stopped, 'swap'))->toMatchArray([
        'status' => 'bounced_stopped',
        'void' => true,
    ]);
});

test('two Swaps sharing a player: only the first round the table counts', function () {
    $result = resolveRound([
        ['player' => 'cat', 'card' => 'swap', 'target' => 'bob'],
        ['player' => 'ann', 'card' => 'swap', 'target' => 'bob'],
    ]);

    expect($result['plays'][0])->toMatchArray(['player' => 'ann', 'status' => 'ok']);
    expect($result['plays'][1])->toMatchArray(['player' => 'cat', 'status' => 'fizzled']);
    expect($result['names'])->toBe(['ann' => 'bob', 'bob' => 'ann', 'cat' => 'cat', 'dan' => 'dan']);
    expect(stepFor($result, 'swap', 'cat'))->toMatchArray(['status' => 'fizzled', 'void' => true]);
});

test('Swap plus Frame: Frame acts on the names after Swap', function () {
    $result = resolveRound(
        [
            ['player' => 'ann', 'card' => 'swap', 'target' => 'bob'],
            ['player' => 'cat', 'card' => 'frame', 'target' => 'bob'],
        ],
        ['dan' => 2, 'cat' => 3],
    );

    // ann's answer carries bob's name; votes on it score for the framer cat.
    // bob's answer carries ann's name; votes on it score for ann.
    expect($result['framedBy'])->toBe(['bob' => 'cat']);
    expect($result['points']['cat'])->toBe(1);
    expect($result['points']['ann'])->toBe(1);
    expect($result['points']['bob'])->toBe(0);
    expect($result['points']['dan'])->toBe(0);
});

test('two Frames on one target: only the first counts', function () {
    $result = resolveRound(
        [
            ['player' => 'cat', 'card' => 'frame', 'target' => 'bob'],
            ['player' => 'ann', 'card' => 'frame', 'target' => 'bob'],
        ],
        ['dan' => 3],
    );

    expect($result['framedBy'])->toBe(['bob' => 'ann']);
    expect($result['points']['ann'])->toBe(1);
    expect($result['points']['cat'])->toBe(0);
    expect(stepFor($result, 'frame', 'cat'))->toMatchArray(['status' => 'fizzled', 'void' => true]);
});

test('Disguise beats Gag: the answer stays the AI\'s word for word', function () {
    $result = resolveRound([
        ['player' => 'bob', 'card' => 'disguise'],
        ['player' => 'ann', 'card' => 'gag', 'target' => 'bob'],
    ]);

    expect($result['disguised'])->toBe(['bob']);
    expect($result['gagged'])->toBe([]);
    expect(stepFor($result, 'gag'))->toMatchArray([
        'status' => 'ok',
        'final' => 'bob',
        'outcome' => 'beaten_by_disguise',
        'void' => false,
    ]);
});

test('two Disguises: the first in seat order counts, the other returns to the hand', function () {
    $result = resolveRound(
        [
            ['player' => 'cat', 'card' => 'disguise'],
            ['player' => 'ann', 'card' => 'disguise'],
        ],
        [],
        ['hands' => ['ann' => [], 'bob' => [], 'cat' => [], 'dan' => []]],
    );

    expect($result['disguised'])->toBe(['ann']);
    expect($result['hands']['cat'])->toBe(['disguise']);
    expect(stepFor($result, 'disguise', 'ann'))->toMatchArray(['status' => 'ok', 'outcome' => 'disguised']);
    expect(stepFor($result, 'disguise', 'cat'))->toMatchArray(['status' => 'fizzled', 'void' => true]);

    config(['cards.disguise_once_per_round' => false]);
    $both = resolveRound([
        ['player' => 'cat', 'card' => 'disguise'],
        ['player' => 'ann', 'card' => 'disguise'],
    ]);
    expect($both['disguised'])->toBe(['ann', 'cat']);
});

test('Double at 0 points never makes the total negative', function () {
    $result = resolveRound(
        [['player' => 'ann', 'card' => 'double']],
        ['ann' => 3],
        ['totals' => ['ann' => 0, 'bob' => 2]],
    );

    expect($result['points']['ann'])->toBe(-1);
    expect($result['points']['bob'])->toBe(1);
    expect($result['totals']['ann'])->toBe(0);
    expect($result['totals']['bob'])->toBe(3);
});

test('Pickpocket on an empty hand takes nothing', function () {
    $result = resolveRound(
        [['player' => 'ann', 'card' => 'pickpocket', 'target' => 'bob']],
        [],
        ['hands' => ['ann' => [], 'bob' => []]],
    );

    expect($result['steals'])->toBe([['play' => 0, 'thief' => 'ann', 'victim' => 'bob', 'card' => null]]);
    expect($result['hands']['bob'])->toBe([]);
    expect($result['hands']['ann'])->toBe([]);
    expect(stepFor($result, 'pickpocket'))->toMatchArray(['outcome' => 'empty', 'void' => false]);
});

test('a bounced Pickpocket makes the Mirror holder the thief', function () {
    $result = resolveRound(
        [
            ['player' => 'ann', 'card' => 'pickpocket', 'target' => 'bob'],
            ['player' => 'bob', 'card' => 'mirror'],
        ],
        [],
        [
            'hands' => ['ann' => ['gag', 'peek'], 'bob' => ['frame']],
            'random' => fn (): float => 0.0,
        ],
    );

    expect($result['steals'])->toBe([['play' => 1, 'thief' => 'bob', 'victim' => 'ann', 'card' => 'gag', 'index' => $result['steals'][0]['index']]]);
    expect($result['hands']['ann'])->toBe(['peek']);
    expect($result['hands']['bob'])->toBe(['frame', 'gag']);
    expect(stepFor($result, 'pickpocket'))->toMatchArray(['status' => 'bounced', 'final' => 'ann', 'outcome' => 'stolen']);
});

test('three players: attacks, bounce and Double work without a fourth seat', function () {
    $result = resolveRound(
        [
            ['player' => 'ann', 'card' => 'gag', 'target' => 'bob'],
            ['player' => 'bob', 'card' => 'mirror'],
            ['player' => 'cat', 'card' => 'double'],
        ],
        ['ann' => 1, 'bob' => 1, 'cat' => 2],
        ['players' => ['ann', 'bob', 'cat']],
    );

    expect($result['gagged'])->toBe(['ann']);
    expect($result['doubles'])->toBe(['cat']);
    expect($result['points'])->toBe(['ann' => 2, 'bob' => 1, 'cat' => -1]);
    expect($result['totals'])->toBe(['ann' => 2, 'bob' => 1, 'cat' => 0]);
});

test('a player gets no point from their own vote after Swap or Frame', function () {
    $swap = resolveRound(
        [['player' => 'ann', 'card' => 'swap', 'target' => 'bob']],
        ['ann' => 3],
    );
    expect($swap['points']['ann'])->toBe(0);
    expect($swap['points']['bob'])->toBe(0);

    $frame = resolveRound(
        [['player' => 'ann', 'card' => 'frame', 'target' => 'bob']],
        ['ann' => 3],
    );
    expect($frame['points']['ann'])->toBe(0);
    expect($frame['points']['bob'])->toBe(0);

    $frameAndDouble = resolveRound(
        [
            ['player' => 'ann', 'card' => 'frame', 'target' => 'bob'],
            ['player' => 'ann', 'card' => 'double'],
        ],
        ['ann' => 3],
        ['totals' => ['ann' => 0]],
    );
    expect($frameAndDouble['points']['ann'])->toBe(-1);
    expect($frameAndDouble['totals']['ann'])->toBe(0);
});

test('votes on the voter own answer never score', function () {
    $result = resolveRound(
        [],
        ['bob' => 3, 'ann' => 2],
        ['totals' => ['ann' => 4, 'bob' => 4]],
    );

    expect($result['points'])->toBe(['ann' => 0, 'bob' => 0, 'cat' => 0, 'dan' => 0]);
    expect($result['totals'])->toBe(['ann' => 4, 'bob' => 4, 'cat' => 0, 'dan' => 0]);
});

test('steps come in the fixed order: defences first, then writing, names, points, votes, after', function () {
    $result = resolveRound([
        ['player' => 'ann', 'card' => 'pickpocket', 'target' => 'cat'],
        ['player' => 'bob', 'card' => 'frame', 'target' => 'cat'],
        ['player' => 'cat', 'card' => 'swap', 'target' => 'dan'],
        ['player' => 'dan', 'card' => 'double'],
        ['player' => 'ann', 'card' => 'second'],
        ['player' => 'bob', 'card' => 'disguise'],
        ['player' => 'cat', 'card' => 'gag', 'target' => 'dan'],
        ['player' => 'dan', 'card' => 'peek', 'target' => 'ann'],
        ['player' => 'ann', 'card' => 'shield'],
        ['player' => 'bob', 'card' => 'mirror'],
    ]);

    $cards = array_column($result['steps'], 'card');
    expect($cards)->toBe(['mirror', 'shield', 'peek', 'gag', 'disguise', 'swap', 'frame', 'second', 'double', 'pickpocket']);
    expect(array_column($result['steps'], 'group'))->toBe([
        'defence', 'defence', 'writing', 'writing', 'writing', 'names', 'points', 'votes', 'votes', 'after',
    ]);
});

// ---------- Disguise takes the point of the own right guess ----------

test('Disguise and the own guess: with the switch on and off, with Double or nothing and from last place', function (bool $on, array $cards, array $boost, int $vote, int $points, array $reasons) {
    config(['cards.disguise_no_guess_point' => $on]);
    $plays = array_map(fn (string $card): array => ['player' => 'ann', 'card' => $card], ['disguise', ...$cards]);
    // bob takes the answer of ann for the AI's: that point stays in every case.
    $result = resolveRound($plays, ['ann' => $vote, 'bob' => 2], ['boost' => $boost]);
    expect($result['points']['ann'])->toBe($points + 1);
    expect(array_column($result['reasons']['ann'], 'points', 'kind'))->toEqual([...$reasons, 'taken' => 1]);
})->with([
    'on, right' => [true, [], [], 1, 0, ['disguised' => 0]],
    'off, right' => [false, [], [], 1, 1, ['found' => 1]],
    'on, Double right' => [true, ['double'], [], 1, 0, ['disguised' => 0]],
    'off, Double right' => [false, ['double'], [], 1, 2, ['double_right' => 2]],
    'on, Double wrong' => [true, ['double'], [], 3, -1, ['double_wrong' => -1]],
    'off, Double wrong' => [false, ['double'], [], 3, -1, ['double_wrong' => -1]],
    'on, last place right' => [true, [], ['ann'], 1, 0, ['disguised' => 0]],
    'off, last place right' => [false, [], ['ann'], 1, 2, ['found' => 1, 'last_right' => 1]],
    'on, last place with Double right' => [true, ['double'], ['ann'], 1, 0, ['disguised' => 0]],
    'off, last place with Double right' => [false, ['double'], ['ann'], 1, 3, ['double_right' => 2, 'last_right' => 1]],
]);

test('of two Disguises only the one that works takes the point', function () {
    $result = resolveRound([['player' => 'cat', 'card' => 'disguise'], ['player' => 'ann', 'card' => 'disguise']], ['ann' => 1, 'cat' => 1]);
    expect($result['points']['ann'])->toBe(0)->and($result['points']['cat'])->toBe(1);
});
