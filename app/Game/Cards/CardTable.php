<?php

namespace App\Game\Cards;

use App\Game\Scoring;
use App\Models\Answer;
use App\Models\CardPlay;
use App\Models\HandCard;
use App\Models\Round;
use Closure;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Random\Randomizer;

/**
 * The cards of one round on the server: hands, draw, energy, plays and what each player may see of them. The rules
 * themselves are the pure classes next to this one; the numbers are in config/cards.php.
 *
 * Every change runs under the database's write lock (see change()), so a double tap, a second tab or a late message
 * finds the card already played. Nothing here tells one player what another holds, played or drew.
 */
final class CardTable
{
    /** A player's page counts as gone after this long without a request (it asks every 2.5 s). */
    private const GONE_SECONDS = 10;

    public function __construct(private readonly Round $round, private readonly Randomizer $random = new Randomizer) {}

    /** @return array<string, mixed> what the page needs to know of the settings */
    public static function pageRules(): array
    {
        $cards = config('cards.cards');

        return [
            'names' => array_map(fn (array $c) => $c['name'], $cards),
            'texts' => collect($cards)->map(fn (array $c, string $card) => Words::text($card))->all(),
            'costs' => array_map(fn (array $c) => $c['cost'], $cards),
            'rare' => array_keys(array_filter($cards, fn (array $c) => $c['weight'] < max(array_column($cards, 'weight')))),
            'modes' => array_values(array_filter(['one', 'all', 'auto'], self::allowed(...))),
            'target' => (int) config('cards.default_target'),
            'boost_from' => Deck::boostFrom((int) config('cards.default_target')),
            'boost_text' => Words::boost(),
            'disguise_no_guess_point' => (bool) config('cards.disguise_no_guess_point'),
            'start_energy' => Energy::forRound(1),
            'max_energy' => (int) config('cards.energy.max'),
            'hand_limit' => (int) config('cards.hand_limit'),
            'automatic' => (bool) config('cards.defence_automatic'),
            'swap_preview' => (bool) config('cards.swap_preview'),
        ];
    }

    /** Whether any card may be played with this ruleset. */
    public static function allowed(string $ruleset): bool
    {
        return array_filter(config('cards.cards'), fn (array $c) => in_array($ruleset, $c['rulesets'], true)) !== [];
    }

    /** Whether a round with so many players has cards: at least one card must be playable. */
    public static function works(string $ruleset, int $players): bool
    {
        return array_filter(config('cards.cards'), fn (array $c) => in_array($ruleset, $c['rulesets'], true) && $players >= $c['min_players']) !== [];
    }

    /** @return array{words: int, exact: bool} */
    public static function gagRule(): array
    {
        return config(config('spy.word_limit') ? 'cards.gag.word_limit_on' : 'cards.gag.word_limit_off');
    }

    // ---------- the draw ----------

    /** Every player of the round draws, once. A game's first round starts the hands. */
    public function deal(): void
    {
        $this->change(function () {
            $players = $this->players();
            $totals = [];
            $before = $this->totalsBefore();
            foreach ($players as $player) {
                $totals[$player] = $before[$player] ?? 0;
            }
            $lastPlaces = Deck::lastPlaces($totals);
            if ($this->round->boost === null) {
                $this->round->update(['boost' => Deck::boosted($totals, $this->target())]);
            }
            foreach ($players as $player) {
                $last = in_array($player, $lastPlaces, true);
                if (DB::table('card_draws')->insertOrIgnore(['round_id' => $this->round->id, 'player_id' => $player, 'last_place' => $last, 'created_at' => now(), 'updated_at' => now()]) !== 1) {
                    continue;
                }
                $first = ! $this->cardsOf($player, null)->exists();
                if ($first) {
                    $this->give($player, $this->draw((int) config('cards.start_hand')), 'hand');
                }
                $drawn = Deck::drawFor($totals, $player, $this->roll(...));
                $fits = $this->hand($player)->count() + 1 <= (int) config('cards.hand_limit');
                $this->give($player, $drawn, count($drawn) === 1 && $fits ? 'hand' : 'offered');
            }
        });
    }

    /** The round before was given up (opened twice, or its host left): its cards go back, and its draw counts for this one. */
    public function takeOver(Round $old): void
    {
        $table = new self($old);
        foreach ($table->plays() as $play) {
            $table->giveBack($play);
        }
        DB::table('card_draws')->where('round_id', $old->id)->update(['round_id' => $this->round->id]);
        HandCard::where('drawn_round_id', $old->id)->update(['drawn_round_id' => $this->round->id]);
    }

