<?php

namespace App\Game;

/** A player's name: exactly three letters, A to Z, in capitals. The page has the same rules in spy/letters.ts. */
final class Letters
{
    public const int COUNT = 3;

    /** What somebody typed, as letters; null when it is anything else than three letters from A to Z. */
    public static function typed(string $text): ?string
    {
        return preg_match('/\A[A-Za-z]{3}\z/', $text) === 1 ? strtoupper($text) : null;
    }

    /**
     * Letters for a name that cannot be asked about (a page from before the letters): the first three letters from
     * A to Z in it, then others close to them. More than a room can ever have taken.
     *
     * @return \Generator<int, string>
     */
    public static function near(string $name): \Generator
    {
        $wanted = substr(strtoupper((string) preg_replace('/[^A-Za-z]+/', '', $name)).'GST', 0, self::COUNT);
        yield $wanted;
        foreach (range('A', 'Z') as $last) {
            yield substr($wanted, 0, 2).$last;
        }
    }
}
