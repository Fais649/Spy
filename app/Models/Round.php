<?php

namespace App\Models;

use App\Events\RoundClosed;
use App\Game\Scoring;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\DB;

/**
 * @property int $id
 * @property int $room_id
 * @property string $asker_id
 * @property string $question
 * @property string $ruleset
 * @property bool $fell_back
 * @property array<int, string> $voters
 * @property \Carbon\CarbonImmutable|null $vote_ends_at
 * @property \Carbon\CarbonImmutable|null $closed_at
 */
class Round extends Model
{
    protected $fillable = ['room_id', 'asker_id', 'question', 'ruleset', 'fell_back', 'voters', 'vote_ends_at', 'closed_at'];

    protected function casts(): array
    {
        return ['voters' => 'array', 'fell_back' => 'boolean', 'vote_ends_at' => 'datetime', 'closed_at' => 'datetime'];
    }

    /** @return BelongsTo<Room, Round> */
    public function room(): BelongsTo
    {
        return $this->belongsTo(Room::class);
    }

    /** @return HasMany<Answer, Round> */
    public function answers(): HasMany
    {
        return $this->hasMany(Answer::class);
    }

    /** @return HasMany<Guess, Round> */
    public function guesses(): HasMany
    {
        return $this->hasMany(Guess::class);
    }

    public function isClosed(): bool
    {
        return $this->closed_at !== null;
    }

    public function timeIsUp(): bool
    {
        return $this->vote_ends_at !== null && now()->greaterThanOrEqualTo($this->vote_ends_at);
    }

    /** Everyone still expected has guessed (a round whose voters all left counts as done). */
    public function allGuessed(): bool
    {
        $done = $this->guesses()->pluck('voter_id')->all();

        return array_diff($this->voters, $done) === [];
    }

    /** Closes the round once, when everyone guessed or the time is up, and tells the room. */
    public function closeIfDone(): bool
    {
        if ($this->isClosed() || ! ($this->allGuessed() || $this->timeIsUp())) {
            return false;
        }
        $won = DB::table('rounds')->where('id', $this->id)->whereNull('closed_at')->update(['closed_at' => now()]) === 1;
        $this->refresh();
        if ($won) {
            try {
                RoundClosed::dispatch($this);
            } catch (\Throwable $e) {
                // Clients also ask for the result themselves; a broadcast hiccup must not lose the round.
                report($e);
            }
        }

        return $won;
    }

    /** What everybody sees once the round is closed: who wrote what, who guessed what, the points. */
    public function result(): array
    {
        $answers = $this->answers()->orderBy('id')->get(['id', 'author_id', 'text']);
        $guesses = $this->guesses()->orderBy('id')->get(['voter_id', 'answer_id'])
            ->map(fn ($g) => ['voter_id' => $g->voter_id, 'answer_id' => (int) $g->answer_id])->all();
        $authors = $answers->pluck('author_id', 'id')->all();
        $score = Scoring::score($guesses, $authors);

        return [
            'round_id' => $this->id,
            'ruleset' => $this->ruleset,
            'ai_answer_id' => $answers->firstWhere('author_id', 'AI')?->id,
            'answers' => $answers->map(fn ($a) => ['id' => $a->id, 'author_id' => $a->author_id, 'text' => $a->text])->all(),
            'guesses' => $guesses,
            'points' => (object) $score['points'],
            'found' => $score['found'],
            'voters' => array_values(array_unique(array_merge($this->voters, array_column($guesses, 'voter_id')))),
        ];
    }

    /** While open: only who has guessed, never what. */
    public function progress(): array
    {
        return [
            'round_id' => $this->id,
            'closed' => false,
            'voted' => $this->guesses()->pluck('voter_id')->all(),
            'voters' => $this->voters,
            'vote_ends_at' => $this->vote_ends_at?->toIso8601String(),
            'seconds_left' => $this->vote_ends_at ? max(0, (int) ceil(now()->diffInSeconds($this->vote_ends_at, false))) : null,
        ];
    }
}
