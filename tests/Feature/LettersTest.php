<?php

use App\Game\Guest;
use App\Game\Seats;
use App\Models\Room;
use Illuminate\Support\Facades\DB;

beforeEach(function () {
    config(['broadcasting.default' => 'reverb', 'broadcasting.connections.reverb.key' => 'k', 'broadcasting.connections.reverb.secret' => 's', 'broadcasting.connections.reverb.app_id' => 'a']);
    require base_path('routes/channels.php');
    $this->room = Room::create(['name' => 'KX7Q', 'slug' => 'kx7q', 'code' => 'KX7Q']);
    connected([]);
});

/** Asks for a seat with these letters. */
function sit($test, string $player, mixed $letters, bool $typed = false)
{
    return $test->withHeaders(letter_headers($player))->postJson('/rooms/KX7Q/seat', ['letters' => $letters, 'typed' => $typed]);
}

function letter_headers(string $id): array
{
    return ['X-Guest-ID' => $id, 'X-Guest-Sig' => Guest::sign($id), 'Accept' => 'application/json'];
}

/** The name under which the websocket channel shows a player to the others. */
function shown_as($test, string $player, string $name): ?string
{
    app('auth')->forgetGuards();                                   // the next request is another person
    $data = $test->withHeaders(letter_headers($player) + ['X-Display-Name' => rawurlencode($name)])
        ->postJson('/broadcasting/auth', ['channel_name' => 'presence-room.'.$test->room->id, 'socket_id' => '1.1'])->assertOk()->json('channel_data');

    return json_decode($data, true)['user_info']['name'];
}

/** The letters in the room, by player. */
function letters_of(Room $room): array
{
    return DB::table('room_seats')->where('room_id', $room->id)->orderBy('player_id')->pluck('letters', 'player_id')->all();
}

test('a name is exactly three letters, shown as capitals', function () {
    sit($this, 'ann', 'fai')->assertOk()->assertJson(['letters' => 'FAI']);
    expect(shown_as($this, 'ann', 'fai'))->toBe('FAI')->and(letters_of($this->room))->toBe(['ann' => 'FAI']);
});

test('anything else is refused and takes no seat', function (mixed $sent) {
    sit($this, 'ann', $sent)->assertStatus(422)->assertJson(['message' => 'letters_form']);
    expect(letters_of($this->room))->toBe([]);
})->with(['', 'AB', 'ABCD', 'A1C', 'ÄBC', 'A C', "A\nC", 'فيص', [['A', 'B', 'C']], 123, null]);

test('letters that somebody in the room has are refused, whoever writes them small', function () {
    sit($this, 'ann', 'MAX')->assertOk();
    sit($this, 'bob', 'max')->assertStatus(409)->assertJson(['message' => Seats::TAKEN]);
    expect(letters_of($this->room))->toBe(['ann' => 'MAX']);
    sit($this, 'bob', 'MIA', true)->assertOk()->assertJson(['letters' => 'MIA']);
});

test('the same letters are free in another room', function () {
    sit($this, 'ann', 'MAX')->assertOk();
    Room::create(['name' => 'ND3N', 'slug' => 'nd3n', 'code' => 'ND3N']);
    $this->withHeaders(letter_headers('bob'))->postJson('/rooms/ND3N/seat', ['letters' => 'MAX'])->assertOk();
});

test('two people with the same letters at the same moment: one gets them, the other is asked', function () {
    // The other one sits down between this one's look at the seats and their insert.
    $raced = false;
    DB::listen(function ($query) use (&$raced) {
        if (! $raced && str_starts_with($query->sql, 'select "seat"')) {
            $raced = true;
            DB::table('room_seats')->insert(['room_id' => $this->room->id, 'player_id' => 'fast', 'seat' => 2, 'letters' => 'MAX', 'seen_at' => now()]);
        }
    });
    sit($this, 'slow', 'MAX')->assertStatus(409)->assertJson(['message' => Seats::TAKEN]);
    expect($raced)->toBeTrue()->and(letters_of($this->room))->toBe(['fast' => 'MAX']);
});

test('two people who already sit and want the same letters at the same moment: one gets them', function () {
    app(Seats::class)->claim($this->room->id, 'fast');
    app(Seats::class)->claim($this->room->id, 'slow');
    $raced = false;
    DB::listen(function ($query) use (&$raced) {
        if (! $raced && str_starts_with($query->sql, 'select "letters", "player_id"')) {
            $raced = true;
            DB::table('room_seats')->where('player_id', 'fast')->update(['letters' => 'MAX']);
        }
    });
    sit($this, 'slow', 'MAX')->assertStatus(409);
    expect($raced)->toBeTrue()->and(letters_of($this->room))->toBe(['fast' => 'MAX', 'slow' => null]);
});

