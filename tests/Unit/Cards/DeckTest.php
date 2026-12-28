<?php

use App\Game\Cards\Deck;

function deckRandom(array $values): Closure
{
    $index = 0;

    return function () use (&$index, $values): float {
        return (float) $values[$index++ % count($values)];
    };
}

test('draw follows the rarity weights with the random source passed in', function () {
    // Weights in config order: 1,3,3,3,1,1,1,1,3,1 = total 18; the middle of each card's share.
    $middles = ['peek' => 0.5, 'second' => 2.5, 'shield' => 5.5, 'double' => 8.5, 'gag' => 10.5, 'pickpocket' => 11.5, 'swap' => 12.5, 'mirror' => 13.5, 'disguise' => 15.5, 'frame' => 17.5];
    foreach ($middles as $card => $at) {
        expect(Deck::draw(deckRandom([$at / 18])))->toBe($card);
    }
    expect(Deck::draw(deckRandom([0.0])))->toBe('peek')->and(Deck::draw(deckRandom([0.999])))->toBe('frame');
});

test('draw gives the same cards for the same random values', function () {
    $values = [0.0, 0.1, 0.2, 0.33, 0.5, 0.62, 0.79, 0.999];
    $run = function () use ($values): array {
        $random = deckRandom($values);
        $cards = [];
        foreach ($values as $_) {
            $cards[] = Deck::draw($random);
        }

        return $cards;
    };

    expect($run())->toBe($run());
});

test('common cards are drawn more often than rare cards', function () {
    $state = 12345;
    $random = function () use (&$state): float {
        $state = ($state * 1103515245 + 12345) & 0x7FFFFFFF;

        return $state / 0x80000000;
    };

    $cards = config('cards.cards');
    $counts = [];
    for ($i = 0; $i < 5000; $i++) {
        $card = Deck::draw($random);
        expect($cards)->toHaveKey($card);
        $counts[$card] = ($counts[$card] ?? 0) + 1;
    }

    expect(count($counts))->toBe(10);
    $common = 0;
    $rare = 0;
    foreach ($counts as $card => $count) {
        if ($cards[$card]['weight'] === 1) {
            $rare += $count;
        } else {
            $common += $count;
        }
    }
    // 12 of 18: two common cards for each rare one.
    expect($common / $rare)->toBeGreaterThan(1.8)->toBeLessThan(2.2);
});

test('last place is empty when everybody is level, including round 1', function () {
    expect(Deck::lastPlaces([]))->toBe([]);
    expect(Deck::lastPlaces(['ann' => 0, 'bob' => 0, 'cat' => 0]))->toBe([]);
    expect(Deck::lastPlaces(['ann' => 3, 'bob' => 3]))->toBe([]);
});

test('last place is one player or a shared group below the leaders', function () {
    expect(Deck::lastPlaces(['ann' => 1, 'bob' => 0, 'cat' => 2]))->toBe(['bob']);
    expect(Deck::lastPlaces(['ann' => 1, 'bob' => 0, 'cat' => 0, 'dan' => 2]))->toBe(['bob', 'cat']);
    expect(Deck::lastPlaces(['ann' => 0, 'bob' => 0, 'cat' => 1]))->toBe(['ann', 'bob']);
});

test('last place draws 2 and keeps 1; everybody else draws 1', function () {
    expect(Deck::drawFor(['ann' => 0, 'bob' => 0, 'cat' => 1], 'bob', deckRandom([0.0, 0.99])))->toBe(['peek', 'frame']);
    expect(Deck::drawFor(['ann' => 1, 'bob' => 0, 'cat' => 2], 'ann', deckRandom([0.0, 0.99])))->toBe(['peek']);
    expect(Deck::drawFor(['ann' => 0, 'bob' => 0, 'cat' => 0], 'ann', deckRandom([0.0, 0.99])))->toBe(['peek']);

    $drawn = Deck::drawFor(['ann' => 0, 'bob' => 1, 'cat' => 1], 'ann', deckRandom([0.0, 0.99]));
    expect($drawn)->toHaveCount(2);
    expect(Deck::keep($drawn, 1))->toBe('frame');
    expect(Deck::keep($drawn))->toBe('peek');
});

test('adding to a full hand drops the oldest card so the hand stays at the limit', function () {
    $hand = ['peek', 'second', 'shield', 'double'];
    expect(Deck::addToHand($hand, 'frame'))->toBe(['second', 'shield', 'double', 'frame']);
    expect(Deck::addToHand(['gag'], 'swap'))->toBe(['gag', 'swap']);
    expect(count(Deck::addToHand($hand, 'frame')))->toBe(config('cards.hand_limit'));
});
