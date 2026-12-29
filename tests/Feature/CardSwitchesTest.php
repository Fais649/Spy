<?php

use App\Events\GuessMade;
use App\Events\RoundClosed;
use App\Game\Cards\CardTable;
use App\Game\Cards\Deck;
use App\Game\Scoring;
use App\Models\CardPlay;
use App\Models\HandCard;
use App\Models\Room;
use App\Models\Round;
use Illuminate\Support\Facades\Event;

// The other setting of every switch in config/cards.php, and requests that come twice, late, or made by hand.
// The helpers (card_game, card_round, play_card ...) are in CardsTest.php.

beforeEach(function () {
    Event::fake([GuessMade::class, RoundClosed::class]);
    Room::create(['name' => 'KX7Q', 'slug' => 'kx7q', 'code' => 'KX7Q']);
});

// ---------- the switches ----------

test('Shield and Mirror played by hand, when they do not work by themselves', function () {
    config(['cards.defence_automatic' => false]);
    card_game($this);
    $id = card_round($this, ['ann' => ['frame'], 'bob' => ['shield'], 'cat' => ['gag'], 'dan' => ['mirror']]);
    expect(cards_of($this, $id, 'bob')['hand'][0])->toMatchArray(['automatic' => false, 'why' => null]);
    play_card($this, $id, 'bob', 'shield')->assertOk()->assertJsonPath('cards.energy.left', 4)->assertJsonPath('cards.played.0.can_take_back', true);
    play_card($this, $id, 'ann', 'frame', 'bob')->assertOk();
    // dan holds a Mirror but has not played it: the Gag works.
    play_card($this, $id, 'cat', 'gag', 'dan')->assertOk();
    expect(cards_of($this, $id, 'dan')['gag'])->not->toBeNull()->and(CardPlay::where('card', 'mirror')->exists())->toBeFalse();
    call_as($this, 'dan', 'POST', "/rounds/$id/answers", ['text' => 'short one'])->assertCreated();
    write_as($this, $id, ['ann', 'bob', 'cat']);
    write_ai($this, $id);
    $res = vote_all($this, $id, ['ann' => 'AI', 'bob' => 'AI', 'cat' => 'bob', 'dan' => 'bob']);
    expect($res['points'])->toEqual(['ann' => 1, 'bob' => 3])->and($res['cards']['framed'])->toBe([]);
    expect(array_column($res['cards']['plays'], 'status', 'card')['frame'])->toBe('stopped');
});

test('Swap without a look at the answer', function () {
    config(['cards.swap_preview' => false]);
    card_game($this);
    $id = card_round($this, ['ann' => ['swap']]);
    write_as($this, $id, ['bob']);
    $look = play_card($this, $id, 'ann', 'swap', 'bob', true)->assertStatus(409)->assertJson(['error' => 'no_look']);
    expect($look->getContent())->not->toContain('words of bob');
    $played = play_card($this, $id, 'ann', 'swap', 'bob')->assertOk();
    expect($played->getContent())->not->toContain('words of bob');
    write_as($this, $id, ['ann', 'cat', 'dan']);
    write_ai($this, $id);
    expect(vote_all($this, $id, VOTES)['cards']['names'])->toEqual(['ann' => 'bob', 'bob' => 'ann']);
});

test('several Disguises in one round, when that is allowed', function () {
    config(['cards.disguise_once_per_round' => false]);
    card_game($this);
    $id = card_round($this, ['ann' => ['disguise'], 'bob' => ['disguise']]);
    play_card($this, $id, 'ann', 'disguise')->assertOk();
    play_card($this, $id, 'bob', 'disguise')->assertOk();
    write_as($this, $id, FOUR);
    write_ai($this, $id, 'cat');
    $res = vote_all($this, $id, ['ann' => 'bob', 'bob' => 'ann', 'cat' => 'AI', 'dan' => 'ann']);
    $texts = array_column($res['answers'], 'text', 'author_id');
    expect($texts['ann'])->toBe($texts['AI'])->and($texts['bob'])->toBe($texts['AI'])->and($res['points'])->toEqual(['ann' => 2, 'bob' => 1, 'cat' => 1]);
});

