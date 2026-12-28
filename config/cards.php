<?php

// Every number of the Spy card rules lives here. No other file may hard-code one.
return [
    // Energy refills every round: start + step per round, never above max, nothing carried over.
    'energy' => [
        'start' => 1,
        'step' => 1,
        'max' => 5,
    ],
    'hand_limit' => 4,
    'cards_per_round' => 1,
    // Last place (alone or shared, only when not everybody is level) draws this many and keeps last_place_keep.
    'last_place_draw' => 2,
    'last_place_keep' => 1,
    // Points to win by default when the Cards switch is on.
    'default_target' => 10,
    // True: only the first Disguise in seat order counts; later ones come back to the hand.
    'disguise_once_per_round' => true,
    'gag_words' => 3,

    // weight: relative chance to be drawn (3 common, 1 rare).
    // needs_target: played on another player.
    // rulesets: cards are off in 'one'.
    // min_players: fewest players around the table for the card to be allowed.
    'cards' => [
        'peek' => [
            'name' => 'Peek',
            'cost' => 1,
            'weight' => 3,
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
            'cost' => 2,
            'weight' => 3,
            'needs_target' => false,
            'rulesets' => ['all', 'auto'],
            'min_players' => 3,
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
