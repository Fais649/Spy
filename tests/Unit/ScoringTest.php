<?php

use App\Game\RoomCode;
use App\Game\Scoring;

// answer ids: 1 = AI, 2 = ann, 3 = bob, 4 = cat
$authors = [1 => 'AI', 2 => 'ann', 3 => 'bob', 4 => 'cat'];

test('one guesses: the asker finds the AI and scores', function () use ($authors) {
    expect(Scoring::score([['voter_id' => 'ask', 'answer_id' => 1]], $authors))
        ->toBe(['points' => ['ask' => 1], 'found' => 1]);
});

test('one guesses: a wrong pick scores for the writer of that answer', function () use ($authors) {
    expect(Scoring::score([['voter_id' => 'ask', 'answer_id' => 3]], $authors))
        ->toBe(['points' => ['bob' => 1], 'found' => 0]);
});

test('everyone guesses: a point per finder and a point to a writer per player fooled', function () use ($authors) {
    $guesses = [
        ['voter_id' => 'ask', 'answer_id' => 1],
        ['voter_id' => 'ann', 'answer_id' => 3],
        ['voter_id' => 'bob', 'answer_id' => 1],
        ['voter_id' => 'cat', 'answer_id' => 3],
    ];
    expect(Scoring::score($guesses, $authors))->toBe(['points' => ['ask' => 1, 'bob' => 3], 'found' => 2]);
});

test('no guess, no point; nobody finding it means it got away', function () use ($authors) {
    expect(Scoring::score([], $authors))->toBe(['points' => [], 'found' => 0]);
    expect(Scoring::score([['voter_id' => 'ann', 'answer_id' => 4]], $authors)['found'])->toBe(0);
});

test('a pick of the own answer never scores', function () use ($authors) {
    expect(Scoring::score([['voter_id' => 'bob', 'answer_id' => 3]], $authors))->toBe(['points' => [], 'found' => 0]);
});

test('everyone guesses needs three players, else it falls back to one guesses', function () {
    expect(Scoring::effectiveRuleset('all', 3))->toBe('all');
    expect(Scoring::effectiveRuleset('all', 2))->toBe('one');
    expect(Scoring::effectiveRuleset('one', 6))->toBe('one');
});

test('room codes use four characters without look-alikes', function () {
    foreach (range(1, 200) as $_) {
        $code = RoomCode::random();
        expect($code)->toMatch('/^[ACDEFGHJKLMNPQRTUVWXY34679]{4}$/');
    }
    expect(RoomCode::ALPHABET)->not->toContain('0')->not->toContain('O')->not->toContain('1')->not->toContain('I')
        ->not->toContain('5')->not->toContain('S')->not->toContain('2')->not->toContain('Z')->not->toContain('8')->not->toContain('B');
    expect(RoomCode::normalize(' kx7q '))->toBe('KX7Q');
    expect(RoomCode::normalize('KXO7'))->toBeNull();
});
