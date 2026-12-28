<?php

namespace App\Game\Cards;

use InvalidArgumentException;

/**
 * Resolves every played card of one round.
 *
 * Fixed order: Shield and Mirror first (Mirror then Shield per attack), then while writing
 * (Peek, Gag, Disguise), names (Swap), points (Frame), votes (Second guess, Double or nothing),
 * after the round (Pickpocket).
 */
final class Resolver
{
    /** One order for every card. */
    public const ORDER = ['mirror', 'shield', 'peek', 'gag', 'disguise', 'swap', 'frame', 'second', 'double', 'pickpocket'];

    /** Cards played on someone that Shield and Mirror can act on. */
    public const ATTACKS = ['gag', 'swap', 'frame', 'pickpocket'];

    /** Reveal groups in order; Mirror and Shield have their own group ("defence") first. */
    public const GROUPS = [
        'writing' => ['peek', 'gag', 'disguise'],
        'names' => ['swap'],
        'points' => ['frame'],
        'votes' => ['second', 'double'],
        'after' => ['pickpocket'],
    ];

    /**
     * @param  array{
     *     players?: array<int, string>,
     *     asker?: ?string,
     *     plays?: array<int, array{player: string, card: string, target?: ?string}>,
     *     answers?: array<int, array{id: int|string, author: string, text?: string}>,
     *     votes?: array<int, array{voter: string, answer: int|string}>,
     *     hands?: array<string, array<int, string>>,
     *     totals?: array<string, int>,
     *     changed?: array<int, string>,
     *     random?: callable(): float
     * }  $input
     * @return array{
     *     plays: array<int, array{player: string, card: string, target: ?string, final: ?string, status: string, outcome: string, bouncer: ?string}>,
     *     gagged: array<int, string>,
     *     disguised: array<int, string>,
     *     names: array<string, string>,
     *     framedBy: array<string, string>,
     *     doubles: array<int, string>,
     *     seconds: array<int, string>,
     *     peeks: array<int, array{player: string, target: ?string}>,
     *     steals: array<int, array{play: int, thief: string, victim: string, card: ?string}>,
     *     hands: array<string, array<int, string>>,
     *     last_targets: array<string, array<int, string>>,
     *     steps: array<int, array<string, mixed>>,
     *     points: array<string, int>,
     *     totals: array<string, int>
     * }
     */
    public static function resolve(array $input): array
    {
        $players = array_values(array_map('strval', $input['players'] ?? []));
        $seat = array_flip($players);

        $hands = [];
        foreach ($players as $id) {
            $hands[$id] = array_values(array_map('strval', $input['hands'][$id] ?? []));
        }
        foreach (($input['hands'] ?? []) as $id => $hand) {
            $hands[(string) $id] ??= array_values(array_map('strval', $hand));
        }

        $plays = self::sortPlays($input['plays'] ?? [], $seat, count($players));

        $used = self::applyDefences($plays);

        $once = (bool) config('cards.disguise_once_per_round');
        $disguised = [];
        $disguiseTaken = false;
        foreach ($plays as $i => $play) {
            if ($play['card'] !== 'disguise') {
                continue;
            }
            if ($once && $disguiseTaken) {
                $plays[$i]['status'] = 'fizzled';
                $plays[$i]['outcome'] = 'fizzled';
                $hands[$play['player']] = Deck::addToHand($hands[$play['player']] ?? [], 'disguise');

                continue;
            }
            $disguiseTaken = true;
            $disguised[$play['player']] = true;
            $plays[$i]['outcome'] = 'disguised';
        }

        $gagged = [];
        $doubles = [];
        $seconds = [];
        $peeks = [];
        foreach ($plays as $i => $play) {
            switch ($play['card']) {
                case 'gag':
                    if (in_array($play['status'], ['stopped', 'bounced_stopped'], true)) {
                        $plays[$i]['outcome'] = $play['status'];
                        break;
                    }
                    $final = $play['final'];
                    if ($final === null) {
                        break;
                    }
                    if (isset($disguised[$final])) {
                        $plays[$i]['outcome'] = 'beaten_by_disguise';
                    } else {
                        $gagged[$final] = true;
                        $plays[$i]['outcome'] = 'gagged';
                    }
                    break;
                case 'peek':
                    $peeks[] = ['player' => $play['player'], 'target' => $play['target']];
                    $plays[$i]['outcome'] = ($play['target'] !== null && isset($disguised[$play['target']])) ? 'no_human_answer' : 'peeked';
                    break;
                case 'double':
                    $doubles[$play['player']] = true;
                    $plays[$i]['outcome'] = 'double';
                    break;
                case 'second':
                    $seconds[$play['player']] = true;
                    $plays[$i]['outcome'] = 'second';
                    break;
            }
        }

        [$names, $plays] = self::applySwaps($plays, $players);

        $framedBy = [];
        foreach ($plays as $i => $play) {
            if ($play['card'] !== 'frame') {
                continue;
            }
            if (in_array($play['status'], ['stopped', 'bounced_stopped'], true)) {
                $plays[$i]['outcome'] = $play['status'];

                continue;
            }
            $bounced = $play['status'] === 'bounced';
            $framer = $bounced ? $play['bouncer'] : $play['player'];
            $victim = $bounced ? $play['player'] : $play['target'];
            if ($framer === null || $victim === null) {
                continue;
            }
            if (isset($framedBy[$victim])) {
                $plays[$i]['status'] = 'fizzled';
                $plays[$i]['outcome'] = 'fizzled';

                continue;
            }
            $framedBy[$victim] = $framer;
            $plays[$i]['outcome'] = $bounced ? 'mirrored_frame' : 'framed';
        }

        $points = self::score($input, $players, $hands, $names, $framedBy, $doubles);

        $before = $input['totals'] ?? [];
        $totals = [];
        foreach (array_unique(array_merge($players, array_keys($points), array_keys($before))) as $raw) {
            $id = (string) $raw;
            $totals[$id] = max(0, (int) ($before[$id] ?? 0) + ($points[$id] ?? 0));
        }

        $steals = self::pickpockets($plays, $hands, $input['random'] ?? null);

        $lastTargets = [];
        foreach ($players as $id) {
            $lastTargets[$id] = [];
        }
        foreach ($plays as $play) {
            if ($play['target'] === null) {
                continue;
            }
            $lastTargets[$play['player']] ??= [];
            $lastTargets[$play['player']][] = $play['target'];
        }
        foreach ($lastTargets as $id => $targets) {
            $lastTargets[$id] = array_values(array_unique($targets));
        }

        $steps = self::steps($plays, $used, $input['changed'] ?? []);

        $resolved = [];
        foreach ($plays as $play) {
            $resolved[] = [
                'player' => $play['player'],
                'card' => $play['card'],
                'target' => $play['target'],
                'final' => $play['final'],
                'status' => $play['status'],
                'outcome' => $play['outcome'] ?? $play['status'],
                'bouncer' => $play['bouncer'],
            ];
        }

        return [
            'plays' => $resolved,
            'gagged' => array_map('strval', array_keys($gagged)),
            'disguised' => array_map('strval', array_keys($disguised)),
            'names' => $names,
            'framedBy' => $framedBy,
            'doubles' => array_map('strval', array_keys($doubles)),
            'seconds' => array_map('strval', array_keys($seconds)),
            'peeks' => $peeks,
            'steals' => $steals,
            'hands' => $hands,
            'last_targets' => $lastTargets,
            'steps' => $steps,
            'points' => $points,
            'totals' => $totals,
        ];
    }

