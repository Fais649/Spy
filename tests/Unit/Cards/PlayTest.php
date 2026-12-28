<?php

use App\Game\Cards\Play;

function playState(array $overrides = []): array
{
    return array_merge([
        'ruleset' => 'all',
        'players' => ['ann', 'bob', 'cat', 'dan'],
        'asker' => null,
        'stage' => 'writing',
        'hand' => ['peek', 'second', 'shield', 'double', 'gag', 'pickpocket', 'swap', 'mirror', 'disguise', 'frame'],
        'energy' => 5,
        'plays' => [],
        'last_round_targets' => [],
        'answered' => [],
    ], $overrides);
}

test('every card may be played in a valid state', function () {
    $cases = [
        ['peek', 'bob', ['hand' => ['peek'], 'answered' => ['bob']]],
        ['second', null, ['hand' => ['second']]],
        ['shield', null, ['hand' => ['shield']]],
        ['double', null, ['hand' => ['double']]],
        ['gag', 'bob', ['hand' => ['gag']]],
        ['pickpocket', 'bob', ['hand' => ['pickpocket']]],
        ['swap', 'bob', ['hand' => ['swap'], 'answered' => ['bob']]],
        ['mirror', null, ['hand' => ['mirror']]],
        ['disguise', null, ['hand' => ['disguise']]],
        ['frame', 'bob', ['hand' => ['frame']]],
    ];

    foreach ($cases as [$card, $target, $extra]) {
        expect(Play::check(playState($extra), 'ann', $card, $target))->toBe(Play::OK);
    }
});

test('unknown cards, ruleset one, small tables, wrong stage and missing cards are refused', function () {
    expect(Play::check(playState(), 'ann', 'nope'))->toBe(Play::UNKNOWN_CARD);
    expect(Play::check(playState(['ruleset' => 'one']), 'ann', 'gag', 'bob'))->toBe(Play::RULESET_OFF);
    expect(Play::check(playState(['ruleset' => 'bogus']), 'ann', 'gag', 'bob'))->toBe(Play::RULESET_OFF);
    expect(Play::check(playState(['players' => ['ann', 'bob', 'cat']]), 'ann', 'disguise'))->toBe(Play::TOO_FEW_PLAYERS);
    expect(Play::check(playState(['players' => ['ann', 'bob', 'cat']]), 'ann', 'gag', 'bob'))->toBe(Play::OK);
    expect(Play::check(playState(['stage' => 'locked']), 'ann', 'gag', 'bob'))->toBe(Play::WRONG_STAGE);
    expect(Play::check(playState(['stage' => 'closed']), 'ann', 'shield'))->toBe(Play::WRONG_STAGE);
    expect(Play::check(playState(['hand' => ['peek']]), 'ann', 'gag', 'bob'))->toBe(Play::NOT_IN_HAND);
});

test('energy left must cover the cost and other players do not spend yours', function () {
    expect(Play::check(playState(['hand' => ['frame'], 'energy' => 3]), 'ann', 'frame', 'bob'))->toBe(Play::NOT_ENOUGH_ENERGY);
    expect(Play::check(playState(['hand' => ['frame'], 'energy' => 4]), 'ann', 'frame', 'bob'))->toBe(Play::OK);

    $spent = playState([
        'hand' => ['frame'],
        'energy' => 5,
        'plays' => [['player' => 'ann', 'card' => 'swap', 'target' => 'bob']],
    ]);
    expect(Play::check($spent, 'ann', 'frame', 'cat'))->toBe(Play::NOT_ENOUGH_ENERGY);

    $other = playState([
        'hand' => ['frame'],
        'energy' => 5,
        'plays' => [['player' => 'cat', 'card' => 'swap', 'target' => 'bob']],
    ]);
    expect(Play::check($other, 'ann', 'frame', 'cat'))->toBe(Play::OK);
});

test('one card per round on the same player, but another player or another round target is fine', function () {
    $state = playState([
        'hand' => ['gag', 'pickpocket', 'swap'],
        'energy' => 5,
        'plays' => [['player' => 'ann', 'card' => 'gag', 'target' => 'bob']],
        'answered' => ['cat'],
    ]);
    expect(Play::check($state, 'ann', 'pickpocket', 'bob'))->toBe(Play::TARGET_HIT_THIS_ROUND);
    expect(Play::check($state, 'ann', 'swap', 'cat'))->toBe(Play::OK);

    $otherPlayer = playState([
        'hand' => ['pickpocket'],
        'plays' => [['player' => 'cat', 'card' => 'gag', 'target' => 'bob']],
    ]);
    expect(Play::check($otherPlayer, 'ann', 'pickpocket', 'bob'))->toBe(Play::OK);
});

test('a player cannot hit the same target two rounds in a row', function () {
    $state = playState([
        'hand' => ['gag'],
        'last_round_targets' => ['ann' => ['bob']],
    ]);
    expect(Play::check($state, 'ann', 'gag', 'bob'))->toBe(Play::TARGET_HIT_LAST_ROUND);
    expect(Play::check($state, 'ann', 'gag', 'cat'))->toBe(Play::OK);
    expect(Play::check($state, 'cat', 'gag', 'bob'))->toBe(Play::OK);
});