    /** The player's choice: which drawn card stays (last place), or which card leaves a full hand. */
    public function choose(string $player, int $cardId): void
    {
        $this->change(function () use ($player, $cardId) {
            $this->mustBeOpen();
            $offered = $this->cardsOf($player, 'offered')->get();
            if ($offered->isEmpty()) {
                throw new Refused('nothing_to_choose');
            }
            $pool = $offered->count() > 1 ? $offered : $offered->concat($this->hand($player));
            $picked = $pool->firstWhere('id', $cardId) ?? throw new Refused(Play::NOT_IN_HAND);
            if ($offered->count() > 1) {
                HandCard::whereIn('id', $offered->where('id', '!=', $picked->id)->pluck('id'))->update(['state' => 'gone']);
                DB::table('card_draws')->where('round_id', $this->round->id)->where('player_id', $player)->update(['chosen_at' => now()]);
                if ($this->hand($player)->count() < (int) config('cards.hand_limit')) {
                    $picked->update(['state' => 'hand']);
                }

                return;
            }
            HandCard::whereIn('id', $offered->pluck('id'))->update(['state' => 'hand']);
            HandCard::whereKey($picked->id)->update(['state' => 'gone']);
        });
    }

    // ---------- playing ----------

    public function play(string $player, int $cardId, ?string $target): void
    {
        $this->change(function () use ($player, $cardId, $target) {
            $card = $this->playable($player, $cardId, $target);
            if ($card->card === 'swap' && config('cards.swap_preview') && ($this->lookOf($card)['target'] ?? null) !== $target) {
                throw new Refused('look_first');
            }
            if ($card->card === 'disguise') {
                if (config('cards.disguise_once_per_round') && $this->plays()->contains('card', 'disguise')) {
                    throw new Refused('disguise_taken');
                }
            }
            $play = $this->put($card, $target);
            if ($card->card === 'peek') {
                $play->update(['data' => ['text' => $this->ownWords((string) $target)]]);
            }
            if (in_array($card->card, Resolver::ATTACKS, true)) {
                if (config('cards.defence_automatic')) {
                    $this->defend($play);
                }
                $this->markLate($play);
            }
        });
    }

    /** Swap with a preview: the other answer, once per card and round; the card stays in the hand. */
    public function look(string $player, int $cardId, ?string $target): void
    {
        $this->change(function () use ($player, $cardId, $target) {
            $card = $this->playable($player, $cardId, $target);
            if ($card->card !== 'swap' || ! config('cards.swap_preview')) {
                throw new Refused('no_look');
            }
            $before = $this->lookOf($card);
            if ($before !== null && $before['target'] !== $target) {
                throw new Refused('looked_already');
            }
            if ($before === null) {
                $card->update(['look' => ['round' => $this->round->id, 'target' => $target, 'text' => $this->ownWords((string) $target)]]);
            }
        });
    }

    /** Only cards nobody else can have noticed come back: not one played on a player, not Peek after its look. */
    public function takeBack(string $player, int $playId): void
    {
        $this->change(function () use ($player, $playId) {
            $play = CardPlay::where('round_id', $this->round->id)->where('player_id', $player)->where('hand_card_id', $playId)->first() ?? throw new Refused(Play::NOT_IN_HAND);
            if (! $this->canTakeBack($play, $this->stage($player))) {
                throw new Refused('stays_played');
            }
            $this->giveBack($play);
        });
    }

    /** Shield and Mirror work by themselves, if their energy is there at this moment. Mirror first; a card bounces once. */
    private function defend(CardPlay $attack): void
    {
        $target = (string) $attack->target_id;
        if ($this->answerWith('mirror', $target, $attack)) {
            // Their own Shield working now would tell them that a Mirror is there. Only Gag shows that anyway (it cuts
            // their answer), so for the other cards the Shield works when the round closes.
            if ($attack->card === 'gag') {
                $this->answerWith('shield', $attack->player_id, $attack);
            }

            return;
        }
        $this->answerWith('shield', $target, $attack);
    }

    /** A Gag that comes back to a player who has already written has nothing left to shorten. */
    private function markLate(CardPlay $gag): void
    {
        if ($gag->card === 'gag' && $this->round->answers()->where('author_id', $gag->player_id)->exists()) {
            $gag->update(['data' => ['late' => true]]);
        }
    }

