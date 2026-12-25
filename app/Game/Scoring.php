<?php

namespace App\Game;

/**
 * Points for a closed round. The same rule covers both rulesets; with 'one' the asker is the only voter.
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

    /** The ruleset a round really runs with: 'all' needs three players, else it falls back to 'one'. */
    public static function effectiveRuleset(string $wanted, int $players): string
    {
        return $wanted === 'all' && $players >= 3 ? 'all' : 'one';
    }
}