test('peek needs an answered player, is once per round and follows the target hit rules', function () {
    expect(Play::check(playState(['hand' => ['peek']]), 'ann', 'peek', 'bob'))->toBe(Play::TARGET_NOT_ANSWERED);
    expect(Play::check(playState(['hand' => ['peek'], 'answered' => ['bob']]), 'ann', 'peek', 'bob'))->toBe(Play::OK);
    expect(Play::check(playState(['hand' => ['peek'], 'answered' => ['bob'], 'asker' => 'bob']), 'ann', 'peek', 'bob'))->toBe(Play::NO_ANSWER_TARGET);
    expect(Play::check(playState(['hand' => ['peek'], 'answered' => ['bob']]), 'ann', 'peek', 'ann'))->toBe(Play::TARGET_IS_SELF);

    $again = playState([
        'hand' => ['peek'],
        'answered' => ['bob'],
        'plays' => [['player' => 'ann', 'card' => 'peek', 'target' => 'bob']],
    ]);
    expect(Play::check($again, 'ann', 'peek', 'cat'))->toBe(Play::ALREADY_PLAYED);

    $lastRound = playState([
        'hand' => ['peek'],
        'answered' => ['bob'],
        'last_round_targets' => ['ann' => ['bob']],
    ]);
    expect(Play::check($lastRound, 'ann', 'peek', 'bob'))->toBe(Play::TARGET_HIT_LAST_ROUND);
});

test('disguise is once per player per round and needs four players', function () {
    $again = playState([
        'hand' => ['disguise'],
        'plays' => [['player' => 'ann', 'card' => 'disguise']],
    ]);
    expect(Play::check($again, 'ann', 'disguise'))->toBe(Play::ALREADY_PLAYED);
    expect(Play::check(playState(['hand' => ['disguise'], 'players' => ['ann', 'bob', 'cat']]), 'ann', 'disguise'))->toBe(Play::TOO_FEW_PLAYERS);
});

test('the asker plays no card that needs their own answer', function () {
    foreach (['peek', 'disguise', 'swap'] as $card) {
        $state = playState(['hand' => [$card], 'asker' => 'ann', 'answered' => ['bob']]);
        expect(Play::check($state, 'ann', $card, $card === 'disguise' ? null : 'bob'))->toBe(Play::NO_ANSWER_OF_OWN);
    }
});

test('answer targets cannot be the asker, except for pickpocket', function () {
    $state = playState(['asker' => 'dan', 'answered' => ['bob']]);
    expect(Play::check($state, 'ann', 'gag', 'dan'))->toBe(Play::NO_ANSWER_TARGET);
    expect(Play::check($state, 'ann', 'swap', 'dan'))->toBe(Play::NO_ANSWER_TARGET);
    expect(Play::check($state, 'ann', 'frame', 'dan'))->toBe(Play::NO_ANSWER_TARGET);
    expect(Play::check($state, 'ann', 'peek', 'dan'))->toBe(Play::NO_ANSWER_TARGET);
    expect(Play::check($state, 'ann', 'pickpocket', 'dan'))->toBe(Play::OK);
});

test('gag is refused once the target has answered', function () {
    expect(Play::check(playState(['hand' => ['gag'], 'answered' => ['bob']]), 'ann', 'gag', 'bob'))->toBe(Play::TARGET_ALREADY_ANSWERED);
    expect(Play::check(playState(['hand' => ['swap'], 'answered' => ['bob']]), 'ann', 'swap', 'bob'))->toBe(Play::OK);
    expect(Play::check(playState(['hand' => ['frame'], 'answered' => ['bob']]), 'ann', 'frame', 'bob'))->toBe(Play::OK);
});

test('targets are required, valid, not self, and refused on untargeted cards', function () {
    $state = playState();
    expect(Play::check($state, 'ann', 'gag'))->toBe(Play::TARGET_REQUIRED);
    expect(Play::check($state, 'ann', 'gag', 'zed'))->toBe(Play::UNKNOWN_TARGET);
    expect(Play::check($state, 'ann', 'gag', 'ann'))->toBe(Play::TARGET_IS_SELF);
    expect(Play::check($state, 'ann', 'shield', 'bob'))->toBe(Play::TARGET_NOT_ALLOWED);
    expect(Play::check($state, 'ann', 'double', 'ann'))->toBe(Play::TARGET_NOT_ALLOWED);
    expect(Play::check($state, 'ann', 'mirror', null))->toBe(Play::OK);
});

test('energyLeft subtracts only that player\'s plays', function () {
    $plays = [
        ['player' => 'ann', 'card' => 'swap', 'target' => 'bob'],
        ['player' => 'ann', 'card' => 'shield'],
        ['player' => 'cat', 'card' => 'frame', 'target' => 'bob'],
    ];
    expect(Play::energyLeft(5, $plays, 'ann'))->toBe(1);
    expect(Play::energyLeft(5, $plays, 'cat'))->toBe(1);
    expect(Play::energyLeft(5, $plays, 'bob'))->toBe(5);
});