    /** Shields of players whose own card came back from a Mirror (see defend). */
    private function lateShields(): void
    {
        if (! config('cards.defence_automatic')) {
            return;
        }
        $plays = $this->plays();
        foreach ($plays as $play) {
            $answers = $plays->where('against_id', $play->id);
            if ($play->card !== 'gag' && $answers->contains('card', 'mirror') && ! $answers->contains('card', 'shield')) {
                $this->answerWith('shield', $play->player_id, $play);
            }
        }
    }

    private function answerWith(string $defence, string $player, CardPlay $attack): bool
    {
        $card = $this->hand($player)->firstWhere('card', $defence);
        if ($card === null || $this->energyLeft($player) < self::cost($defence)) {
            return false;
        }
        $this->put($card, null, $attack->id);

        return true;
    }

    // ---------- Second guess ----------

    /** Whether the round must wait: somebody with Second guess has voted and may still look at the votes. */
    public function holdsForSecondGuess(): bool
    {
        $voted = $this->round->guesses()->pluck('voter_id')->all();
        $open = $this->plays()->filter(fn (CardPlay $p) => $p->card === 'second' && ! ($p->data['used'] ?? false)
            && in_array($p->player_id, $voted, true) && in_array($p->player_id, $this->round->voters, true));
        if ($open->isEmpty()) {
            return false;
        }
        if ($this->round->second_ends_at === null) {
            DB::table('rounds')->where('id', $this->round->id)->whereNull('second_ends_at')->whereNull('closed_at')
                ->update(['second_ends_at' => now()->addSeconds((int) config('cards.second_guess_seconds'))]);
            $this->round->refresh();
        }

        return $this->round->second_ends_at !== null && now()->lessThan($this->round->second_ends_at);
    }

    /** The one look at the votes is used: another slot, or null to keep the vote. */
    public function secondGuess(string $player, ?int $slot): void
    {
        $this->change(function () use ($player, $slot) {
            $play = $this->openSecond($player) ?? throw new Refused('no_second');
            $guess = $this->round->guesses()->where('voter_id', $player)->first() ?? throw new Refused('no_second');
            $changed = false;
            $from = $this->tally($player)['pick'];
            if ($slot !== null) {
                $id = $this->round->answer_order[$slot] ?? null;
                $answer = $id === null ? null : $this->round->answers()->whereKey($id)->first();
                if ($answer === null) {
                    throw new Refused('no_such_answer');
                }
                if ($answer->author_id === $player) {
                    throw new Refused('own_answer');
                }
                $changed = (int) $guess->answer_id !== (int) $answer->id;
                $guess->update(['answer_id' => $answer->id]);
            }
            $play->update(['data' => ['used' => true, 'changed' => $changed, 'from' => $from]]);
        });
    }

    private function openSecond(string $player): ?CardPlay
    {
        if ($this->round->isClosed() || $this->round->second_ends_at === null || now()->greaterThanOrEqualTo($this->round->second_ends_at)) {
            return null;
        }

        return $this->plays()->first(fn (CardPlay $p) => $p->card === 'second' && $p->player_id === $player && ! ($p->data['used'] ?? false));
    }

    // ---------- the answers close, the round closes ----------

    /** Runs when the answers close, before their order is made: open choices are made, Disguise takes the AI's words. */
    public function settle(): void
    {
        // In a round that was given up the drawn cards belong to the newer one.
        $open = $this->superseded() ? collect() : HandCard::where(['room_id' => $this->round->room_id, 'game' => $this->round->game, 'state' => 'offered'])->orderBy('id')->get()->groupBy('player_id');
        foreach ($open as $player => $offered) {
            // Nobody chose: the first drawn card, and only if the hand has room for it.
            $room = $this->hand((string) $player)->count() < (int) config('cards.hand_limit');
            foreach ($offered->values() as $i => $card) {
                $card->update(['state' => $i === 0 && $room ? 'hand' : 'gone']);
            }
        }
        $ai = $this->round->answers()->where('author_id', 'AI')->value('text');
        foreach ($this->plays()->where('card', 'disguise') as $play) {
            $own = $this->round->answers()->where('author_id', $play->player_id)->first();
            if ($ai !== null) {
                $own === null
                    ? Answer::create(['round_id' => $this->round->id, 'author_id' => $play->player_id, 'text' => $ai])
                    : $own->update(['text' => $ai]);

                continue;
            }
            // No answer of the AI to wear: the card comes back, and what the player had typed counts (or nothing).
            $this->giveBack($play);
            if ($own !== null && $own->text === '') {
                $own->delete();
            }
        }
    }

