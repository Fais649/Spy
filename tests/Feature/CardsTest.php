<?php

use App\Events\GuessMade;
use App\Events\RoundClosed;
use App\Models\CardPlay;
use App\Models\HandCard;
use App\Models\Room;
use App\Models\Round;
use Illuminate\Support\Facades\Event;

// Cards on the server: hands, energy, plays, effects and points, and that nobody sees what is not theirs.
// as_player() and slots_by_author() are in RoundTest.php.

beforeEach(function () {
    Event::fake([GuessMade::class, RoundClosed::class]);
    Room::create(['name' => 'KX7Q', 'slug' => 'kx7q', 'code' => 'KX7Q']);
});

const FOUR = ['ann', 'bob', 'cat', 'dan'];

function call_as(mixed $test, string $player, string $method, string $url, array $data = [])
{
    return $test->withHeaders(as_player($player))->json($method, $url, $data);
}

function card_game(mixed $test, bool $cards = true): void
{
    call_as($test, 'ann', 'POST', '/rooms/KX7Q/games', ['target' => 10, 'cards' => $cards])->assertCreated();
}

/** Opens a round and gives everybody exactly the hands named here (the draw is random). Returns the round id. */
function card_round(mixed $test, array $hands = [], array $players = FOUR, string $ruleset = 'auto', ?int $gameRound = 5): int
{
    $id = call_as($test, $players[0], 'POST', '/rooms/KX7Q/rounds', ['question' => 'why', 'ruleset' => $ruleset, 'players' => $players])->assertCreated()->json('round_id');
    $round = Round::find($id);
    HandCard::where('room_id', $round->room_id)->whereIn('state', ['hand', 'offered'])->update(['state' => 'gone']);
    foreach ($hands as $player => $cards) {
        foreach ($cards as $card) {
            HandCard::create(['room_id' => $round->room_id, 'game' => $round->game, 'player_id' => $player, 'card' => $card, 'state' => 'hand']);
        }
    }
    if ($gameRound !== null) {
        $round->update(['game_round' => $gameRound]);
    }

    return $id;
}

function cards_of(mixed $test, int $id, string $player): ?array
{
    return call_as($test, $player, 'GET', "/rounds/$id")->assertOk()->json('cards');
}

function play_card(mixed $test, int $id, string $player, string $card, ?string $target = null, bool $look = false)
{
    $row = HandCard::where(['player_id' => $player, 'card' => $card])->whereIn('state', ['hand'])->first();

    return call_as($test, $player, 'POST', "/rounds/$id/cards", ['card' => $row?->id ?? 0, 'target' => $target, 'look' => $look]);
}

function write_as(mixed $test, int $id, array $players): void
{
    foreach ($players as $p) {
        call_as($test, $p, 'POST', "/rounds/$id/answers", $p === 'AI' ? [] : ['text' => "words of $p"])->assertCreated();
    }
}

function write_ai(mixed $test, int $id, string $by = 'ann'): void
{
    ai_ready($by);
    call_as($test, $by, 'POST', "/rounds/$id/answers", ['text' => 'the AI wrote this', 'ai' => true])->assertCreated();
}

/** Everybody votes: voter => author they pick. Returns the result. */
function vote_all(mixed $test, int $id, array $votes): array
{
    call_as($test, 'ann', 'POST', "/rounds/$id/voting")->assertOk();
    $slots = slots_by_author($id);
    foreach ($votes as $voter => $author) {
        call_as($test, $voter, 'POST', "/rounds/$id/guesses", ['slot' => $slots[$author]])->assertOk();
    }
    $last = call_as($test, 'ann', 'GET', "/rounds/$id")->assertOk();

    return $last->json('result') ?? $last->json();
}

const VOTES = ['ann' => 'AI', 'bob' => 'cat', 'cat' => 'bob', 'dan' => 'AI'];

test('with cards off nothing of them exists', function () {
    card_game($this, false);
    $id = call_as($this, 'ann', 'POST', '/rooms/KX7Q/rounds', ['ruleset' => 'auto', 'players' => FOUR])->json('round_id');
    expect(HandCard::count())->toBe(0)->and(cards_of($this, $id, 'ann'))->toBeNull();
    write_as($this, $id, FOUR);
    write_ai($this, $id);
    $res = vote_all($this, $id, VOTES);
    expect($res['points'])->toBe(['ann' => 1, 'cat' => 1, 'bob' => 1, 'dan' => 1])->and($res['cards'])->toBeNull();
});

