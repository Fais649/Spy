<?php

namespace App\Game\Cards;

use InvalidArgumentException;

final class Energy
{
    /** Energy available to every player in a round (rounds start at 1). */
    public static function forRound(int $round): int
    {
        if ($round < 1) {
            throw new InvalidArgumentException('Rounds start at 1.');
        }

        /** @var array{start: int, step: int, max: int} $config */
        $config = config('cards.energy');

        return min((int) $config['max'], (int) $config['start'] + ($round - 1) * (int) $config['step']);
    }
}
