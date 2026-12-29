<?php

namespace App\Game\Cards;

use InvalidArgumentException;

final class Deck
{
    /**
     * Draw one card, weighted by rarity, using the caller's random source.
     *
     * @param  callable(): float  $random  returns a float in [0, 1)
     */
    public static function draw(callable $random): string
    {
        $cards = self::cards();
        $total = 0;
        foreach ($cards as $card) {
            $total += (int) $card['weight'];
        }
        if ($total <= 0) {
            throw new InvalidArgumentException('No card has a draw weight.');
        }

        $roll = (float) $random();
        $roll = max(0.0, min(0.999999999, $roll)) * $total;
        $last = null;
        foreach ($cards as $key => $card) {
            $last = $key;
            $roll -= (int) $card['weight'];
            if ($roll < 0) {
                return $key;
            }
        }

        return (string) $last;
    }

    /**
     * Players tied for the lowest total; empty when everybody is level (so nobody does in round 1).
     *
     * @param  array<string, int>  $totals
     * @return array<int, string>
     */
    public static function lastPlaces(array $totals): array
    {
        if ($totals === []) {
            return [];
        }
        $low = min($totals);
        $atLow = [];
        foreach ($totals as $player => $points) {
            if ($points === $low) {
                $atLow[] = (string) $player;
            }
        }
        if (count($atLow) === count($totals)) {
            return [];
        }

        return $atLow;
    }

    /** The leader's points from which the last places score more, in a game to `target` (half of it, rounded up); null when that rule is off. */
    public static function boostFrom(int $target): ?int
    {
        if (! config('cards.last_third_bonus')) {
            return null;
        }
        [$part, $of] = config('cards.last_third_from');

        return intdiv($target * $part + $of - 1, $of);
    }

    /**
     * The players whose right guess gives more this round: the last places, once somebody has enough points.
     *
     * @param  array<string, int>  $totals  every player of the round, before it
     * @return array<int, string>
     */
    public static function boosted(array $totals, int $target): array
    {
        $from = self::boostFrom($target);

        return $from === null || $totals === [] || max($totals) < $from ? [] : self::lastPlaces($totals);
    }

    /**
     * Cards offered to one player at the draw step: 2 for last place (alone or shared), else 1.
     *
     * @param  array<string, int>  $totals
     * @param  callable(): float  $random
     * @return array<int, string>
     */
    public static function drawFor(array $totals, string $player, callable $random): array
    {
        $isLast = in_array($player, self::lastPlaces($totals), true);
        $count = $isLast ? (int) config('cards.last_place_draw') : (int) config('cards.cards_per_round');
        $drawn = [];
        for ($i = 0; $i < $count; $i++) {
            $drawn[] = self::draw($random);
        }

        return $drawn;
    }

    /**
     * The card kept from the draw; last place picks one of two.
     *
     * @param  array<int, string>  $drawn
     */
    public static function keep(array $drawn, int $choice = 0): string
    {
        if (! array_key_exists($choice, $drawn)) {
            throw new InvalidArgumentException('There is no drawn card at that choice.');
        }

        return $drawn[$choice];
    }

    /**
     * Adds a card to a hand, dropping the oldest cards while the hand is over the limit.
     *
     * @param  array<int, string>  $hand
     * @return array<int, string>
     */
    public static function addToHand(array $hand, string $card): array
    {
        $hand = array_values($hand);
        $hand[] = $card;
        $limit = (int) config('cards.hand_limit');
        while (count($hand) > $limit) {
            array_shift($hand);
        }

        return $hand;
    }

    /**
     * @return array<string, array{name: string, cost: int, weight: int, needs_target: bool, rulesets: array<int, string>, min_players: int}>
     */
    private static function cards(): array
    {
        /** @var array<string, array{name: string, cost: int, weight: int, needs_target: bool, rulesets: array<int, string>, min_players: int}> $cards */
        $cards = config('cards.cards');

        return $cards;
    }
}