test('One guesses and rounds too small have no cards', function () {
    card_game($this);
    foreach ([['one', FOUR], ['all', ['ann', 'bob']], ['auto', ['ann', 'bob']]] as [$ruleset, $players]) {
        $id = call_as($this, 'ann', 'POST', '/rooms/KX7Q/rounds', ['question' => 'why', 'ruleset' => $ruleset, 'players' => $players])->json('round_id');
        expect(Round::find($id)->cards)->toBeFalse();
    }
    expect(HandCard::count())->toBe(0);
});

test('the first round deals the start hand and one card, energy starts at the set number', function () {
    card_game($this);
    $id = call_as($this, 'ann', 'POST', '/rooms/KX7Q/rounds', ['ruleset' => 'auto', 'players' => FOUR])->json('round_id');
    foreach (FOUR as $p) {
        $c = cards_of($this, $id, $p);
        expect($c['hand'])->toHaveCount(config('cards.start_hand') + 1)->and($c['energy'])->toBe(['left' => 2, 'total' => 2, 'max' => 5, 'next' => 3])->and($c['draw']['choose'])->toBeNull();
    }
    expect(cards_of($this, $id, 'eve'))->toBeNull();
});

test('Double or nothing: right 2, wrong costs 1, never below 0', function () {
    card_game($this);
    $id = card_round($this, ['ann' => ['double'], 'bob' => ['double']]);
    play_card($this, $id, 'ann', 'double')->assertOk();
    play_card($this, $id, 'bob', 'double')->assertOk();
    write_as($this, $id, FOUR);
    write_ai($this, $id);
    $res = vote_all($this, $id, ['ann' => 'AI', 'bob' => 'cat', 'cat' => 'dan', 'dan' => 'AI']);
    expect($res['points'])->toEqual(['ann' => 2, 'bob' => -1, 'cat' => 1, 'dan' => 2]);
    expect($res['totals'])->toEqual(['ann' => 2, 'bob' => 0, 'cat' => 1, 'dan' => 2]);
});

test('Swap shows the answer first, then the names change', function () {
    card_game($this);
    $id = card_round($this, ['ann' => ['swap']]);
    play_card($this, $id, 'ann', 'swap', 'bob', true)->assertStatus(409);   // nothing written yet
    write_as($this, $id, ['bob', 'cat']);
    play_card($this, $id, 'ann', 'swap', 'bob')->assertStatus(409)->assertJson(['error' => 'look_first']);
    play_card($this, $id, 'ann', 'swap', 'bob', true)->assertOk()->assertJsonPath('cards.hand.0.look.text', 'words of bob');
    play_card($this, $id, 'ann', 'swap', 'cat', true)->assertStatus(409)->assertJson(['error' => 'looked_already']);
    play_card($this, $id, 'ann', 'swap', 'bob')->assertOk()->assertJsonPath('cards.energy.left', 2);
    write_as($this, $id, ['ann', 'dan']);
    write_ai($this, $id);
    $res = vote_all($this, $id, ['ann' => 'bob', 'bob' => 'AI', 'cat' => 'bob', 'dan' => 'ann']);
    // cat took bob's words: ann scores. dan took ann's words: bob scores. ann's own vote for bob's words: nothing.
    expect($res['points'])->toEqual(['ann' => 1, 'bob' => 2])->and($res['cards']['names'])->toEqual(['ann' => 'bob', 'bob' => 'ann']);
});

test('Frame: votes on that answer score for the framer, not for a vote of their own', function () {
    card_game($this);
    $id = card_round($this, ['ann' => ['frame']]);
    play_card($this, $id, 'ann', 'frame', 'bob')->assertOk();
    write_as($this, $id, FOUR);
    write_ai($this, $id);
    $res = vote_all($this, $id, ['ann' => 'bob', 'bob' => 'AI', 'cat' => 'bob', 'dan' => 'bob']);
    expect($res['points'])->toEqual(['ann' => 2, 'bob' => 1]);
});

