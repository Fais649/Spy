<?php

namespace App\Game\Cards;

/** The rules answer with codes; these are the short sentences the players read. */
final class Words
{
    public static function why(string $code, ?string $card = null): string
    {
        $rule = config("cards.cards.$card") ?? [];

        return match ($code) {
            Play::NOT_ENOUGH_ENERGY => 'Needs '.($rule['cost'] ?? 'more').' energy',
            Play::TOO_FEW_PLAYERS => 'Needs '.($rule['min_players'] ?? 'more').' players',
            Play::RULESET_OFF, 'no_cards' => 'No cards in this round',
            Play::WRONG_STAGE => 'The answers are closed',
            Play::NOT_IN_HAND, Play::UNKNOWN_CARD => 'This card is not in your hand',
            Play::ALREADY_PLAYED => 'Played already',
            Play::ALREADY_ANSWERED => 'You have written already',
            Play::NO_ANSWER_OF_OWN => 'You ask: no answer of yours',
            Play::TARGET_REQUIRED => 'Choose a player first',
            Play::TARGET_NOT_ALLOWED => 'This card is not played on a player',
            Play::UNKNOWN_TARGET => 'Not in this round',
            Play::TARGET_IS_SELF => 'Not on yourself',
            Play::NO_ANSWER_TARGET => 'Asks, no answer',
            Play::TARGET_NOT_ANSWERED => 'Has not written yet',
            Play::TARGET_ALREADY_ANSWERED => 'Has written already',
            Play::TARGET_HIT_THIS_ROUND => 'One card on them per round',
            Play::TARGET_HIT_LAST_ROUND => 'You hit them last round',
            Play::NOBODY => 'Nobody you can pick',
            'automatic' => 'This card works by itself',
            'choosing' => 'Choose from your drawn cards first',
            'left' => 'You left this round',
            'nothing_to_choose' => 'There is nothing to choose',
            'look_first' => 'Look at the answer first',
            'looked_already' => 'You have looked at another answer with this card this round',
            'no_look' => 'This card shows no answer',
            // Says that it is taken, not by whom.
            'disguise_taken' => 'Only one Disguise works per round, and one is in play already. Your card and your energy are back.',
            'stays_played' => 'This card stays played',
            'no_second' => 'The time to change your vote is over',
            'no_such_answer' => 'There is no such answer',
            'own_answer' => 'You cannot pick your own answer',
            'gag' => 'Somebody played Gag on you: answer in '.self::gag().'.',
            default => 'This card cannot be played now',
        };
    }

    /** The one line on a card: what it does, as the switches in config/cards.php have it now. */
    public static function text(string $card): string
    {
        $automatic = (bool) config('cards.defence_automatic');

        return match ($card) {
            'peek' => 'See one answer before you write.',
            'second' => 'See the votes, change yours once.',
            'shield' => $automatic ? 'Works from your hand: stops a card played on you.' : 'Stops a card played on you.',
            'mirror' => $automatic ? 'Works from your hand: a card played on you hits its player.' : 'A card played on you hits its player.',
            'double' => 'Right: '.config('cards.double.right').' points. Wrong: lose '.config('cards.double.wrong').'.',
            'gag' => 'They answer in '.self::gag().'.',
            'pickpocket' => 'Take a random card from them.',
            'swap' => config('cards.swap_preview') ? 'See their answer. Then your two answers may change names.' : 'Your answer and theirs change names.',
            'disguise' => "Your answer is the AI's.".(config('cards.disguise_no_guess_point') ? ' Your own guess gives no point this round.' : ''),
            'frame' => 'Votes on their answer score for you.',
            default => '',
        };
    }

    /** The line when the last places begin to score more. */
    public static function boost(): string
    {
        return 'Last place: a right guess gives '.(1 + (int) config('cards.last_third_points')).' points now.';
    }

    /** Why a card did nothing, for the reveal. */
    public static function nothing(string $outcome, string $card): string
    {
        return match (true) {
            $outcome === 'empty' => 'The hand was empty: nothing to take.',
            $outcome === 'too_late' => 'Mirror sent it back, but that answer was already written: no effect.',
            $outcome === 'no_human_answer' => 'There was no answer of their own to see.',
            $card === 'swap' => 'One of them was already in a Swap: no effect.',
            $card === 'frame' => 'Somebody framed them first: no effect.',
            default => 'No effect.',
        };
    }

    public static function gag(): string
    {
        $gag = CardTable::gagRule();

        return ($gag['exact'] ? 'exactly ' : 'at most ').$gag['words'].' words';
    }
}