    /**
     * What the cards did, once the round closes (inside the transaction that closes it). Moves stolen cards, and
     * returns what the round stores: `public` for everybody, `news` for the two players of each Pickpocket.
     *
     * @return array{points: array<string, int>, found: int, public: array<string, mixed>, news: array<int, array<string, string>>}
     */
    public function close(): array
    {
        $this->lateShields();
        $answers = $this->round->answers()->get(['id', 'author_id']);
        $guesses = $this->round->guesses()->orderBy('id')->get(['voter_id', 'answer_id']);
        $done = Resolver::resolve([
            'players' => $this->players(),
            'plays' => $this->playList(),
            'answers' => $answers->map(fn ($a) => ['id' => $a->id, 'author' => $a->author_id])->all(),
            'votes' => $guesses->map(fn ($g) => ['voter' => $g->voter_id, 'answer' => (int) $g->answer_id])->all(),
            'hands' => collect($this->players())->mapWithKeys(fn (string $p) => [$p => $this->hand($p)->pluck('card')->all()])->all(),
            'boost' => $this->round->boost ?? [],
            'random' => $this->roll(...),
        ]);
        $news = [];
        // The same moves in the same order as in Resolver::pickpockets: a stolen card is the newest of its new hand.
        $hands = collect($this->players())->mapWithKeys(fn (string $p) => [$p => $this->hand($p)->values()->all()])->all();
        foreach ($done['steals'] as $steal) {
            if ($steal['card'] === null) {
                continue;
            }
            [$card] = array_splice($hands[$steal['victim']], $steal['index'], 1);
            $card->update(['player_id' => $steal['thief'], 'look' => null]);
            $hands[$steal['thief']][] = $card;
            if (count($hands[$steal['thief']]) > (int) config('cards.hand_limit')) {
                array_shift($hands[$steal['thief']])->update(['state' => 'gone']);
            }
            $news[] = ['thief' => $steal['thief'], 'victim' => $steal['victim'], 'card' => $steal['card']];
        }
        $ai = $answers->firstWhere('author_id', 'AI')?->id;

        return [
            'points' => array_filter($done['points'], fn (int $p) => $p !== 0),
            'found' => $ai === null ? 0 : $guesses->where('answer_id', $ai)->count(),
            'public' => [
                'plays' => $this->reveal($done),
                'names' => (object) array_filter($done['names'], fn (string $named, string $writer) => $named !== $writer, ARRAY_FILTER_USE_BOTH),
                'framed' => (object) $done['framedBy'],
                'gagged' => $done['gagged'],
                'disguised' => $done['disguised'],
                'reasons' => (object) $done['reasons'],
                'boost' => $this->boosted($done['disguised']),
            ],
            'news' => $news,
        ];
    }

    /** The plays as every page shows them after the vote. The card a Pickpocket took is not in here: only the two know it. */
    private function reveal(array $done): array
    {
        $against = [];
        foreach ($done['steps'] as $step) {
            if ($step['against'] ?? null) {
                $against[$step['play']] = $done['plays'][$step['against']['play']]['id'];
            }
        }
        $changed = array_column(array_filter($this->playList(), fn (array $p) => $p['changed']), 'id');
        $automatic = array_column(array_filter($this->playList(), fn (array $p) => $p['against'] !== null), 'id');
        // Second guess: the slot of the first vote, also when it was kept or the time ran out.
        $first = $this->plays()->where('card', 'second')->mapWithKeys(fn (CardPlay $p) => [$p->hand_card_id => $p->data['from'] ?? $this->tally($p->player_id)['pick']])->all();
        $list = [];
        foreach ($done['plays'] as $i => $p) {
            $nothing = in_array($p['outcome'], ['fizzled', 'empty', 'too_late', 'no_human_answer'], true);
            $list[] = [
                'id' => $p['id'], 'by' => $p['player'], 'card' => $p['card'], 'target' => $p['target'],
                'automatic' => in_array($p['id'], $automatic, true),
                'status' => $nothing ? 'nothing' : $p['status'],
                'reason' => $nothing ? Words::nothing($p['outcome'], $p['card']) : null,
                'against' => $against[$i] ?? null,
                'changed' => in_array($p['id'], $changed, true),
                'from' => $first[$p['id']] ?? null,
            ];
        }

        return $list;
    }

    // ---------- time to choose ----------

