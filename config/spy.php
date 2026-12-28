<?php

return [
    // The 5-to-10-words limit on answers and questions, for people and the AI. Off by default (since 2026-12-28):
    // no limit, no word counter on the page, and the AI keeps to the lengths people used in the game.
    'word_limit' => (bool) env('SPY_WORD_LIMIT', false),
];