test('Disguise needs as many players as the config says', function () {
    card_game($this);
    $three = ['ann', 'bob', 'cat'];
    $id = card_round($this, ['ann' => ['disguise']], $three);
    play_card($this, $id, 'ann', 'disguise')->assertStatus(409)->assertJson(['error' => 'too_few_players']);
    config(['cards.cards.disguise.min_players' => 3]);
    play_card($this, $id, 'ann', 'disguise')->assertOk();
});

test('the numbers and modes of the page come from the config', function () {
    expect(CardTable::pageRules())->toMatchArray(['target' => 10, 'start_energy' => 2, 'modes' => ['all', 'auto']]);
    $cards = array_map(fn (array $c) => [...$c, 'rulesets' => ['one', 'all', 'auto'], 'min_players' => 2], config('cards.cards'));
    config(['cards.default_target' => 5, 'cards.energy.start' => 1, 'cards.cards' => $cards, 'cards.defence_automatic' => false, 'cards.swap_preview' => false, 'cards.start_hand' => 0]);
    $rules = CardTable::pageRules();
    expect($rules)->toMatchArray(['target' => 5, 'start_energy' => 1, 'modes' => ['one', 'all', 'auto'], 'automatic' => false, 'swap_preview' => false])
        ->and($rules['texts']['shield'])->toBe('Stops a card played on you.')->and($rules['names']['double'])->toBe('Double or nothing');
    foreach ($rules['texts'] as $text) {
        expect($text)->not->toBe('');
    }
    card_game($this);
    $id = call_as($this, 'ann', 'POST', '/rooms/KX7Q/rounds', ['question' => 'why', 'ruleset' => 'one', 'players' => ['ann', 'bob']])->json('round_id');
    $state = cards_of($this, $id, 'bob');
    expect($state['energy'])->toMatchArray(['total' => 1, 'next' => 2])->and($state['hand'])->toHaveCount(1);
});

/** Plays rounds in which only `winner` finds the AI, until they have that many points. */
function lead(mixed $test, string $winner, int $points): void
{
    for ($i = 0; $i < $points; $i++) {
        $id = card_round($test);
        write_as($test, $id, FOUR);
        write_ai($test, $id);
        // Everybody else takes the winner's own answer for nothing: no vote but the winner's.
        call_as($test, 'ann', 'POST', "/rounds/$id/voting")->assertOk();
        call_as($test, $winner, 'POST', "/rounds/$id/guesses", ['slot' => slots_by_author($id)['AI']])->assertOk();
        $test->travel(120)->seconds();
        call_as($test, 'ann', 'GET', "/rounds/$id")->assertJsonPath('closed', true);
    }
}

test('from 5 of 10 points on, a right guess of the last places gives one point more, with Double 3', function (bool $on) {
    config(['cards.last_third_bonus' => $on]);
    card_game($this);
    lead($this, 'ann', 4);
    $id = card_round($this);
    expect(cards_of($this, $id, 'ann')['boost'])->toBe([]);   // 4 points: not yet
    write_as($this, $id, FOUR);
    write_ai($this, $id);
    vote_all($this, $id, ['ann' => 'AI', 'bob' => 'cat', 'cat' => 'dan', 'dan' => 'AI']);   // ann 5, bob 0, cat 1, dan 2
    $id = card_round($this, ['bob' => ['double']]);
    $boost = $on ? ['bob'] : [];
    foreach (FOUR as $p) {
        expect(cards_of($this, $id, $p))->toMatchArray(['boost' => $boost, 'boost_from' => $on ? 5 : null]);
    }
    play_card($this, $id, 'bob', 'double')->assertOk();
    write_as($this, $id, FOUR);
    write_ai($this, $id);
    $res = vote_all($this, $id, ['ann' => 'dan', 'bob' => 'AI', 'cat' => 'AI', 'dan' => 'cat']);
    expect($res['points'])->toEqual(['bob' => $on ? 3 : 2, 'cat' => 2, 'dan' => 1])->and($res['totals'])->toEqual(['ann' => 5, 'bob' => $on ? 3 : 2, 'cat' => 3, 'dan' => 3]);
    expect($res['cards']['boost'])->toBe($boost)->and(array_column($res['cards']['reasons']['bob'], 'points', 'kind'))->toBe($on ? ['double_right' => 2, 'last_right' => 1] : ['double_right' => 2]);
})->with(['on' => true, 'off' => false]);