    /** Seconds this player may write longer: as long as choosing one of two cards took, or takes so far, up to the limit. */
    public function extraSeconds(string $player): int
    {
        if ($player === $this->round->asker_id) {
            return 0;   // writes no answer
        }
        $most = (int) config('cards.last_place_choose_seconds');
        $chosen = DB::table('card_draws')->where('round_id', $this->round->id)->where('player_id', $player)->value('chosen_at');
        if ($chosen === null && ! $this->isChoosing($player)) {
            return 0;
        }

        return min($most, max(0, (int) $this->round->created_at->diffInSeconds($chosen ?? now())));
    }

    /** Seconds for which this player's clock still stands: they are choosing. */
    public function holdSeconds(string $player): int
    {
        return $player !== $this->round->asker_id && $this->isChoosing($player) ? (int) config('cards.last_place_choose_seconds') - $this->extraSeconds($player) : 0;
    }

    /**
     * Seconds the answers stay open longer because of a player who chose (or still does) and has not written. Somebody
     * in Disguise counts as still writing, as for everybody else.
     */
    public function waitSeconds(): int
    {
        $written = array_diff($this->round->answers()->pluck('author_id')->all(), $this->plays()->where('card', 'disguise')->pluck('player_id')->all());
        $missing = array_filter(array_diff($this->present(), $written, [$this->round->asker_id]), $this->isHere(...));

        return max([0, ...array_map(fn (string $p) => $this->isChoosing($p) ? (int) config('cards.last_place_choose_seconds') : $this->extraSeconds($p), array_values($missing))]);
    }

    /** A sign of life from the page of a player who drew in this round (it asks every 2.5 s). */
    public function seenBy(string $player): void
    {
        if ($this->extraSeconds($player) === 0 && ! $this->isChoosing($player)) {
            return;   // nobody ever waits for them
        }
        DB::table('card_draws')->where('round_id', $this->round->id)->where('player_id', $player)
            ->where(fn ($q) => $q->whereNull('seen_at')->orWhere('seen_at', '<', now()->subSeconds(2)))->update(['seen_at' => now()]);
    }

    /** The page asked for the round lately: a phone that is off or a closed tab holds nobody up. */
    private function isHere(string $player): bool
    {
        $seen = DB::table('card_draws')->where('round_id', $this->round->id)->where('player_id', $player)->value('seen_at');

        return now()->subSeconds(self::GONE_SECONDS)->lessThan($seen ?? $this->round->created_at);
    }

    private function isChoosing(string $player): bool
    {
        return $this->cardsOf($player, 'offered')->count() > 1;
    }

    // ---------- what one player sees ----------

    /** My cards in the open round; null for somebody who is not in it. */
    public function state(string $player): ?array
    {
        $draw = DB::table('card_draws')->where('round_id', $this->round->id)->where('player_id', $player)->first();
        if ($draw === null) {
            return null;
        }
        $stage = $this->stage($player);
        $open = $stage === 'writing';
        $hand = $this->hand($player);
        $offered = $this->cardsOf($player, 'offered')->get();
        $plays = $this->plays();
        $mine = $plays->where('player_id', $player);
        $total = Energy::forRound((int) $this->round->game_round);
        $second = $this->round->second_ends_at !== null && ! $this->round->isClosed() ? $this->openSecond($player) : null;
        $card = fn (HandCard $c) => ['id' => $c->id, 'card' => $c->card];
        $drawn = $offered->isNotEmpty() ? $offered : $hand->where('drawn_round_id', $this->round->id);

        return [
            'round' => (int) $this->round->game_round,
            'energy' => ['left' => $total - (int) $mine->sum('cost'), 'total' => $total, 'max' => (int) config('cards.energy.max'),
                'next' => Energy::forRound((int) $this->round->game_round + 1)],
            'hand' => $hand->map(fn (HandCard $c) => $this->describe($player, $c))->values()->all(),
            'draw' => ['last' => (bool) $draw->last_place, 'cards' => $drawn->map($card)->values()->all(),
                'choose' => match (true) {
                    ! $open || $offered->isEmpty() => null,
                    $offered->count() > 1 => 'keep',
                    default => 'drop',
                }],
            // The number of the card, not of the play: gaps between plays would tell that a defence worked.
            'played' => $mine->map(fn (CardPlay $p) => [
                'id' => $p->hand_card_id, 'card' => $p->card, 'target' => $p->target_id,
                'can_take_back' => $this->canTakeBack($p, $stage),
                'peek' => $p->card === 'peek' ? ['text' => $p->data['text'] ?? null] : null,
                'automatic' => $p->against_id !== null,
            ])->values()->all(),
            // Face down: only how many. Not among them: a Shield or Mirror that worked by itself, and cards on me (a
            // number that goes up together with a Gag would say who played it).
            'counts' => (object) $plays->whereNull('against_id')->reject(fn (CardPlay $p) => $p->target_id === $player)->countBy('player_id')->all(),
            'gag' => ($gag = $this->gagOn($player)) === null ? null : [...$gag, 'text' => Words::gag()],
            'disguised' => $mine->contains('card', 'disguise'),
            // Only my own Disguise is taken into account: the others' must not show.
            'boost' => $this->boosted($mine->contains('card', 'disguise') ? [$player] : []),
            'boost_from' => Deck::boostFrom($this->target()),
            'news' => $this->newsFor($player),
            'second' => $this->round->second_ends_at === null || $this->round->isClosed() ? null : [
                'yours' => $second !== null,
                'seconds_left' => max(0, (int) ceil(now()->diffInSeconds($this->round->second_ends_at, false))),
                ...($second === null ? ['counts' => null, 'pick' => null] : $this->tally($player)),
            ],
        ];
    }

