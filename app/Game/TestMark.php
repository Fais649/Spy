<?php

namespace App\Game;

use Illuminate\Http\Request;

/**
 * Agents' test games must not count in the analytics. Test browsers send X-Spy-Test with a token only the agents
 * have; the server keeps only its SHA-256 (SPY_TEST_TOKEN_HASH) and marks the round as a test.
 */
final class TestMark
{
    public static function is(Request $request): bool
    {
        if (config('spy.all_test')) {
            return true;
        }
        $hash = (string) config('spy.test_token_hash');
        $token = (string) $request->header('X-Spy-Test', '');

        return $hash !== '' && $token !== '' && hash_equals($hash, hash('sha256', $token));
    }
}
