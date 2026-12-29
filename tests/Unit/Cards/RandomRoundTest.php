<?php

use App\Game\Cards\Deck;
use App\Game\Cards\Energy;
use App\Game\Cards\Play;
use App\Game\Cards\Resolver;

function cardsSimRandom(int $seed): Closure
{
    $state = ($seed & 0x7FFFFFFF) ?: 1;

    return function () use (&$state): float {
        $state = ($state * 1103515245 + 12345) & 0x7FFFFFFF;

        return $state / 2147483648.0;
    };
}

/**
 * @param  array<int, string>  $items
 * @return array<int, string>
 */
function cardsSimShuffle(array $items, Closure $random): array
{
    $items = array_values($items);
    for ($i = count($items) - 1; $i > 0; $i--) {
        $j = (int) floor($random() * ($i + 1));
        [$items[$i], $items[$j]] = [$items[$j], $items[$i]];
    }

    return $items;
}

test('500 random rounds keep the invariants', function () {
    $players = ['p1', 'p2', 'p3', 'p4', 'p5'];
    $cards = config('cards.cards');
    $handLimit = (int) config('cards.hand_limit');
    $random = cardsSimRandom(20261228);

    $hands = array_fill_keys($players, []);
    $totals = array_fill_keys($players, 0);
    $lastTargets = array_fill_keys($players, []);
    $seenCards = [];
    $totalPlays = 0;

    for ($round = 1; $round <= 500; $round++) {
        $energy = Energy::forRound($round);
        expect($energy)->toBeGreaterThanOrEqual(1);

        // Draw step: everyone draws one (or two and keeps one when last).
        foreach ($players as $player) {
            $drawn = Deck::drawFor($totals, $player, $random);
            expect(count($drawn))->toBeLessThanOrEqual((int) config('cards.last_place_draw'));
            $choice = count($drawn) > 1 ? (int) floor($random() * count($drawn)) : 0;
            $hands[$player] = Deck::addToHand($hands[$player], Deck::keep($drawn, $choice));
            expect(count($hands[$player]))->toBeLessThanOrEqual($handLimit);
        }

        // While writing: a random subset has answered, so Peek and Gag timings get exercised.
        $answered = [];
        foreach ($players as $player) {
            if ($random() < 0.35) {
                $answered[] = $player;
            }
        }

        // Play step: each player tries random cards from their hand through Play::check.
        $plays = [];
        $spent = array_fill_keys($players, 0);
        foreach ($players as $player) {
            $tries = cardsSimShuffle($hands[$player], $random);
            foreach ($tries as $card) {
                if ($random() >= 0.55) {
                    continue;
                }
                $targets = $cards[$card]['needs_target']
                    ? cardsSimShuffle(array_values(array_filter($players, fn (string $p): bool => $p !== $player)), $random)
                    : [null];
                foreach ($targets as $target) {
                    $state = [
                        'ruleset' => 'auto',
                        'players' => $players,
                        'asker' => null,
                        'stage' => 'writing',
                        'hand' => $hands[$player],
                        'energy' => $energy,
                        'plays' => $plays,
                        'last_round_targets' => $lastTargets,
                        'answered' => $answered,
                    ];
                    if (Play::check($state, $player, $card, $target) !== Play::OK) {
                        continue;
                    }
                    $index = array_search($card, $hands[$player], true);
                    unset($hands[$player][$index]);
                    $hands[$player] = array_values($hands[$player]);
                    $plays[] = ['player' => $player, 'card' => $card, 'target' => $target];
                    $spent[$player] += (int) $cards[$card]['cost'];
                    expect($spent[$player])->toBeLessThanOrEqual($energy);
                    expect(Play::energyLeft($energy, $plays, $player))->toBe($energy - $spent[$player]);
                    $seenCards[$card] = true;
                    $totalPlays++;
                    break;
                }
            }
        }
        foreach ($players as $player) {
            expect($energy - $spent[$player])->toBeGreaterThanOrEqual(0);
        }

        // Answers and votes.
        $answers = [['id' => 1, 'author' => 'AI', 'text' => 'ai answer']];
        $ownAnswer = [];
        $id = 2;
        foreach ($players as $player) {
            $answers[] = ['id' => $id, 'author' => $player, 'text' => $player.' answer'];
            $ownAnswer[$player] = $id;
            $id++;
        }
        $votes = [];
        foreach ($players as $voter) {
            $options = array_values(array_filter($answers, fn (array $answer): bool => $answer['id'] !== $ownAnswer[$voter]));
            $pick = $options[(int) floor($random() * count($options))];
            $votes[] = ['voter' => $voter, 'answer' => $pick['id']];
        }

        $input = [
            'players' => $players,
            'asker' => null,
            'plays' => $plays,
            'answers' => $answers,
            'votes' => $votes,
            'hands' => $hands,
            'totals' => $totals,
            'changed' => [],
            'random' => cardsSimRandom($round * 7919),
        ];
        $result = Resolver::resolve($input);

        // The same input gives the same output.
        $secondInput = $input;
        $secondInput['random'] = cardsSimRandom($round * 7919);
        expect(Resolver::resolve($secondInput))->toBe($result);

        // Every point is explained by votes, Double or nothing and Disguise.
        $authors = [];
        foreach ($answers as $answer) {
            $authors[$answer['id']] = $answer['author'];
        }
        $expected = 0;
        foreach ($votes as $vote) {
            $voter = $vote['voter'];
            $author = $authors[$vote['answer']];
            $double = in_array($voter, $result['doubles'], true);
            if ($author === $voter) {
                continue;
            }
            if ($author === 'AI') {
                $expected += in_array($voter, $result['disguised'], true) ? 0 : ($double ? 2 : 1);

                continue;
            }
            if ($double) {
                $expected -= 1;
            }
            $named = $result['names'][$author] ?? $author;
            $scorer = $result['framedBy'][$named] ?? $named;
            if ($scorer === $voter) {
                continue;
            }
            $expected += 1;
        }
        expect(array_sum($result['points']))->toBe($expected);

        foreach ($players as $player) {
            expect($result['totals'][$player])->toBeGreaterThanOrEqual(0);
            expect($result['totals'][$player])->toBe(max(0, $totals[$player] + $result['points'][$player]));
            expect(count($result['hands'][$player]))->toBeLessThanOrEqual($handLimit);
        }

        $hands = $result['hands'];
        $totals = $result['totals'];
        $lastTargets = $result['last_targets'];
    }

    expect($totalPlays)->toBeGreaterThan(200);
    expect(array_keys($seenCards))->toHaveCount(10);
});
