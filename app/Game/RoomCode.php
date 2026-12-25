<?php

namespace App\Game;

/** Four-character room codes without characters that look alike (0/O, 1/I, 5/S, 2/Z, 8/B). */
final class RoomCode
{
    public const ALPHABET = 'ACDEFGHJKLMNPQRTUVWXY34679';

    public const LENGTH = 4;

    public static function random(): string
    {
        $code = '';
        for ($i = 0; $i < self::LENGTH; $i++) {
            $code .= self::ALPHABET[random_int(0, strlen(self::ALPHABET) - 1)];
        }

        return $code;
    }

    /** A typed code as stored: upper case, spaces dropped. Null when it cannot be a code. */
    public static function normalize(string $input): ?string
    {
        $code = strtoupper(preg_replace('/\s+/', '', $input));

        return preg_match('/^['.self::ALPHABET.']{'.self::LENGTH.'}$/', $code) ? $code : null;
    }
}