    /**
     * The players whose right guess gives more this round, without these in Disguise if their guess gives nothing.
     *
     * @param  array<int, string>  $disguised
     * @return array<int, string>
     */
    private function boosted(array $disguised): array
    {
        return array_values(array_diff($this->round->boost ?? [], config('cards.disguise_no_guess_point') ? $disguised : []));
    }

    /** The length this player must keep to, or null. */
    public function gagOn(string $player): ?array
    {
        $done = Resolver::resolve(['players' => $this->players(), 'plays' => array_values(array_filter($this->playList(), fn (array $p) => $p['card'] !== 'pickpocket'))]);

        return in_array($player, $done['gagged'], true) && ! in_array($player, $done['disguised'], true) ? self::gagRule() : null;
    }

    public function isDisguised(string $player): bool
    {
        return $this->plays()->contains(fn (CardPlay $p) => $p->player_id === $player && $p->card === 'disguise');
    }

    /** @return array<int, string> the cards played in this round, without who (analytics) */
    public function playedCards(): array
    {
        return $this->plays()->pluck('card')->sort()->values()->all();
    }

    private function describe(string $player, HandCard $card): array
    {
        $why = $this->why($player, $card, null);
        $targets = null;
        if ($why === null && self::needsPlayer($card->card)) {
            $targets = array_map(function (string $id) use ($player, $card) {
                $no = $this->why($player, $card, $id);

                return ['id' => $id, 'why' => $no === null ? null : Words::why($no, $card->card)];
            }, array_values(array_diff($this->players(), [$player])));
            if (array_filter($targets, fn (array $t) => $t['why'] === null) === []) {
                $why = Play::NOBODY;
            }
        }
        $look = $this->lookOf($card);

        return ['id' => $card->id, 'card' => $card->card, 'why' => $why === null ? null : Words::why($why, $card->card),
            'automatic' => $this->automatic($card->card), 'targets' => $targets,
            'look' => $look === null ? null : ['target' => $look['target'], 'text' => $look['text']]];
    }

    private function automatic(string $card): bool
    {
        return in_array($card, ['shield', 'mirror'], true) && (bool) config('cards.defence_automatic');
    }

    /** @return array{counts: array<int, int>, pick: int|null} how many others picked each slot */
    private function tally(string $player): array
    {
        $slots = array_flip($this->round->answer_order ?? []);
        $counts = array_fill(0, count($slots), 0);
        $pick = null;
        foreach ($this->round->guesses()->get(['voter_id', 'answer_id']) as $g) {
            $slot = $slots[(int) $g->answer_id] ?? null;
            if ($g->voter_id === $player) {
                $pick = $slot;
            } elseif ($slot !== null) {
                $counts[$slot]++;
            }
        }

        return ['counts' => $counts, 'pick' => $pick];
    }

    /** What Pickpocket did to this player's hand in the round before: only the two of them learn the card. */
    private function newsFor(string $player): array
    {
        $news = [];
        foreach ($this->roundBefore()?->card_effects['news'] ?? [] as $n) {
            if ($n['thief'] === $player) {
                $news[] = ['kind' => 'took', 'player' => $n['victim'], 'card' => $n['card']];
            } elseif ($n['victim'] === $player) {
                $news[] = ['kind' => 'lost', 'player' => $n['thief'], 'card' => $n['card']];
            }
        }

        return $news;
    }

    // ---------- helpers ----------

    /** Runs a change under the write lock: the first statement writes, so changes of one round come one after another. */
    private function change(Closure $run): void
    {
        DB::transaction(function () use ($run) {
            DB::table('rounds')->where('id', $this->round->id)->update(['updated_at' => now()]);
            $this->round->refresh();
            $run();
        });
    }