test('Disguise: the answer becomes the text of the AI when the answers close', function () {
    card_game($this);
    $id = card_round($this, ['ann' => ['disguise'], 'bob' => ['disguise']]);
    play_card($this, $id, 'ann', 'disguise')->assertOk()->assertJsonPath('cards.disguised', true);
    $second = play_card($this, $id, 'bob', 'disguise')->assertStatus(409)->assertJson(['error' => 'disguise_taken']);
    expect($second->json('message'))->not->toContain('ann')->and(cards_of($this, $id, 'bob')['energy']['left'])->toBe(5);
    call_as($this, 'ann', 'POST', "/rounds/$id/answers", ['text' => ''])->assertCreated();
    write_as($this, $id, ['bob', 'cat', 'dan']);
    write_ai($this, $id, 'bob');
    expect(call_as($this, 'ann', 'GET', "/rounds/$id")->getContent())->not->toContain('the AI wrote this');
    $res = vote_all($this, $id, ['ann' => 'AI', 'bob' => 'ann', 'cat' => 'ann', 'dan' => 'AI']);
    $texts = array_column($res['answers'], 'text', 'author_id');
    expect($texts['ann'])->toBe('the AI wrote this')->and($res['points'])->toEqual(['ann' => 2, 'dan' => 1]);
});

test('a reply that began before the answers closed never carries the text of the AI to the disguised player', function () {
    card_game($this);
    $id = card_round($this, ['ann' => ['disguise']]);
    play_card($this, $id, 'ann', 'disguise')->assertOk();
    write_as($this, $id, FOUR);
    write_ai($this, $id, 'bob');
    $before = Round::find($id);
    Round::find($id)->lockAnswers();
    expect($before->isLocked())->toBeFalse()->and(json_encode($before->overview('ann')))->not->toContain('the AI wrote this');
});

test('Disguise without an answer of the AI: the card comes back and the typed words count', function () {
    card_game($this);
    $id = card_round($this, ['ann' => ['disguise']]);
    play_card($this, $id, 'ann', 'disguise')->assertOk();
    call_as($this, 'ann', 'POST', "/rounds/$id/answers", ['text' => 'my draft'])->assertCreated();
    write_as($this, $id, ['bob', 'cat', 'dan']);
    call_as($this, 'ann', 'POST', "/rounds/$id/reveal")->assertOk()->assertJsonPath('mine_text', 'my draft')->assertJsonPath('cards.hand.0.card', 'disguise')->assertJsonPath('cards.energy.left', 5);
});

test('Gag: at most 3 words without the word limit, exactly 5 with it', function (bool $limit, string $bad, string $good) {
    config(['spy.word_limit' => $limit]);
    card_game($this);
    $id = card_round($this, ['ann' => ['gag']]);
    play_card($this, $id, 'ann', 'gag', 'bob')->assertOk();
    expect(cards_of($this, $id, 'bob')['gag'])->toBe($limit ? ['words' => 5, 'exact' => true, 'text' => 'exactly 5 words'] : ['words' => 3, 'exact' => false, 'text' => 'at most 3 words']);
    call_as($this, 'bob', 'POST', "/rounds/$id/answers", ['text' => $bad])->assertStatus(422)->assertJson(['error' => 'gag']);
    call_as($this, 'bob', 'POST', "/rounds/$id/answers", ['text' => $good])->assertCreated();
})->with([[false, 'one two three four', 'one two'], [true, 'one two three four', 'one two three four five']]);

test('Peek shows one written answer, of a person only', function () {
    card_game($this);
    $id = card_round($this, ['ann' => ['peek'], 'bob' => ['disguise'], 'cat' => ['peek']]);
    play_card($this, $id, 'ann', 'peek', 'cat')->assertStatus(409)->assertJson(['error' => 'target_not_answered']);
    play_card($this, $id, 'bob', 'disguise')->assertOk();
    call_as($this, 'bob', 'POST', "/rounds/$id/answers", ['text' => 'a hidden draft'])->assertCreated();
    write_as($this, $id, ['dan']);
    play_card($this, $id, 'ann', 'peek', 'dan')->assertOk()->assertJsonPath('cards.played.0.peek.text', 'words of dan');
    // Somebody in Disguise looks like somebody who is still writing.
    play_card($this, $id, 'cat', 'peek', 'bob')->assertStatus(409)->assertJson(['error' => 'target_not_answered'])->assertDontSee('a hidden draft');
});