test('who gets the bonus: shared last places all, level nobody, all five goals begin at half of the points', function () {
    expect(Deck::boosted(['a' => 5, 'b' => 1, 'c' => 1, 'd' => 4], 10))->toBe(['b', 'c'])
        ->and(Deck::boosted(['a' => 8, 'b' => 8], 10))->toBe([])
        ->and(Deck::boosted(['a' => 4, 'b' => 1], 10))->toBe([])
        ->and(array_map(Deck::boostFrom(...), [3, 5, 7, 10, 15]))->toBe([2, 3, 4, 5, 8]);
    foreach (Scoring::TARGETS as $target) {
        $from = Deck::boostFrom($target);
        expect(Deck::boosted(['a' => $from - 1, 'b' => 0], $target))->toBe([])
            ->and(Deck::boosted(['a' => $from, 'b' => 0], $target))->toBe(['b'])->and($from)->toBeLessThan($target);
    }
    config(['cards.last_third_bonus' => false]);
    expect(Deck::boosted(['a' => 9, 'b' => 1], 10))->toBe([])->and(CardTable::pageRules()['boost_from'])->toBeNull();
});

test('who is in Disguise gets no point for a right guess, also not as the last place, and nobody hears of it before the reveal', function (bool $on) {
    config(['cards.disguise_no_guess_point' => $on]);
    expect(CardTable::pageRules()['disguise_no_guess_point'])->toBe($on)
        ->and(CardTable::pageRules()['texts']['disguise'])->toBe("Your answer is the AI's.".($on ? ' Your own guess gives no point this round.' : ''));
    card_game($this);
    lead($this, 'ann', 5);
    $id = card_round($this, ['bob' => ['disguise']]);
    expect(cards_of($this, $id, 'bob')['boost'])->toBe(['bob', 'cat', 'dan']);
    play_card($this, $id, 'bob', 'disguise')->assertOk()->assertJsonPath('cards.boost', $on ? ['cat', 'dan'] : ['bob', 'cat', 'dan']);
    write_as($this, $id, FOUR);
    write_ai($this, $id);
    call_as($this, 'ann', 'POST', "/rounds/$id/voting")->assertOk();
    foreach (['ann', 'cat', 'dan'] as $p) {
        $state = cards_of($this, $id, $p);
        expect($state['boost'])->toBe(['bob', 'cat', 'dan'])->and($state['disguised'])->toBeFalse()->and(json_encode($state))->not->toContain('"disguise"');
    }
    $res = vote_all($this, $id, ['ann' => 'bob', 'bob' => 'AI', 'cat' => 'AI', 'dan' => 'ann']);
    // bob: the vote of ann counts, the own right guess (1, and 1 for the last place) only without the rule.
    expect($res['points'])->toEqual(['ann' => 1, 'bob' => $on ? 1 : 3, 'cat' => 2])->and($res['found'])->toBe(2)
        ->and(array_column($res['cards']['reasons']['bob'], 'points', 'kind'))->toEqual($on ? ['taken' => 1, 'disguised' => 0] : ['taken' => 1, 'found' => 1, 'last_right' => 1])
        ->and($res['cards']['boost'])->toBe($on ? ['cat', 'dan'] : ['bob', 'cat', 'dan']);
})->with(['on' => true, 'off' => false]);

test('a Disguise that was refused or came back does not take the point of a right guess', function () {
    card_game($this);
    $id = card_round($this, ['ann' => ['disguise'], 'bob' => ['disguise'], 'cat' => ['disguise']]);
    $play = play_card($this, $id, 'cat', 'disguise')->json('cards.played.0.id');
    call_as($this, 'cat', 'POST', "/rounds/$id/cards/back", ['play' => $play])->assertOk();
    play_card($this, $id, 'ann', 'disguise')->assertOk();
    play_card($this, $id, 'bob', 'disguise')->assertStatus(409)->assertJson(['error' => 'disguise_taken']);
    write_as($this, $id, FOUR);
    write_ai($this, $id);
    $res = vote_all($this, $id, ['ann' => 'AI', 'bob' => 'AI', 'cat' => 'AI', 'dan' => 'cat']);
    expect($res['points'])->toEqual(['bob' => 1, 'cat' => 2])->and($res['found'])->toBe(3)->and($res['cards']['disguised'])->toBe(['ann']);
});