    private function mustBeOpen(): void
    {
        if ($this->round->isLocked() || $this->round->isClosed() || $this->superseded()) {
            throw new Refused(Play::WRONG_STAGE);
        }
    }

    /** @return array<int, string> the players who are still in the round ('one': its voters are only the asker) */
    private function present(): array
    {
        return $this->round->ruleset === 'one' ? $this->players() : array_values(array_intersect($this->players(), $this->round->voters));
    }

    /** A newer round of the same game is open: this one was given up. */
    private function superseded(): bool
    {
        return Round::where('room_id', $this->round->room_id)->where('game', $this->round->game)->where('id', '>', $this->round->id)->exists();
    }

    /** 'writing' until the answers close, then 'voting' until this player has voted, then 'closed'. */
    private function stage(string $player): string
    {
        return match (true) {
            $this->round->isClosed() || $this->superseded() => 'closed',
            ! $this->round->isLocked() => $this->round->timeIsUpFor($player) ? 'closed' : 'writing',
            in_array($player, $this->round->voters, true) && ! $this->round->timeIsUp() && ! $this->round->guesses()->where('voter_id', $player)->exists() => 'voting',
            default => 'closed',
        };
    }

    /** The card if this player may play it now (on this player), else a refusal with the reason. */
    private function playable(string $player, int $cardId, ?string $target): HandCard
    {
        $this->round->refresh();
        $card = $this->hand($player)->firstWhere('id', $cardId) ?? throw new Refused(Play::NOT_IN_HAND);
        if ($this->automatic($card->card)) {
            throw new Refused('automatic');
        }
        if (self::needsPlayer($card->card) !== ($target !== null)) {
            throw new Refused($target === null ? Play::TARGET_REQUIRED : Play::TARGET_NOT_ALLOWED);
        }
        $why = $this->why($player, $card, $target);

        return $why === null ? $card : throw new Refused($why, Words::why($why, $card->card));
    }

    /** Why not, as a code; with a null target only what does not depend on the target. */
    private function why(string $player, HandCard $card, ?string $target): ?string
    {
        if ($this->cardsOf($player, 'offered')->exists()) {
            return 'choosing';
        }
        if (! in_array($player, $this->present(), true)) {
            return 'left';
        }
        $plays = $this->plays();
        $code = Play::check([
            'ruleset' => $this->round->ruleset,
            'players' => $this->players(),
            // Who left cannot be hit any more.
            'present' => $this->present(),
            'asker' => $this->round->asker_id === '' ? null : $this->round->asker_id,
            'stage' => $this->stage($player),
            'hand' => [$card->card],
            'energy' => Energy::forRound((int) $this->round->game_round),
            'plays' => $plays->map(fn (CardPlay $p) => ['player' => $p->player_id, 'card' => $p->card, 'target' => $p->target_id])->all(),
            'last_round_targets' => [$player => $this->targetsBefore($player)],
            'answered' => $this->answeredFor($player),
        ], $player, $card->card, $target);

        return $code === Play::OK || ($target === null && $code === Play::TARGET_REQUIRED) ? null : $code;
    }

    private function put(HandCard $card, ?string $target, ?int $against = null): CardPlay
    {
        // The state in the condition: a card leaves the hand once.
        if (HandCard::whereKey($card->id)->where('state', 'hand')->update(['state' => 'played']) !== 1) {
            throw new Refused(Play::NOT_IN_HAND);
        }

        // A card that was waiting because the hand was full has room now.
        $offered = $this->cardsOf($card->player_id, 'offered')->get();
        if ($offered->count() === 1 && $this->hand($card->player_id)->count() < (int) config('cards.hand_limit')) {
            $offered->first()->update(['state' => 'hand']);
        }

        return CardPlay::create(['round_id' => $this->round->id, 'hand_card_id' => $card->id, 'player_id' => $card->player_id,
            'card' => $card->card, 'target_id' => $target, 'cost' => self::cost($card->card), 'against_id' => $against]);
    }

    private function giveBack(CardPlay $play): void
    {
        HandCard::whereKey($play->hand_card_id)->update(['state' => 'hand']);
        $play->delete();
    }

    private function canTakeBack(CardPlay $play, string $stage): bool
    {
        if ($stage === 'closed' || ($stage === 'voting' && config("cards.cards.$play->card.until") !== 'vote') || $play->target_id !== null || $play->against_id !== null) {
            return false;
        }

        // Once written: a Disguise is on that answer, and a Shield or Mirror played by hand may have freed it from a Gag.
        return ! in_array($play->card, ['disguise', 'shield', 'mirror'], true) || ! $this->round->answers()->where('author_id', $play->player_id)->exists();
    }