    /**
     * @param  array<int, array{player: string, card: string, target?: ?string}>  $input
     * @param  array<string, int>  $seat
     * @return array<int, array{player: string, card: string, target: ?string, final: ?string, bouncer: ?string, status: string, outcome: ?string, order: int, seat: int, index: int}>
     */
    private static function sortPlays(array $input, array $seat, int $playerCount): array
    {
        $plays = [];
        foreach ($input as $index => $play) {
            $card = (string) $play['card'];
            $order = array_search($card, self::ORDER, true);
            if ($order === false) {
                continue;
            }
            $by = (string) $play['player'];
            $target = isset($play['target']) ? (string) $play['target'] : null;
            $plays[] = [
                'player' => $by,
                'card' => $card,
                'target' => $target,
                'final' => $target,
                'bouncer' => null,
                'status' => 'ok',
                'outcome' => null,
                'order' => $order,
                'seat' => $seat[$by] ?? $playerCount + $index,
                'index' => $index,
            ];
        }
        usort($plays, fn (array $a, array $b): int => [$a['order'], $a['seat'], $a['index']] <=> [$b['order'], $b['seat'], $b['index']]);

        return $plays;
    }

    /**
     * Mirror first, then Shield, for every attack in fixed order; one Mirror and one Shield handle one card.
     *
     * @param  array<int, array{player: string, card: string, target: ?string, final: ?string, bouncer: ?string, status: string, outcome: ?string, order: int, seat: int, index: int}>  $plays
     * @return array<string, array<int, array{0: string, 1: int}>>
     */
    private static function applyDefences(array &$plays): array
    {
        $mirrors = [];
        $shields = [];
        foreach ($plays as $play) {
            if ($play['card'] === 'mirror') {
                $mirrors[$play['player']] = ($mirrors[$play['player']] ?? 0) + 1;
            }
            if ($play['card'] === 'shield') {
                $shields[$play['player']] = ($shields[$play['player']] ?? 0) + 1;
            }
        }

        $used = [];
        foreach ($plays as $i => $play) {
            if (! in_array($play['card'], self::ATTACKS, true)) {
                continue;
            }
            $target = $play['target'];
            if ($target === null) {
                continue;
            }
            $attacker = $play['player'];
            if (($mirrors[$target] ?? 0) > 0) {
                $mirrors[$target]--;
                $plays[$i]['status'] = 'bounced';
                $plays[$i]['final'] = $attacker;
                $plays[$i]['bouncer'] = $target;
                $used[$target][] = ['mirror', $i];
                if (($shields[$attacker] ?? 0) > 0) {
                    $shields[$attacker]--;
                    $plays[$i]['status'] = 'bounced_stopped';
                    $used[$attacker][] = ['shield', $i];
                }
            } elseif (($shields[$target] ?? 0) > 0) {
                $shields[$target]--;
                $plays[$i]['status'] = 'stopped';
                $used[$target][] = ['shield', $i];
            }
        }

        return $used;
    }