test('Disguise counts the players who are still there when it is played', function () {
    card_game($this);
    $id = card_round($this, ['ann' => ['disguise'], 'bob' => ['disguise', 'frame']]);
    call_as($this, 'ann', 'POST', "/rounds/$id/absent", ['player_id' => 'dan'])->assertOk();
    play_card($this, $id, 'ann', 'disguise')->assertStatus(409)->assertJson(['error' => 'too_few_players', 'message' => 'Needs 4 players.']);
    $ann = cards_of($this, $id, 'ann');
    expect($ann['energy']['left'])->toBe(5)->and($ann['hand'][0])->toMatchArray(['card' => 'disguise', 'why' => 'Needs 4 players']);
    play_card($this, $id, 'bob', 'frame', 'cat')->assertOk();   // the other cards go on
});

test('a Disguise that was played stays when somebody leaves after it', function () {
    card_game($this);
    $id = card_round($this, ['ann' => ['disguise']]);
    play_card($this, $id, 'ann', 'disguise')->assertOk();
    call_as($this, 'ann', 'POST', "/rounds/$id/absent", ['player_id' => 'dan'])->assertOk();
    call_as($this, 'ann', 'POST', "/rounds/$id/answers", ['text' => ''])->assertCreated();
    write_as($this, $id, ['bob', 'cat']);
    write_ai($this, $id, 'bob');
    $res = vote_all($this, $id, ['ann' => 'AI', 'bob' => 'ann', 'cat' => 'ann']);
    expect(array_column($res['answers'], 'text', 'author_id')['ann'])->toBe('the AI wrote this')->and($res['points'])->toEqual(['ann' => 2]);
});

test('others see a player in Disguise as still writing until the answers close', function () {
    card_game($this);
    $id = card_round($this, ['ann' => ['disguise']]);
    play_card($this, $id, 'ann', 'disguise')->assertOk();
    call_as($this, 'ann', 'POST', "/rounds/$id/answers", ['text' => ''])->assertCreated();
    write_as($this, $id, ['bob']);
    $see = fn (string $p) => call_as($this, $p, 'GET', "/rounds/$id")->json();
    expect($see('bob')['answered'])->toBe(['bob'])->and($see('ann')['answered'])->toBe(['ann', 'bob'])->and($see('bob')['all_answered'])->toBeFalse();
    write_as($this, $id, ['cat', 'dan']);
    expect($see('bob')['all_answered'])->toBeFalse();   // the AI is missing
    write_ai($this, $id, 'bob');
    // Now the answers can close; until then the list still leaves ann out.
    expect($see('bob')['all_answered'])->toBeTrue()->and($see('bob')['answered'])->toBe(['AI', 'bob', 'cat', 'dan']);
    call_as($this, 'bob', 'POST', "/rounds/$id/reveal")->assertOk()->assertJsonPath('answered', ['AI', 'ann', 'bob', 'cat', 'dan']);
});

// ---------- twice, late, by hand ----------

test('coming back finds the same hand, energy and plays, and draws nothing new', function () {
    card_game($this);
    $id = card_round($this, ['ann' => ['frame', 'peek']]);
    play_card($this, $id, 'ann', 'frame', 'bob')->assertOk();
    $before = cards_of($this, $id, 'ann');
    $this->flushHeaders();
    $room = call_as($this, 'ann', 'GET', '/rooms/KX7Q/round')->assertOk();
    expect($room->json('cards') ?? $room->json('round.cards'))->toBe($before)->and($before['energy']['left'])->toBe(1);
    (new CardTable(Round::find($id)))->deal();
    expect(cards_of($this, $id, 'ann'))->toBe($before);
});

test('the same tap twice plays the card once', function () {
    card_game($this);
    $id = card_round($this, ['ann' => ['frame']]);
    $card = HandCard::where(['player_id' => 'ann', 'state' => 'hand'])->first()->id;
    $body = ['card' => $card, 'target' => 'bob'];
    call_as($this, 'ann', 'POST', "/rounds/$id/cards", $body)->assertOk();
    call_as($this, 'ann', 'POST', "/rounds/$id/cards", $body)->assertStatus(409)->assertJson(['error' => 'not_in_hand']);
    // The other tab, on another player.
    call_as($this, 'ann', 'POST', "/rounds/$id/cards", ['card' => $card, 'target' => 'cat'])->assertStatus(409);
    expect(CardPlay::count())->toBe(1)->and(cards_of($this, $id, 'ann')['energy']['left'])->toBe(1);
    // Taking back twice gives one card.
    $id2 = card_round($this, ['ann' => ['double']]);
    $play = play_card($this, $id2, 'ann', 'double')->json('cards.played.0.id');
    call_as($this, 'ann', 'POST', "/rounds/$id2/cards/back", ['play' => $play])->assertOk();
    call_as($this, 'ann', 'POST', "/rounds/$id2/cards/back", ['play' => $play])->assertStatus(409);
    expect(cards_of($this, $id2, 'ann')['hand'])->toHaveCount(1);
});

