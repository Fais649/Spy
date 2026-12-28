<?php

namespace App\Models;

use App\Events\RoundClosed;
use App\Game\Cards\CardTable;
use App\Game\RoundStats;
use App\Game\Scoring;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\DB;
use Random\Randomizer;

/**
 * @property int $id
 * @property int $room_id
 * @property string $asker_id '' in rounds without an asker ('auto')
 * @property string $question
 * @property string $ruleset 'one', 'all' or 'auto'
 * @property bool $fell_back
 * @property array<int, string> $voters
 * @property int $game
 * @property bool $cards played with cards (then CardTable has the hands and plays)
 * @property int|null $game_round 1, 2, ... within its game (rounds with cards)
 * @property array<int, string>|null $boost players whose right guess gives more in this round, fixed when it opens
 * @property array<string, mixed>|null $card_effects what the cards did, stored at the close (`news` is private)
 * @property array<int, string>|null $players who was in the room when the round opened (null in rounds from before)
 * @property string|null $ai_device the player whose device writes the AI's answer
 * @property CarbonImmutable|null $ai_claimed_at
 * @property CarbonImmutable|null $ai_seen_at
 * @property array<int, int>|null $answer_order answer ids in the order every device shows them (set when answers close)
 * @property CarbonImmutable|null $vote_ends_at
 * @property CarbonImmutable|null $closed_at
 * @property CarbonImmutable|null $created_at
 */
class Round extends Model
{
    protected $fillable = ['room_id', 'asker_id', 'question', 'ruleset', 'fell_back', 'voters', 'game', 'answer_order', 'vote_ends_at', 'closed_at',
        'question_key', 'players_count', 'ai_model', 'ai_source', 'test',
        'players', 'ai_device', 'ai_claimed_at', 'ai_seen_at',
        'cards', 'game_round', 'boost'];