    /**
     * @param  array<int, array{player: string, card: string, target: ?string, final: ?string, bouncer: ?string, status: string, outcome: ?string, order: int, seat: int, index: int}>  $plays
     * @param  array<int, string>  $players
     * @return array{0: array<string, string>, 1: array<int, array{player: string, card: string, target: ?string, final: ?string, bouncer: ?string, status: string, outcome: ?string, order: int, seat: int, index: int}>}
     */
    private static function applySwaps(array $plays, array $players): array
    {
        $names = [];
        foreach ($players as $id) {
            $names[$id] = $id;
        }
        $inSwap = [];
        foreach ($plays as $i => $play) {
            if ($play['card'] !== 'swap') {
                continue;
            }
            if (in_array($play['status'], ['stopped', 'bounced_stopped'], true)) {
                $plays[$i]['outcome'] = $play['status'];

                continue;
            }
            $bounced = $play['status'] === 'bounced';
            $a = $play['player'];
            $b = $bounced ? $play['bouncer'] : $play['target'];
            if ($b === null) {
                continue;
            }
            if (isset($inSwap[$a]) || isset($inSwap[$b])) {
                $plays[$i]['status'] = 'fizzled';
                $plays[$i]['outcome'] = 'fizzled';

                continue;
            }
            $inSwap[$a] = true;
            $inSwap[$b] = true;
            $names[$a] ??= $a;
            $names[$b] ??= $b;
            $names[$a] = $b;
            $names[$b] = $a;
            $plays[$i]['outcome'] = $bounced ? 'mirrored_swap' : 'swapped';
        }

        return [$names, $plays];
    }

    /**
     * @param  array{players?: array<int, string>, answers?: array<int, array{id: int|string, author: string, text?: string}>, votes?: array<int, array{voter: string, answer: int|string}>, totals?: array<string, int>, changed?: array<int, string>}  $input
     * @param  array<int, string>  $players
     * @param  array<string, array<int, string>>  $hands
     * @param  array<string, string>  $names
     * @param  array<string, string>  $framedBy
     * @param  array<string, bool>  $doubles
     * @return array<string, int>
     */
    private static function score(array $input, array $players, array $hands, array $names, array $framedBy, array $doubles): array
    {
        $authors = [];
        foreach (($input['answers'] ?? []) as $answer) {
            $authors[$answer['id']] = (string) $answer['author'];
        }

        $points = [];
        foreach (array_merge($players, array_keys($hands), array_keys($input['totals'] ?? [])) as $id) {
            $points[(string) $id] = 0;
        }
        $add = function (string $id, int $amount) use (&$points): void {
            $points[$id] = ($points[$id] ?? 0) + $amount;
        };

        foreach (($input['votes'] ?? []) as $vote) {
            $voter = (string) $vote['voter'];
            $answerId = $vote['answer'];
            if (! array_key_exists($answerId, $authors)) {
                continue;
            }
            $author = $authors[$answerId];
            if ($author === $voter) {
                continue;
            }
            $double = isset($doubles[$voter]);
            if ($author === 'AI') {
                $add($voter, $double ? 2 : 1);

                continue;
            }
            if ($double) {
                $add($voter, -1);
            }
            $named = $names[$author] ?? $author;
            $scorer = $framedBy[$named] ?? $named;
            if ($scorer === $voter) {
                continue;
            }
            $add($scorer, 1);
        }

        return $points;
    }