test('messages that come late change nothing', function () {
    card_game($this);
    $id = card_round($this, ['ann' => ['frame', 'double'], 'bob' => ['gag']]);
    write_as($this, $id, FOUR);
    write_ai($this, $id);
    vote_all($this, $id, VOTES);
    play_card($this, $id, 'ann', 'double')->assertStatus(409);
    play_card($this, $id, 'bob', 'gag', 'cat')->assertStatus(409);
    // The next round is open; the old one still takes nothing.
    $next = card_round($this, ['ann' => ['frame']]);
    play_card($this, $id, 'ann', 'frame', 'bob')->assertStatus(409);
    expect(CardPlay::count())->toBe(0)->and(cards_of($this, $next, 'ann')['hand'])->toHaveCount(1);
});

test('a request made by hand cannot play a foreign card, overspend, or play as a stranger', function () {
    card_game($this);
    $id = card_round($this, ['ann' => ['frame', 'swap'], 'bob' => ['double', 'gag']]);
    $of = fn (string $p, string $c) => HandCard::where(['player_id' => $p, 'card' => $c, 'state' => 'hand'])->first()->id;
    $post = fn (string $who, array $body, string $path = '') => call_as($this, $who, 'POST', "/rounds/$id/cards$path", $body);
    $post('ann', ['card' => $of('bob', 'double')])->assertStatus(409)->assertJson(['error' => 'not_in_hand']);
    $post('ann', ['card' => 999999])->assertStatus(409);
    $post('eve', ['card' => $of('ann', 'frame'), 'target' => 'bob'])->assertStatus(409)->assertJson(['error' => 'no_cards']);
    $post('ann', ['card' => $of('ann', 'frame'), 'target' => 'ann'])->assertStatus(409);
    $post('ann', ['card' => $of('ann', 'frame'), 'target' => 'eve'])->assertStatus(409);
    $post('ann', ['card' => $of('ann', 'frame')])->assertStatus(409);
    $post('bob', ['card' => $of('bob', 'double'), 'target' => 'ann'])->assertStatus(409);
    expect(CardPlay::count())->toBe(0);
    // 4 of 5 spent: Swap (3) is too much, whatever the page says.
    $post('ann', ['card' => $of('ann', 'frame'), 'target' => 'bob', 'cost' => 0])->assertOk()->assertJsonPath('cards.energy.left', 1);
    write_as($this, $id, ['cat']);
    $post('ann', ['card' => $of('ann', 'swap'), 'target' => 'cat', 'look' => true])->assertStatus(409)->assertJson(['error' => 'not_enough_energy']);
    // Somebody else's play is not mine to take back.
    $double = $post('bob', ['card' => $of('bob', 'double')])->json('cards.played.0.id');
    $post('ann', ['play' => $double], '/back')->assertStatus(409);
    $this->flushHeaders()->postJson("/rounds/$id/cards", ['card' => 1])->assertUnauthorized();
    $this->withHeaders(['X-Guest-ID' => 'bob', 'X-Guest-Sig' => 'forged'])->postJson("/rounds/$id/cards", ['card' => $of('bob', 'gag'), 'target' => 'cat'])->assertUnauthorized();
});

test('nobody reads a foreign hand, play or energy while the round is open', function () {
    card_game($this);
    $id = card_round($this, ['ann' => ['frame', 'peek'], 'bob' => ['disguise']]);
    play_card($this, $id, 'ann', 'frame', 'bob')->assertOk();
    foreach (['cat', 'dan', 'eve'] as $other) {
        foreach (["/rounds/$id", '/rooms/KX7Q/round'] as $url) {
            $text = call_as($this, $other, 'GET', $url)->assertOk()->getContent();
            expect($text)->not->toContain('"frame"')->not->toContain('"peek"')->not->toContain('"disguise"');
        }
    }
    expect(cards_of($this, $id, 'cat')['counts'])->toBe(['ann' => 1])->and(cards_of($this, $id, 'eve'))->toBeNull();
});