test('coming back keeps the letters, whatever the browser has saved by then', function () {
    sit($this, 'ann', 'FAI')->assertOk();
    sit($this, 'bob', 'MAX')->assertOk();
    $this->travel(5)->minutes();
    sit($this, 'ann', 'FAI')->assertOk()->assertJson(['letters' => 'FAI']);
    sit($this, 'ann', 'MAX')->assertOk()->assertJson(['letters' => 'FAI']);
    sit($this, 'ann', 'TOM')->assertOk()->assertJson(['letters' => 'FAI']);
    expect(shown_as($this, 'ann', 'TOM'))->toBe('FAI');
});

test('typing other letters changes them, if they are free', function () {
    sit($this, 'ann', 'FAI')->assertOk();
    sit($this, 'bob', 'MAX')->assertOk();
    sit($this, 'ann', 'TOM', true)->assertOk()->assertJson(['letters' => 'TOM']);
    sit($this, 'ann', 'MAX', true)->assertStatus(409);
    expect(letters_of($this->room))->toBe(['ann' => 'TOM', 'bob' => 'MAX']);
});

test('letters are free at once when their player leaves the room', function () {
    sit($this, 'ann', 'FAI')->assertOk();
    $this->withHeaders(letter_headers('ann'))->deleteJson('/rooms/KX7Q/seat')->assertOk();
    sit($this, 'new', 'FAI')->assertOk()->assertJson(['letters' => 'FAI']);
});

test('letters of somebody who is only disconnected stay theirs, until they have been gone for long', function () {
    sit($this, 'ann', 'FAI')->assertOk();
    $this->travel(Seats::LETTERS_GRACE_SECONDS - 5)->seconds();
    sit($this, 'new', 'FAI')->assertStatus(409);
    $this->travel(10)->seconds();
    sit($this, 'new', 'FAI')->assertOk();
    expect(letters_of($this->room))->toBe(['new' => 'FAI']);
});

test('letters of somebody who is connected stay taken, however quiet the page is', function () {
    connected(['ann']);
    sit($this, 'ann', 'FAI')->assertOk();
    $this->travel(1)->hours();
    sit($this, 'new', 'FAI')->assertStatus(409);
});

test('a player of the running round keeps the letters while away', function () {
    sit($this, 'ann', 'FAI')->assertOk();
    sit($this, 'bob', 'MAX')->assertOk();
    $this->withHeaders(letter_headers('bob'))->postJson('/rooms/KX7Q/rounds', ['ruleset' => 'auto', 'players' => ['ann', 'bob']])->assertCreated();
    $this->travel(Seats::LETTERS_KEPT_MINUTES - 1)->minutes();
    sit($this, 'new', 'FAI')->assertStatus(409);
    sit($this, 'ann', 'FAI')->assertOk()->assertJson(['letters' => 'FAI']);
    $this->travel(3)->minutes();
    sit($this, 'new', 'FAI')->assertOk();
});

test('a full room says that it is full, also to somebody whose letters are taken', function () {
    config(['spy.max_players' => 2]);
    connected(['ann', 'bob']);
    sit($this, 'ann', 'FAI')->assertOk();
    sit($this, 'bob', 'MAX')->assertOk();
    sit($this, 'cat', 'MAX')->assertStatus(409)->assertJson(['message' => Seats::FULL]);
});

test('the channel refuses nobody because of a name: a page from before the letters gets free ones', function () {
    sit($this, 'ann', 'CHR')->assertOk();
    // Seats from before the update have no letters. Their pages connect again after it.
    app(Seats::class)->claim($this->room->id, 'bob');
    app(Seats::class)->claim($this->room->id, 'cat');
    expect(shown_as($this, 'bob', 'Christina'))->toBe('CHA')
        ->and(shown_as($this, 'cat', 'Christian'))->toBe('CHB')
        ->and(shown_as($this, 'cat', 'Christian'))->toBe('CHB');
    // Its player loads the page again: the saved name gives CHR, the seat has CHB.
    sit($this, 'cat', 'CHR')->assertOk()->assertJson(['letters' => 'CHB']);
});

test('eight pages from before the letters with the same name all get different ones', function () {
    $all = array_map(fn ($i) => shown_as($this, "p$i", 'علي'), range(1, 8));
    expect(array_unique($all))->toHaveCount(8)->each->toMatch('/^[A-Z]{3}$/');
});

test('the code from before the letters works with the new column', function () {
    // What the version before this one does on a database that is already migrated.
    DB::table('room_seats')->insertOrIgnore(['room_id' => $this->room->id, 'player_id' => 'ann', 'seat' => 1, 'seen_at' => now()]);
    DB::table('room_seats')->insertOrIgnore(['room_id' => $this->room->id, 'player_id' => 'bob', 'seat' => 2, 'seen_at' => now()]);
    expect(letters_of($this->room))->toBe(['ann' => null, 'bob' => null]);
});

test('the seat call of a page from before the letters works as it did', function () {
    $this->withHeaders(letter_headers('ann'))->postJson('/rooms/KX7Q/seat')->assertOk()->assertJson(['ok' => true, 'letters' => null]);
    expect(letters_of($this->room))->toBe(['ann' => null]);
});
