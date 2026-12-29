<?php

use App\Game\Cards\Energy;

test('energy starts at the set number, rises by step each round and stops at the maximum', function () {
    expect(array_map(Energy::forRound(...), [1, 2, 3, 4, 5, 50]))->toBe([2, 3, 4, 5, 5, 5]);
    config(['cards.energy.start' => 1]);
    expect(array_map(Energy::forRound(...), [1, 2, 3, 4, 5, 6, 50]))->toBe([1, 2, 3, 4, 5, 5, 5]);
});

test('energy rejects rounds below 1', function () {
    expect(fn () => Energy::forRound(0))->toThrow(InvalidArgumentException::class);
    expect(fn () => Energy::forRound(-3))->toThrow(InvalidArgumentException::class);
});

test('config/cards.php holds all ten cards and every rule number', function () {
    $cards = config('cards.cards');
    expect(array_keys($cards))->toBe([
        'peek', 'second', 'shield', 'double', 'gag',
        'pickpocket', 'swap', 'mirror', 'disguise', 'frame',
    ]);

    $costs = [
        'peek' => 2, 'second' => 1, 'shield' => 1, 'double' => 3, 'gag' => 2,
        'pickpocket' => 2, 'swap' => 3, 'mirror' => 3, 'disguise' => 4, 'frame' => 4,
    ];
    $weights = [
        'peek' => 1, 'second' => 3, 'shield' => 3, 'double' => 3, 'gag' => 1,
        'pickpocket' => 1, 'swap' => 1, 'mirror' => 1, 'disguise' => 3, 'frame' => 1,
    ];
    $targets = [
        'peek' => true, 'second' => false, 'shield' => false, 'double' => false, 'gag' => true,
        'pickpocket' => true, 'swap' => true, 'mirror' => false, 'disguise' => false, 'frame' => true,
    ];

    foreach ($cards as $key => $card) {
        expect($card)->toHaveKeys(['name', 'cost', 'weight', 'needs_target', 'rulesets', 'min_players']);
        expect($card['cost'])->toBe($costs[$key]);
        expect($card['weight'])->toBe($weights[$key]);
        expect($card['needs_target'])->toBe($targets[$key]);
        expect($card['rulesets'])->toBe(['all', 'auto']);
        expect($card['rulesets'])->not->toContain('one');
        expect($card['min_players'])->toBeGreaterThanOrEqual(3);
    }
    expect($cards['disguise']['min_players'])->toBe(4);

    expect(config('cards.energy'))->toBe(['start' => 2, 'step' => 1, 'max' => 5]);
    expect(config('cards.hand_limit'))->toBe(4);
    expect(config('cards.cards_per_round'))->toBe(1);
    expect(config('cards.last_place_draw'))->toBe(2);
    expect(config('cards.double'))->toBe(['right' => 2, 'wrong' => 1]);
    expect(config('cards.default_target'))->toBe(10);
    expect(config('cards.disguise_once_per_round'))->toBeTrue();
    expect(config('cards.gag'))->toBe(['word_limit_on' => ['words' => 5, 'exact' => true], 'word_limit_off' => ['words' => 3, 'exact' => false]]);
    expect(config('cards.defence_automatic'))->toBeTrue();
    expect(config('cards.swap_preview'))->toBeTrue();
    expect(config('cards.last_third_bonus'))->toBeTrue()->and(config('cards.last_third_from'))->toBe([1, 2]);
    expect(config('cards.disguise_no_guess_point'))->toBeTrue();
});