    /**
     * @param  array<int, array{player: string, card: string, target: ?string, final: ?string, bouncer: ?string, status: string, outcome: ?string, order: int, seat: int, index: int}>  $plays
     * @param  array<string, array<int, string>>  $hands
     * @return array<int, array{play: int, thief: string, victim: string, card: ?string}>
     */
    private static function pickpockets(array &$plays, array &$hands, mixed $random): array
    {
        $steals = [];
        foreach ($plays as $i => $play) {
            if ($play['card'] !== 'pickpocket') {
                continue;
            }
            if (in_array($play['status'], ['stopped', 'bounced_stopped'], true)) {
                $plays[$i]['outcome'] = $play['status'];

                continue;
            }
            $bounced = $play['status'] === 'bounced';
            $thief = $bounced ? $play['bouncer'] : $play['player'];
            $victim = $bounced ? $play['player'] : $play['target'];
            if ($thief === null || $victim === null) {
                continue;
            }
            $hand = $hands[$victim] ?? [];
            if ($hand === []) {
                $steals[] = ['play' => $i, 'thief' => $thief, 'victim' => $victim, 'card' => null];
                $plays[$i]['outcome'] = 'empty';

                continue;
            }
            if (! is_callable($random)) {
                throw new InvalidArgumentException('Pickpocket needs a random source.');
            }
            $roll = max(0.0, min(0.999999999, (float) $random()));
            $pick = (int) floor($roll * count($hand));
            $card = $hand[$pick];
            array_splice($hand, $pick, 1);
            $hands[$victim] = $hand;
            $hands[$thief] = Deck::addToHand($hands[$thief] ?? [], $card);
            $steals[] = ['play' => $i, 'thief' => $thief, 'victim' => $victim, 'card' => $card];
            $plays[$i]['outcome'] = 'stolen';
        }

        return $steals;
    }

    /**
     * One step per Mirror, per Shield, then one per other played card, in the reveal order.
     *
     * @param  array<int, array{player: string, card: string, target: ?string, final: ?string, bouncer: ?string, status: string, outcome: ?string, order: int, seat: int, index: int}>  $plays
     * @param  array<string, array<int, array{0: string, 1: int}>>  $used
     * @param  array<int, string>  $changed
     * @return array<int, array<string, mixed>>
     */
    private static function steps(array $plays, array $used, array $changed): array
    {
        $steps = [];
        foreach (['mirror', 'shield'] as $kind) {
            foreach ($plays as $playIndex => $play) {
                if ($play['card'] !== $kind) {
                    continue;
                }
                $owner = $play['player'];
                $hit = null;
                foreach ($used[$owner] ?? [] as $key => $entry) {
                    if ($entry[0] === $kind) {
                        $hit = $entry[1];
                        unset($used[$owner][$key]);
                        break;
                    }
                }
                if ($hit === null) {
                    $steps[] = [
                        'group' => 'defence',
                        'card' => $kind,
                        'by' => $owner,
                        'target' => null,
                        'final' => null,
                        'against' => null,
                        'status' => 'nothing',
                        'outcome' => 'nothing',
                        'void' => true,
                        'play' => $playIndex,
                    ];

                    continue;
                }
                $attack = $plays[$hit];
                $steps[] = [
                    'group' => 'defence',
                    'card' => $kind,
                    'by' => $owner,
                    'target' => $attack['player'],
                    'final' => $attack['final'],
                    'against' => [
                        'play' => $hit,
                        'by' => $attack['player'],
                        'card' => $attack['card'],
                        'target' => $attack['target'],
                    ],
                    'status' => $attack['status'],
                    'outcome' => $attack['status'],
                    'void' => false,
                    'play' => $playIndex,
                ];
            }
        }

        foreach (self::GROUPS as $group => $cards) {
            foreach ($cards as $card) {
                foreach ($plays as $playIndex => $play) {
                    if ($play['card'] !== $card) {
                        continue;
                    }
                    $void = in_array($play['status'], ['stopped', 'bounced_stopped', 'fizzled'], true);
                    $step = [
                        'group' => $group,
                        'card' => $card,
                        'by' => $play['player'],
                        'target' => $play['target'],
                        'final' => $play['final'],
                        'status' => $play['status'],
                        'outcome' => $play['outcome'] ?? $play['status'],
                        'void' => $void,
                        'play' => $playIndex,
                    ];
                    if ($card === 'second') {
                        $step['changed'] = in_array($play['player'], $changed, true);
                    }
                    $steps[] = $step;
                }
            }
        }

        return $steps;
    }
}