    /**
     * Who has written, as this player may know it: others in Disguise count as still writing until the answers close,
     * else a Peek or a Swap would tell who they are.
     *
     * @return array<int, string>
     */
    public function answeredFor(string $player): array
    {
        $answered = $this->round->answers()->pluck('author_id')->all();
        if ($this->round->isLocked()) {
            return $answered;
        }
        $hidden = $this->plays()->where('card', 'disguise')->where('player_id', '!=', $player)->pluck('player_id')->all();

        return array_values(array_diff($answered, $hidden));
    }

    /** What this player wrote themselves; null when their answer will be the AI's (Peek and Swap show human answers only). */
    private function ownWords(string $player): ?string
    {
        return $player === 'AI' || $this->isDisguised($player) ? null : $this->round->answers()->where('author_id', $player)->value('text');
    }

    /** @return array{round: int, target: string, text: string|null}|null this round's look with a Swap */
    private function lookOf(HandCard $card): ?array
    {
        return ($card->look['round'] ?? null) === $this->round->id ? $card->look : null;
    }

    private function energyLeft(string $player): int
    {
        return Energy::forRound((int) $this->round->game_round) - (int) $this->plays()->where('player_id', $player)->sum('cost');
    }

    /** @param array<int, string> $cards */
    private function give(string $player, array $cards, string $state): void
    {
        foreach ($cards as $card) {
            HandCard::create(['room_id' => $this->round->room_id, 'game' => $this->round->game, 'player_id' => $player,
                'card' => $card, 'state' => $state, 'drawn_round_id' => $this->round->id]);
        }
    }

    /** @return array<int, string> */
    private function players(): array
    {
        return $this->round->players ?? $this->round->voters;
    }

    private function cardsOf(string $player, ?string $state)
    {
        return HandCard::where(['room_id' => $this->round->room_id, 'game' => $this->round->game, 'player_id' => $player])
            ->when($state !== null, fn ($q) => $q->where('state', $state))->orderBy('id');
    }

    /** @return Collection<int, HandCard> oldest first */
    private function hand(string $player): Collection
    {
        return $this->cardsOf($player, 'hand')->get()->toBase();
    }

    /** @return Collection<int, CardPlay> */
    private function plays(): Collection
    {
        return CardPlay::where('round_id', $this->round->id)->orderBy('id')->get()->toBase();
    }

    /** @return array<int, array<string, mixed>> the plays as the pure rules take them */
    private function playList(): array
    {
        $plays = $this->plays();
        $cardOf = $plays->pluck('hand_card_id', 'id');

        return $plays->map(fn (CardPlay $p) => ['id' => $p->hand_card_id, 'player' => $p->player_id, 'card' => $p->card, 'target' => $p->target_id,
            'against' => $p->against_id === null ? null : $cardOf[$p->against_id], 'late' => (bool) ($p->data['late'] ?? false), 'changed' => (bool) ($p->data['changed'] ?? false)])->values()->all();
    }

    /** Points to win this game. */
    private function target(): int
    {
        return (int) ($this->round->room?->target ?? Scoring::DEFAULT_TARGET);
    }

    private static function cost(string $card): int
    {
        return (int) config("cards.cards.$card.cost");
    }

    private static function needsPlayer(string $card): bool
    {
        return (bool) config("cards.cards.$card.needs_target");
    }

    private function roll(): float
    {
        return $this->random->getInt(0, 999_999) / 1_000_000;
    }

    /** @return array<int, string> */
    private function draw(int $count): array
    {
        return array_map(fn () => Deck::draw($this->roll(...)), $count > 0 ? range(1, $count) : []);
    }

    private function roundBefore(): ?Round
    {
        return Round::where('room_id', $this->round->room_id)->where('game', $this->round->game)->where('id', '<', $this->round->id)->whereNotNull('closed_at')->latest('id')->first();
    }

    /** @return array<int, string> */
    private function targetsBefore(string $player): array
    {
        $before = $this->roundBefore();

        return $before === null ? [] : CardPlay::where('round_id', $before->id)->where('player_id', $player)->whereNotNull('target_id')->pluck('target_id')->all();
    }

    /** @return array<string, int> */
    private function totalsBefore(): array
    {
        return $this->roundBefore()?->gameTotals() ?? [];
    }
}
