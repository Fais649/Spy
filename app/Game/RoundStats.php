<?php

namespace App\Game;

use App\Game\Cards\CardTable;
use App\Models\Round;
use Illuminate\Support\Facades\DB;

/** Writes the analytics row of a finished round, once (round_id is unique): every count is made here. */
final class RoundStats
{
    public static function words(string $text): int
    {
        $t = trim($text);

        return $t === '' ? 0 : count(preg_split('/\s+/u', $t));
    }

    /** A model name from a browser: unchecked text, so only a short plain name is kept. */
    public static function cleanModel(?string $model): ?string
    {
        $m = substr(preg_replace('/[^A-Za-z0-9._\- ]/', '', (string) $model), 0, 40);

        return $m === '' ? null : $m;
    }

    public static function record(Round $round): void
    {
        $answers = $round->answers()->get(['id', 'author_id', 'text']);
        $ai = $answers->firstWhere('author_id', 'AI');
        $guesses = $round->guesses()->get(['answer_id']);
        $caught = $ai ? $guesses->where('answer_id', $ai->id)->count() : 0;
        $players = $round->players_count
            ?? count(array_unique(array_filter([...$round->voters, ...$answers->pluck('author_id')->all(), $round->asker_id], fn ($id) => $id !== '' && $id !== 'AI')));

        DB::table('round_stats')->insertOrIgnore([
            'round_id' => $round->id,
            'question_key' => $round->question_key,
            'question' => mb_substr($round->question, 0, 200),
            'typed' => $round->question_key === null,
            'mode' => $round->ruleset,
            'word_limit' => (bool) config('spy.word_limit'),
            'model' => $ai ? ($round->ai_source === 'stored' ? 'stored answer' : ($round->ai_model ?? 'unknown')) : null,
            'players' => $players,
            'guesses' => $guesses->count(),
            'caught' => $caught,
            'ai_answer' => $ai ? mb_substr($ai->text, 0, 200) : null,
            'ai_words' => $ai ? self::words($ai->text) : null,
            'cards_used' => (bool) $round->cards,
            'cards' => $round->cards ? json_encode((new CardTable($round))->playedCards()) : null,
            'test' => (bool) $round->test,
            'created_at' => now(),
        ]);
    }
}
