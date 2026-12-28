<?php

namespace App\Game;

/**
 * Points for a closed round. The same rule covers all rulesets; with 'one' the asker is the only voter, with 'all'
 * everyone but the asker answers and everyone votes, with 'auto' (no asker, drawn questions) everyone answers and votes.
 * - 1 for each voter who picked the AI's answer;
 * - 1 to the writer of a human answer for each voter who took it for the AI's.
 * No guess, no point.
 */
final class Scoring
{
    /**
     * @param  array<int, array{voter_id: string, answer_id: int}>  $guesses
     * @param  array<int, string>  $authors  answer id => author id ('AI' for the AI)
     * @return array{points: array<string, int>, found: int}
     */
    public static function score(array $guesses, array $authors): array
    {
        $points = [];
        $found = 0;
        foreach ($guesses as $guess) {
            $author = $authors[$guess['answer_id']] ?? null;
            if ($author === null || $author === $guess['voter_id']) {
                continue;
            }
            if ($author === 'AI') {
                $points[$guess['voter_id']] = ($points[$guess['voter_id']] ?? 0) + 1;
                $found++;
            } else {
                $points[$author] = ($points[$author] ?? 0) + 1;
            }
        }

        return ['points' => $points, 'found' => $found];
    }

    /**
     * The ruleset a round really runs with: 'all' needs three players, else it falls back to 'one'. 'auto' works
     * from two players (each sees the other's answer and the AI's).
     */
    public static function effectiveRuleset(string $wanted, int $players): string
    {
        if ($wanted === 'auto') {
            return 'auto';
        }

        return $wanted === 'all' && $players >= 3 ? 'all' : 'one';
    }

    /** Points to win the host can pick; the first is not the default (that is DEFAULT_TARGET). */
    public const TARGETS = [3, 5, 7, 10, 15];

    public const DEFAULT_TARGET = 5;

    /**
     * Who has won: nobody below the target. When the round that reaches it leaves several players on the same
     * highest total, they all win (a shared win); otherwise the single highest total wins.
     *
     * @param  array<string, int>  $totals
     * @return array<int, string>
     */
    public static function winners(array $totals, int $target): array
    {
        $best = $totals === [] ? 0 : max($totals);
        if ($best < $target) {
            return [];
        }
        $winners = array_keys(array_filter($totals, fn (int $t) => $t === $best));
        sort($winners);

        return $winners;
    }
}