    protected function casts(): array
    {
        return ['cards' => 'boolean', 'game_round' => 'integer', 'second_ends_at' => 'datetime', 'card_effects' => 'array', 'boost' => 'array', 'voters' => 'array', 'players' => 'array', 'ai_claimed_at' => 'datetime', 'ai_seen_at' => 'datetime', 'answer_order' => 'array', 'fell_back' => 'boolean', 'game' => 'integer', 'test' => 'boolean', 'vote_ends_at' => 'datetime', 'closed_at' => 'datetime'];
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

    /** The answers are closed and their order is fixed (from the reveal on). */
    public function isLocked(): bool
    {
        return $this->answer_order !== null;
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

    /** The chosen AI device counts as gone after this long without a request (it asks every 2.5 s). */
    public const AI_GONE_SECONDS = 10;

    /** The chosen AI device has this long to write; after that another device may take the job over. */
    public const AI_LEASE_SECONDS = 45;

    public function hasAiAnswer(): bool
    {
        return $this->answers()->where('author_id', 'AI')->exists();
    }

    /** Whether another device may take over writing the AI's answer: nobody has the job, or its device is gone or too slow. */
    public function aiIsFree(): bool
    {
        return $this->ai_device === null
            || $this->ai_seen_at === null || $this->ai_seen_at->lessThan(now()->subSeconds(self::AI_GONE_SECONDS))
            || $this->ai_claimed_at === null || $this->ai_claimed_at->lessThan(now()->subSeconds(self::AI_LEASE_SECONDS));
    }

    /**
     * Gives this player's device the job of writing the AI's answer, if it has it already or the job is free. Only
     * for the players of the round, and one device at a time: of two that ask together, one gets it.
     */
    public function claimAi(string $player): bool
    {
        if ($this->isLocked() || $this->isClosed() || ($this->players !== null && ! in_array($player, $this->players, true)) || $this->hasAiAnswer()) {
            return false;
        }
        if ($this->ai_device !== $player && ! $this->aiIsFree()) {
            return false;
        }
        $changes = ['ai_device' => $player, 'ai_seen_at' => now()];
        if ($this->ai_device !== $player) {
            $changes['ai_claimed_at'] = now();
        }
        $won = DB::table('rounds')->where('id', $this->id)->whereNull('answer_order')
            ->where('ai_device', $this->ai_device)->update($changes) === 1;
        $this->refresh();

        return $won || $this->ai_device === $player;
    }

    /** A sign of life: from the device that writes the AI's answer, and from a last place who may still write. */
    public function seenBy(string $player): void
    {
        if ($this->cards && ! $this->isLocked() && ! $this->isClosed()) {
            (new CardTable($this))->seenBy($player);
        }
        if ($this->ai_device === $player && ! $this->isLocked() && ! $this->isClosed()
            && ($this->ai_seen_at === null || $this->ai_seen_at->lessThan(now()->subSeconds(2)))) {
            DB::table('rounds')->where('id', $this->id)->where('ai_device', $player)->update(['ai_seen_at' => now()]);
            $this->refresh();
        }
    }

    /**
     * Closes the answers once and fixes the order every device shows them in: a fair shuffle on the server,
     * so it says nothing about who wrote what or who answered first. Whoever asks first wins; later calls keep it.
     */
    public function lockAnswers(): void
    {
        if ($this->isLocked()) {
            return;
        }
        DB::transaction(function () {
            // Writing first takes the database's write lock: no answer can slip in between the list and the order.
            if (DB::table('rounds')->where('id', $this->id)->whereNull('answer_order')->update(['answer_order' => '[]']) !== 1) {
                return;
            }
            if ($this->cards) {
                (new CardTable($this))->settle();
            }
            $ids = $this->answers()->orderBy('id')->pluck('id')->map(fn ($id) => (int) $id)->all();
            DB::table('rounds')->where('id', $this->id)->update(['answer_order' => json_encode((new Randomizer)->shuffleArray($ids))]);
        });
        $this->refresh();
    }

    /**
     * The answers in the round's order. Answers that are not in the order (none once locked; rounds from before
     * the order existed) follow by id.
     *
     * @return Collection<int, Answer>
     */
    public function orderedAnswers(): Collection
    {
        $answers = $this->answers()->orderBy('id')->get(['id', 'author_id', 'text']);
        $rank = array_flip($this->answer_order ?? []);

        return $answers->sortBy(fn (Answer $a) => [$rank[$a->id] ?? PHP_INT_MAX, $a->id])->values();
    }

    /** Closes the round once, when everyone guessed or the time is up, and tells the room. */
    public function closeIfDone(): bool
    {
        if ($this->isClosed() || ! ($this->allGuessed() || $this->timeIsUp())) {
            return false;
        }
        if ($this->cards && (new CardTable($this))->holdsForSecondGuess()) {
            return false;
        }
        $this->lockAnswers();
        $won = DB::transaction(function () {
            $won = DB::table('rounds')->where('id', $this->id)->whereNull('closed_at')->update(['closed_at' => now()]) === 1;
            if ($won && $this->cards) {
                DB::table('rounds')->where('id', $this->id)->update(['card_effects' => json_encode((new CardTable($this))->close())]);
            }

            return $won;
        });
        $this->refresh();
        if ($won) {
            try {
                RoundStats::record($this);
            } catch (\Throwable $e) {
                report($e);   // analytics must never stop a round
            }
            try {
                RoundClosed::dispatch($this);
            } catch (\Throwable $e) {
                // Clients also ask for the result themselves; a broadcast hiccup must not lose the round.
                report($e);
            }
        }

        return $won;
    }

    /**
     * Points of the game this round belongs to, counted on the server from every closed round of that game up to
     * this one: player id => total.
     *
     * @return array<string, int>
     */
    public function gameTotals(): array
    {
        $rows = DB::table('guesses')
            ->join('answers', 'answers.id', '=', 'guesses.answer_id')
            ->join('rounds', 'rounds.id', '=', 'guesses.round_id')
            ->where('rounds.room_id', $this->room_id)
            ->where('rounds.game', $this->game)
            ->where('rounds.id', '<=', $this->id)
            ->whereNotNull('rounds.closed_at')
            ->get(['guesses.round_id', 'guesses.voter_id', 'guesses.answer_id', 'answers.author_id']);
        $rounds = [];
        foreach ($rows as $row) {
            $points = Scoring::score([['voter_id' => $row->voter_id, 'answer_id' => (int) $row->answer_id]], [(int) $row->answer_id => $row->author_id])['points'];
            foreach ($points as $id => $p) {
                $rounds[(int) $row->round_id][$id] = ($rounds[(int) $row->round_id][$id] ?? 0) + $p;
            }
        }
        // Rounds with cards: their points were counted with the cards' effects when they closed.
        foreach (self::where('room_id', $this->room_id)->where('game', $this->game)->where('id', '<=', $this->id)
            ->whereNotNull('closed_at')->whereNotNull('card_effects')->pluck('card_effects', 'id') as $roundId => $effects) {
            $rounds[(int) $roundId] = $effects['points'];
        }
        // Double or nothing can cost a point, but a total never falls below 0: so round by round.
        ksort($rounds);
        $totals = [];
        foreach ($rounds as $points) {
            foreach ($points as $id => $p) {
                $totals[$id] = max(0, ($totals[$id] ?? 0) + $p);
            }
        }
        ksort($totals);

        return $totals;
    }

    /**
     * What everybody sees once the round is closed: who wrote what (in the round's order), who guessed what,
     * the round's points, the game's totals and, when the target is reached, the winners (decided here).
     */
    public function result(): array
    {
        $answers = $this->orderedAnswers();
        $slot = $answers->pluck('id')->flip()->all();
        $guesses = $this->guesses()->orderBy('id')->get(['voter_id', 'answer_id'])
            ->map(fn ($g) => ['voter_id' => $g->voter_id, 'answer_id' => (int) $g->answer_id, 'slot' => $slot[(int) $g->answer_id] ?? null])->all();
        $authors = $answers->pluck('author_id', 'id')->all();
        $score = $this->card_effects ?? Scoring::score($guesses, $authors);
        $target = (int) ($this->room?->target ?? Scoring::DEFAULT_TARGET);
        $totals = $this->gameTotals();

        return [
            'round_id' => $this->id,
            'ruleset' => $this->ruleset,
            'ai_answer_id' => $answers->firstWhere('author_id', 'AI')?->id,
            'answers' => $answers->values()->map(fn ($a, $i) => ['id' => $a->id, 'slot' => $i, 'author_id' => $a->author_id, 'text' => $a->text])->all(),
            'guesses' => $guesses,
            'points' => (object) $score['points'],
            'found' => $score['found'],
            'voters' => array_values(array_unique(array_merge($this->voters, array_column($guesses, 'voter_id')))),
            'game' => $this->game,
            'target' => $target,
            'totals' => (object) $totals,
            'winners' => Scoring::winners($totals, $target),
            'cards' => $this->cards ? ($this->card_effects['public'] ?? null) : null,
        ];
    }

    /** Seconds the players have to answer, counted from the question. */
    public const ANSWER_SECONDS = 60;

    /** Pages count for themselves: a second or two of difference is no reason to refuse an answer. */
    private const ANSWER_LEEWAY = 2;

    /** This long before their time is up the others learn how long the reveal waits: by then nobody can tell from it who still chooses. */
    private const WAIT_SHOWN_SECONDS = 5;

    /** Everybody who writes has written, and the AI. */
    public function allAnswered(): bool
    {
        $writers = array_diff($this->players ?? $this->voters, [$this->asker_id]);

        return array_diff([...array_intersect($writers, $this->ruleset === 'one' ? $writers : $this->voters), 'AI'], $this->answers()->pluck('author_id')->all()) === [];
    }

    /** The time to write is over, but the last place took some of it to choose a card: the reveal waits for them. */
    public function waitsForChoice(): bool
    {
        if (! $this->cards || $this->isLocked() || $this->isClosed()) {
            return false;
        }
        $gone = $this->created_at->diffInSeconds(now());
        if ($gone < self::ANSWER_SECONDS - self::ANSWER_LEEWAY) {
            return false;
        }
        $wait = (new CardTable($this))->waitSeconds();

        return $wait > 0 && $gone < self::ANSWER_SECONDS + $wait - 1 && ! $this->allAnswered();
    }

    /** While the reveal waits for somebody's choice, the others do not write or play any more. */
    public function timeIsUpFor(string $player): bool
    {
        return $this->waitsForChoice()
            && $this->created_at->diffInSeconds(now()) > self::ANSWER_SECONDS + (new CardTable($this))->extraSeconds($player) + self::ANSWER_LEEWAY;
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

    /**
     * The open round as one player may see it. Before the answers close: the question, who has answered (sorted,
     * so it says nothing about the order of the answers) and only my own answer's text. From the reveal on: the
     * answers in the round's order as slots (0, 1, ...) with their texts, never ids or authors, and which slot is mine.
     */
    public function overview(string $player): array
    {
        $answers = $this->orderedAnswers();
        $cards = $this->cards ? new CardTable($this) : null;
        $left = fn (int $more = 0): int => $this->created_at === null ? 0
            : max(0, (int) ceil(now()->diffInSeconds($this->created_at->addSeconds(self::ANSWER_SECONDS + $more), false)));
        $authors = $answers->pluck('author_id')->all();
        $answered = collect($cards?->answeredFor($player) ?? $authors)->sort()->values()->all();
        $mine = $answers->search(fn (Answer $a) => $a->author_id === $player);
        // Who has written needs no more time: their clock is everybody's.
        $extra = $mine === false ? ($cards?->extraSeconds($player) ?? 0) : 0;
        $showWait = $this->created_at?->diffInSeconds(now()) >= self::ANSWER_SECONDS - self::WAIT_SHOWN_SECONDS;

        return [
            ...$this->progress(),
            'question' => $this->question,
            'asker_id' => $this->asker_id === '' ? null : $this->asker_id,
            'ruleset' => $this->ruleset,
            'fell_back' => (bool) $this->fell_back,
            'game' => $this->game,
            'answered' => $answered,
            // Everybody and the AI: the answers can close (somebody in Disguise is not in the list above before that).
            'all_answered' => $this->allAnswered(),
            'locked' => $this->isLocked(),
            'answers' => $this->isLocked() ? $answers->values()->map(fn ($a, $i) => ['slot' => $i, 'text' => $a->text])->all() : [],
            'mine' => $mine === false ? null : ($this->isLocked() ? $mine : null),
            // With Disguise the text turns into the AI's at the very moment the answers close: not from a reply that began before.
            'mine_text' => $mine === false || ($cards?->isDisguised($player) && ! $this->isLocked()) ? null : $answers[$mine]->text,
            'answer_seconds_left' => $left($extra),
            // With cards: how long my clock still stands while I choose a card, and when the answers close for everybody.
            ...($cards === null ? [] : ['answer_hold' => $mine === false ? $cards->holdSeconds($player) : 0, 'reveal_seconds_left' => $left(max($extra, $showWait ? $cards->waitSeconds() : 0))]),
            'voting' => $this->vote_ends_at !== null,
            'cards' => $cards?->state($player),
            // Whose device writes the AI's answer, and whether another one may take over.
            'ai_device' => $this->ai_device,
            'ai_free' => ! $this->isLocked() && ! in_array('AI', $answered, true) && $this->aiIsFree(),
        ];
    }
}
