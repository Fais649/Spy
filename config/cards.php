<?php

// Every number of the Spy card rules lives here. No other file may hard-code one.
return [
    // Energy refills every round: start + step per round, never above max, nothing carried over.
    'energy' => [
        'start' => 2,
        'step' => 1,
        'max' => 5,
    ],
    'hand_limit' => 4,
    // Cards every player starts a game with, before the first draw.
    'start_hand' => 2,
    'cards_per_round' => 1,
    // Last place (alone or shared, only when not everybody is level) draws this many and keeps one.
    'last_place_draw' => 2,
    // The time the last place takes to choose does not count as time to write, up to this many seconds.
    'last_place_choose_seconds' => 10,
    // Points to win by default when the Cards switch is on.
    'default_target' => 10,
    // Double or nothing: points for a right guess, and points lost for a wrong one.
    'double' => ['right' => 2, 'wrong' => 1],
    // True: one Disguise per round for the whole table. Who plays it first has it; a second one is refused (card and
    // energy stay). Its fewest players are in its own line below.
    'disguise_once_per_round' => true,
    // True: who is in Disguise gets no point for their own right guess in that round, also not the extra ones of Double
    // or nothing and of the last place. A wrong guess with Double or nothing still costs; votes on them count as always.
    'disguise_no_guess_point' => true,
    // How a gagged player must answer, with the word limit (SPY_WORD_LIMIT) on and off.
    'gag' => [
        'word_limit_on' => ['words' => 5, 'exact' => true],
        'word_limit_off' => ['words' => 3, 'exact' => false],
    ],
    // True: Shield and Mirror work by themselves from the hand when a card is played on their player (Mirror first),
    // and cost their energy then; without the energy they do not work. False: they are played face down beforehand.
    'defence_automatic' => true,
    // True: Swap shows the other answer (people's only, already written) before the player decides; one look per card
    // and round.
    'swap_preview' => true,
    // True: in the second half of a game a right guess of the last player (all of them on a shared last place, nobody
    // when all are level) gives last_third_points more in that round. It begins once somebody starts a round with
    // last_third_from (a fraction: 1 of 2) of the points to win, rounded up: 5 of 10.
    'last_third_bonus' => true,
    'last_third_from' => [1, 2],
    'last_third_points' => 1,
    // How long Second guess may look at the votes once everyone has voted.
    'second_guess_seconds' => 10,

    // weight: relative chance to be drawn (3 common, 1 rare).
    // needs_target: played on another player.
    // rulesets: cards are off in 'one'.
    // until 'vote': playable until the player has voted (else only until the answers close).
    // min_players: fewest players around the table for the card to be allowed.
    'cards' => [
        'peek' => [
            'name' => 'Peek',
            'cost' => 2,
            'weight' => 1,
            'needs_target' => true,
            'rulesets' => ['all', 'auto'],
            'min_players' => 3,
        ],
        'second' => [
            'name' => 'Second guess',
            'cost' => 1,
            'weight' => 3,
            'needs_target' => false,
            'rulesets' => ['all', 'auto'],
            'min_players' => 3,
            'until' => 'vote',
        ],
        'shield' => [
            'name' => 'Shield',
            'cost' => 1,
            'weight' => 3,
            'needs_target' => false,
            'rulesets' => ['all', 'auto'],
            'min_players' => 3,
        ],
        'double' => [
            'name' => 'Double or nothing',
            'cost' => 3,
            'weight' => 3,
            'needs_target' => false,
            'rulesets' => ['all', 'auto'],
            'min_players' => 3,
            'until' => 'vote',
        ],
        'gag' => [
            'name' => 'Gag',
            'cost' => 2,
            'weight' => 1,
            'needs_target' => true,
            'rulesets' => ['all', 'auto'],
            'min_players' => 3,
        ],
        'pickpocket' => [
            'name' => 'Pickpocket',
            'cost' => 2,
            'weight' => 1,
            'needs_target' => true,
            'rulesets' => ['all', 'auto'],
            'min_players' => 3,
        ],
        'swap' => [
            'name' => 'Swap',
            'cost' => 3,
            'weight' => 1,
            'needs_target' => true,
            'rulesets' => ['all', 'auto'],
            'min_players' => 3,
        ],
        'mirror' => [
            'name' => 'Mirror',
            'cost' => 3,
            'weight' => 1,
            'needs_target' => false,
            'rulesets' => ['all', 'auto'],
            'min_players' => 3,
        ],
        'disguise' => [
            'name' => 'Disguise',
            'cost' => 4,
            'weight' => 3,
            'needs_target' => false,
            'rulesets' => ['all', 'auto'],
            'min_players' => 4,
        ],
        'frame' => [
            'name' => 'Frame',
            'cost' => 4,
            'weight' => 1,
            'needs_target' => true,
            'rulesets' => ['all', 'auto'],
            'min_players' => 3,
        ],
    ],
];