test('Pickpocket takes a card after the round; only the two of them learn which', function () {
    card_game($this);
    $id = card_round($this, ['ann' => ['pickpocket'], 'bob' => ['frame']]);
    play_card($this, $id, 'ann', 'pickpocket', 'bob')->assertOk();
    write_as($this, $id, FOUR);
    write_ai($this, $id);
    $res = vote_all($this, $id, VOTES);
    expect(json_encode($res))->not->toContain('frame"')->and(HandCard::where('card', 'frame')->latest('id')->first()->player_id)->toBe('ann');
    $next = call_as($this, 'ann', 'POST', '/rooms/KX7Q/rounds', ['ruleset' => 'auto', 'players' => FOUR])->json('round_id');
    expect(cards_of($this, $next, 'ann')['news'])->toBe([['kind' => 'took', 'player' => 'bob', 'card' => 'frame']]);
    expect(cards_of($this, $next, 'bob')['news'])->toBe([['kind' => 'lost', 'player' => 'ann', 'card' => 'frame']]);
    expect(cards_of($this, $next, 'cat')['news'])->toBe([]);
});

test('Shield works by itself, costs its energy then, and is used up', function () {
    card_game($this);
    $id = card_round($this, ['ann' => ['frame'], 'bob' => ['shield']]);
    $mine = play_card($this, $id, 'ann', 'frame', 'bob')->assertOk();
    expect(json_encode($mine->json()))->not->toContain('shield');   // the attacker learns nothing yet
    $bob = cards_of($this, $id, 'bob');
    expect($bob['energy']['left'])->toBe(4)->and($bob['hand'])->toBe([])->and($bob['played'][0]['automatic'])->toBeTrue()->and($bob['counts'])->toBe([])
        ->and(cards_of($this, $id, 'cat')['counts'])->toBe(['ann' => 1]);   // bob is not told whose card it was
    write_as($this, $id, FOUR);
    write_ai($this, $id);
    $res = vote_all($this, $id, ['ann' => 'AI', 'bob' => 'AI', 'cat' => 'bob', 'dan' => 'bob']);
    expect($res['points'])->toEqual(['ann' => 1, 'bob' => 3]);
});

test('Shield without the energy does not work', function () {
    config(['cards.cards.peek.cost' => 1]);
    card_game($this);
    $id = card_round($this, ['ann' => ['frame'], 'bob' => ['shield', 'frame', 'peek']], gameRound: 4);
    write_as($this, $id, ['dan']);
    play_card($this, $id, 'bob', 'frame', 'cat')->assertOk();
    play_card($this, $id, 'bob', 'peek', 'dan')->assertOk()->assertJsonPath('cards.energy.left', 0);
    play_card($this, $id, 'ann', 'frame', 'bob')->assertOk();
    expect(HandCard::where(['card' => 'shield', 'player_id' => 'bob'])->latest('id')->first()->state)->toBe('hand')->and(CardPlay::where('card', 'shield')->exists())->toBeFalse();
});

test('Mirror comes before Shield, and the attacker\'s Shield can stop what comes back', function () {
    card_game($this);
    $id = card_round($this, ['ann' => ['gag', 'shield'], 'bob' => ['mirror', 'shield'], 'cat' => ['gag'], 'dan' => ['mirror']]);
    play_card($this, $id, 'ann', 'gag', 'bob')->assertOk();
    play_card($this, $id, 'cat', 'gag', 'dan')->assertOk()->assertJsonPath('cards.gag.words', 3);
    expect(cards_of($this, $id, 'ann')['gag'])->toBeNull()->and(cards_of($this, $id, 'bob')['gag'])->toBeNull()->and(cards_of($this, $id, 'dan')['gag'])->toBeNull();
    expect(HandCard::where(['player_id' => 'bob', 'state' => 'hand'])->pluck('card')->all())->toBe(['shield']);
});

test('a Mirror answers the card that was played first, not the first in the order of effects', function () {
    card_game($this);
    $id = card_round($this, ['ann' => ['frame'], 'cat' => ['gag'], 'bob' => ['mirror']]);
    play_card($this, $id, 'ann', 'frame', 'bob')->assertOk();
    play_card($this, $id, 'cat', 'gag', 'bob')->assertOk();
    expect(cards_of($this, $id, 'bob')['gag'])->not->toBeNull();
    call_as($this, 'bob', 'POST', "/rounds/$id/answers", ['text' => 'short one'])->assertCreated();
    write_as($this, $id, ['ann', 'cat', 'dan']);
    write_ai($this, $id);
    $res = vote_all($this, $id, ['ann' => 'AI', 'bob' => 'AI', 'cat' => 'ann', 'dan' => 'ann']);
    expect($res['points'])->toEqual(['ann' => 1, 'bob' => 3])->and($res['cards']['framed'])->toBe(['ann' => 'bob'])->and($res['cards']['gagged'])->toBe(['bob']);
});

