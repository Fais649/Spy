<?php

namespace App\Game;

use App\Models\Round;

/**
 * The questions for the mode without an asker ('auto'): one per line in resources/game/questions.txt.
 * A room gets each question once before any comes again (no repeats until all have been drawn).
 */
final class Questions
{
    /** @var array<int, string>|null */
    private static ?array $all = null;

    /** @return array<int, string> */
    public static function all(): array
    {
        if (self::$all === null) {
            $lines = file(resource_path('game/questions.txt'), FILE_IGNORE_NEW_LINES) ?: [];
            self::$all = array_values(array_unique(array_filter(
                array_map('trim', $lines),
                fn (string $l) => $l !== '' && ! str_starts_with($l, '#'),
            )));
        }

        return self::$all;
    }

    /** A stable id for a stored question (the analytics group by it). */
    public static function key(string $question): string
    {
        return substr(sha1($question), 0, 10);
    }

    /** question key => text, for the analytics page. */
    public static function byKey(): array
    {
        $map = [];
        foreach (self::all() as $q) {
            $map[self::key($q)] = $q;
        }

        return $map;
    }

    /**
     * A question this room has not had in the current pass through the list. Each pass uses every question once,
     * so the current pass is the room's last (drawn mod count) drawn questions.
     */
    public static function draw(int $roomId): string
    {
        $all = self::all();
        $drawn = Round::where('room_id', $roomId)->where('ruleset', 'auto')->count();
        $inPass = $drawn % count($all);
        $used = $inPass === 0 ? [] : Round::where('room_id', $roomId)->where('ruleset', 'auto')
            ->latest('id')->limit($inPass)->pluck('question')->all();
        $left = array_values(array_diff($all, $used));
        if ($left === []) {
            $left = $all;   // the list changed under a running pass
        }

        return $left[random_int(0, count($left) - 1)];
    }
}
