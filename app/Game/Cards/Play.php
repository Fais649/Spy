<?php

namespace App\Game\Cards;

/**
 * Whether a player may play a card on a target right now. Returns a reason code, never a sentence.
 */
final class Play
{
    public const OK = 'ok';

    public const UNKNOWN_CARD = 'unknown_card';

    public const RULESET_OFF = 'ruleset_off';

    public const TOO_FEW_PLAYERS = 'too_few_players';

    public const WRONG_STAGE = 'wrong_stage';

    public const NOT_IN_HAND = 'not_in_hand';

    public const ALREADY_PLAYED = 'already_played';

    /** The player has written already: too late for a card that changes or helps the own answer. */
    public const ALREADY_ANSWERED = 'already_answered';

    /** Every player is out as a target (made by the caller, who tries them all). */
    public const NOBODY = 'nobody';

    public const NO_ANSWER_OF_OWN = 'no_answer_of_own';

    public const NOT_ENOUGH_ENERGY = 'not_enough_energy';

    public const TARGET_REQUIRED = 'target_required';

    public const TARGET_NOT_ALLOWED = 'target_not_allowed';

    public const UNKNOWN_TARGET = 'unknown_target';

    public const TARGET_IS_SELF = 'target_is_self';

    public const NO_ANSWER_TARGET = 'no_answer_target';

    public const TARGET_NOT_ANSWERED = 'target_not_answered';

    public const TARGET_ALREADY_ANSWERED = 'target_already_answered';

    public const TARGET_HIT_THIS_ROUND = 'target_hit_this_round';

    public const TARGET_HIT_LAST_ROUND = 'target_hit_last_round';

    /** Cards an asker cannot play because the asker writes no answer of their own. */
    private const ANSWERLESS_CARDS = ['peek', 'disguise', 'swap'];

    /** A second one of these in the same round would do nothing (or, for Peek, comes too late). */
    private const ONCE_PER_ROUND = ['peek', 'disguise', 'second', 'double'];

    /**
     * @param  array{
     *     ruleset: string,
     *     players: array<int, string>,
     *     present?: array<int, string>,
     *     asker?: ?string,
     *     stage: string,
     *     hand: array<int, string>,
     *     energy: int,
     *     plays?: array<int, array{player: string, card: string, target?: ?string}>,
     *     last_round_targets?: array<string, array<int, string>>,
     *     answered?: array<int, string>
     * }  $state
     */
    public static function check(array $state, string $player, string $card, ?string $target = null): string
    {
        $cards = self::cards();
        if (! isset($cards[$card])) {
            return self::UNKNOWN_CARD;
        }
        $definition = $cards[$card];
        $ruleset = $state['ruleset'];
        if (! in_array($ruleset, $definition['rulesets'], true)) {
            return self::RULESET_OFF;
        }
        $players = array_values($state['players']);
        // Disguise counts who is still there when it is played; the other cards who began the round.
        $around = $card === 'disguise' ? array_intersect($players, $state['present'] ?? $players) : $players;
        if (count($around) < (int) $definition['min_players']) {
            return self::TOO_FEW_PLAYERS;
        }
        // 'voting': the answers are shown and this player has not voted yet.
        if ($state['stage'] !== 'writing' && ! ($state['stage'] === 'voting' && ($definition['until'] ?? null) === 'vote')) {
            return self::WRONG_STAGE;
        }
        if (! in_array($card, $state['hand'], true)) {
            return self::NOT_IN_HAND;
        }

        $mine = array_values(array_filter(
            $state['plays'] ?? [],
            fn (array $played): bool => $played['player'] === $player,
        ));

        if (in_array($card, self::ONCE_PER_ROUND, true)) {
            foreach ($mine as $played) {
                if ($played['card'] === $card) {
                    return self::ALREADY_PLAYED;
                }
            }
        }

        $asker = $state['asker'] ?? null;
        if ($asker === $player && in_array($card, self::ANSWERLESS_CARDS, true)) {
            return self::NO_ANSWER_OF_OWN;
        }
        if (in_array($card, ['peek', 'disguise'], true) && in_array($player, $state['answered'] ?? [], true)) {
            return self::ALREADY_ANSWERED;
        }

        $spent = 0;
        foreach ($mine as $played) {
            $spent += (int) ($cards[$played['card']]['cost'] ?? 0);
        }
        if ((int) $state['energy'] - $spent < (int) $definition['cost']) {
            return self::NOT_ENOUGH_ENERGY;
        }

        if (! $definition['needs_target']) {
            if ($target !== null && $target !== '') {
                return self::TARGET_NOT_ALLOWED;
            }

            return self::OK;
        }

        if ($target === null || $target === '') {
            return self::TARGET_REQUIRED;
        }
        if (! in_array($target, $players, true) || ! in_array($target, $state['present'] ?? $players, true)) {
            return self::UNKNOWN_TARGET;
        }
        if ($target === $player) {
            return self::TARGET_IS_SELF;
        }

        $answered = $state['answered'] ?? [];
        if ($card === 'peek') {
            if ($target === $asker) {
                return self::NO_ANSWER_TARGET;
            }
            if (! in_array($target, $answered, true)) {
                return self::TARGET_NOT_ANSWERED;
            }
        } else {
            if (in_array($card, ['gag', 'swap', 'frame'], true) && $target === $asker) {
                return self::NO_ANSWER_TARGET;
            }
            if ($card === 'swap' && config('cards.swap_preview') && ! in_array($target, $answered, true)) {
                return self::TARGET_NOT_ANSWERED;
            }
            if ($card === 'gag' && in_array($target, $answered, true)) {
                return self::TARGET_ALREADY_ANSWERED;
            }
        }

        foreach ($mine as $played) {
            if (($played['target'] ?? null) === $target) {
                return self::TARGET_HIT_THIS_ROUND;
            }
        }
        if (in_array($target, $state['last_round_targets'][$player] ?? [], true)) {
            return self::TARGET_HIT_LAST_ROUND;
        }

        return self::OK;
    }

    /**
     * Energy left for one player this round: the round's energy minus what they have played.
     *
     * @param  array<int, array{player: string, card: string, target?: ?string}>  $plays
     */
    public static function energyLeft(int $roundEnergy, array $plays, string $player): int
    {
        $cards = self::cards();
        $spent = 0;
        foreach ($plays as $played) {
            if ($played['player'] === $player) {
                $spent += (int) ($cards[$played['card']]['cost'] ?? 0);
            }
        }

        return max(0, $roundEnergy - $spent);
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