test('Second guess: the round waits, only the holder sees the votes, and may change once', function () {
    card_game($this);
    $id = card_round($this, ['ann' => ['second']]);
    play_card($this, $id, 'ann', 'second')->assertOk();
    write_as($this, $id, FOUR);
    write_ai($this, $id);
    $open = vote_all($this, $id, ['ann' => 'bob', 'bob' => 'AI', 'cat' => 'AI', 'dan' => 'cat']);
    $slots = slots_by_author($id);
    expect($open['closed'])->toBeFalse()->and($open['cards']['second']['yours'])->toBeTrue()->and($open['cards']['second']['counts'][$slots['AI']])->toBe(2)->and($open['cards']['second']['counts'][$slots['bob']])->toBe(0);
    $bob = cards_of($this, $id, 'bob')['second'];
    expect($bob['yours'])->toBeFalse()->and($bob['counts'])->toBeNull();
    call_as($this, 'bob', 'POST', "/rounds/$id/second", ['slot' => $slots['cat']])->assertStatus(409);
    call_as($this, 'ann', 'POST', "/rounds/$id/second", ['slot' => $slots['ann']])->assertStatus(409)->assertJson(['error' => 'own_answer']);
    $res = call_as($this, 'ann', 'POST', "/rounds/$id/second", ['slot' => $slots['AI']])->assertOk()->assertJsonPath('closed', true);
    expect($res->json('result.points'))->toEqual(['ann' => 1, 'bob' => 1, 'cat' => 2]);
    expect($res->json('result.cards.plays.0'))->toMatchArray(['card' => 'second', 'changed' => true, 'from' => $slots['bob']]);
});

test('Second guess not used in time: the vote stays and the round closes', function () {
    card_game($this);
    $id = card_round($this, ['ann' => ['second']]);
    play_card($this, $id, 'ann', 'second')->assertOk();
    write_as($this, $id, FOUR);
    write_ai($this, $id);
    expect(vote_all($this, $id, VOTES)['closed'])->toBeFalse();
    $this->travel(11)->seconds();
    call_as($this, 'bob', 'GET', "/rounds/$id")->assertJsonPath('closed', true)->assertJsonPath('result.points.ann', 1)
        ->assertJsonPath('result.cards.plays.0.changed', false)->assertJsonPath('result.cards.plays.0.from', slots_by_author($id)['AI']);
});

test('everyone guesses: the asker plays cards on answers, but none that need an own one', function () {
    card_game($this);
    $id = card_round($this, ['ann' => ['frame', 'disguise', 'peek'], 'bob' => ['frame', 'pickpocket']], ruleset: 'all');
    play_card($this, $id, 'ann', 'disguise')->assertStatus(409)->assertJson(['error' => 'no_answer_of_own']);
    play_card($this, $id, 'bob', 'frame', 'ann')->assertStatus(409)->assertJson(['error' => 'no_answer_target']);
    play_card($this, $id, 'ann', 'frame', 'bob')->assertOk();
    play_card($this, $id, 'bob', 'pickpocket', 'ann')->assertOk();
});

test('Double and Second guess can be played until the own vote, the other cards only until the answers close', function () {
    card_game($this);
    $id = card_round($this, ['ann' => ['double', 'second', 'frame', 'double']]);
    write_as($this, $id, FOUR);
    write_ai($this, $id);
    call_as($this, 'ann', 'POST', "/rounds/$id/voting")->assertOk();
    play_card($this, $id, 'ann', 'frame', 'bob')->assertStatus(409)->assertJson(['error' => 'wrong_stage']);
    play_card($this, $id, 'ann', 'double')->assertOk();
    play_card($this, $id, 'ann', 'double')->assertStatus(409)->assertJson(['error' => 'already_played']);
    call_as($this, 'ann', 'POST', "/rounds/$id/guesses", ['slot' => slots_by_author($id)['AI']])->assertOk();
    play_card($this, $id, 'ann', 'second')->assertStatus(409)->assertJson(['error' => 'wrong_stage']);
    $play = CardPlay::where('card', 'double')->first()->id;
    call_as($this, 'ann', 'POST', "/rounds/$id/cards/back", ['play' => $play])->assertStatus(409);
});
