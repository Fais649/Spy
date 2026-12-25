<?php

namespace App\Game;

use Illuminate\Http\Request;
use Illuminate\Support\Str;

/**
 * Players have no accounts. Each tab gets an id from the server with a signature; requests carry both in
 * X-Guest-ID and X-Guest-Sig, so nobody can guess or answer in another player's name.
 */
final class Guest
{
    public static function issue(): array
    {
        $id = 'usr_'.Str::lower(Str::random(12));

        return ['id' => $id, 'sig' => self::sign($id)];
    }

    public static function sign(string $id): string
    {
        return hash_hmac('sha256', 'guest:'.$id, (string) config('app.key'));
    }

    /** The verified player id of a request, or null. */
    public static function id(Request $request): ?string
    {
        $id = (string) $request->header('X-Guest-ID', '');
        $sig = (string) $request->header('X-Guest-Sig', '');

        return $id !== '' && $sig !== '' && hash_equals(self::sign($id), $sig) ? $id : null;
    }
}
