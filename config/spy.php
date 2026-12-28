<?php

return [
    // Players per room; the server refuses the next one. The page has 8 orbs and 8 seats: more than 8 needs both first.
    'max_players' => (int) env('SPY_MAX_PLAYERS', 8),

    // The 5-to-10-words limit on answers and questions, for people and the AI. Off by default (since 2026-12-28):
    // no limit, no word counter on the page, and the AI keeps to the lengths people used in the game.
    'word_limit' => (bool) env('SPY_WORD_LIMIT', false),

    // The analytics page (/stats): bcrypt hash of its password, base64-encoded (no $ in the env file). Empty = closed.
    'stats_password_hash' => base64_decode((string) env('SPY_STATS_PASSWORD_HASH_B64', ''), true) ?: '',

    // SHA-256 (hex) of the token agents' test browsers send (X-Spy-Test): their rounds are marked as tests.
    'test_token_hash' => strtolower((string) env('SPY_TEST_TOKEN_HASH', '')),

    // A test server: every round counts as a test, whoever plays.
    'all_test' => (bool) env('SPY_ALL_TEST', false),
    // /stats without the password for Fais's own devices: the VPS proxy adds X-Spy-Stats-Key only for him and strips
    // it from everyone else; the app keeps only the key's SHA-256. Empty = password only.
    'stats_proxy_key_sha256' => (string) env('SPY_STATS_PROXY_KEY_SHA256', ''),
];
