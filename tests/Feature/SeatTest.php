<?php

use App\Game\Guest;
use App\Game\Presence;
use App\Game\Seats;
use App\Models\Room;
use Illuminate\Support\Facades\DB;

function seat_headers(string $id): array
{
    return ['X-Guest-ID' => $id, 'X-Guest-Sig' => Guest::sign($id), 'Accept' => 'application/json'];
}

/** Says who is connected, as Reverb would; null: Reverb does not answer. */
function connected(?array $ids): void
{
    app()->instance(Presence::class, new class($ids) extends Presence
    {
        public function __construct(private ?array $ids) {}

        public function ids(int $roomId): ?array
        {
            return $this->ids;
        }
    });
}

function full_room(int $players = 8): Room
{
    $room = Room::create(['name' => 'KX7Q', 'slug' => 'kx7q', 'code' => 'KX7Q']);
    $ids = array_map(fn ($i) => "p$i", range(1, $players));
    connected($ids);
    foreach ($ids as $id) {
        expect(app(Seats::class)->claim($room->id, $id))->toBeTrue();
    }

    return $room;
}

function seat_count(Room $room): int
{
    return DB::table('room_seats')->where('room_id', $room->id)->count();
}

test('eight players get a seat each and the ninth is refused', function () {
    $room = full_room();
    expect(DB::table('room_seats')->pluck('seat')->sort()->values()->all())->toBe(range(1, 8));
    $this->withHeaders(seat_headers('p9'))->postJson('/rooms/KX7Q/seat')->assertStatus(409)->assertJson(['message' => 'room_full']);
    expect(seat_count($room))->toBe(8);
});

test('the websocket channel refuses the ninth player and lets the eighth back in', function () {
    config(['broadcasting.default' => 'reverb', 'broadcasting.connections.reverb.key' => 'k', 'broadcasting.connections.reverb.secret' => 's', 'broadcasting.connections.reverb.app_id' => 'a']);
    require base_path('routes/channels.php');
    $room = full_room();
    $body = ['channel_name' => 'presence-room.'.$room->id, 'socket_id' => '1.1'];
    $this->withHeaders(seat_headers('p9'))->postJson('/broadcasting/auth', $body)->assertForbidden();
    app('auth')->forgetGuards();                                   // the next request is another person
    $this->withHeaders(seat_headers('p8'))->postJson('/broadcasting/auth', $body)->assertOk();
    app('auth')->forgetGuards();
    $this->withHeaders(seat_headers('p8'))->postJson('/broadcasting/auth', ['channel_name' => 'presence-room.999'] + $body)->assertForbidden();
});

test('names in any script join: the header is percent-encoded', function (string $sent, string $name) {
    config(['broadcasting.default' => 'reverb', 'broadcasting.connections.reverb.key' => 'k', 'broadcasting.connections.reverb.secret' => 's', 'broadcasting.connections.reverb.app_id' => 'a']);
    require base_path('routes/channels.php');
    $room = full_room();
    $data = $this->withHeaders(seat_headers('p1') + ['X-Display-Name' => $sent])
        ->postJson('/broadcasting/auth', ['channel_name' => 'presence-room.'.$room->id, 'socket_id' => '1.1'])->assertOk()->json('channel_data');
    expect(json_decode($data, true)['user_info']['name'])->toBe($name);
})->with([[rawurlencode('Christina Müller'), 'Christina Müller'], [rawurlencode('عبد الرحمن'), 'عبد الرحمن'], ['Bob', 'Bob'], ["M\xFCller", 'M?ller']]);

test('the limit is one value in the config, and the page gets it', function () {
    config(['spy.max_players' => 3]);
    full_room(3);
    $this->withHeaders(seat_headers('p4'))->postJson('/rooms/KX7Q/seat')->assertStatus(409);
    $this->get('/rooms/KX7Q')->assertInertia(fn ($page) => $page->where('maxPlayers', 3));
    $round = ['question' => 'q', 'ruleset' => 'all', 'players' => ['p1', 'p2', 'p3', 'p4']];
    $this->withHeaders(seat_headers('p1'))->postJson('/rooms/KX7Q/rounds', $round)->assertStatus(422);
});

test('two people after the last seat: one gets it', function () {
    $room = full_room(7);
    // The second one takes the seat between the first one's look at the free seats and their insert.
    $raced = false;
    DB::listen(function ($query) use (&$raced, $room) {
        if (! $raced && str_starts_with($query->sql, 'select "seat"')) {
            $raced = true;
            DB::table('room_seats')->insert(['room_id' => $room->id, 'player_id' => 'fast', 'seat' => 8, 'seen_at' => now()]);
        }
    });
    expect(app(Seats::class)->claim($room->id, 'slow'))->toBeFalse()->and($raced)->toBeTrue();
    expect(seat_count($room))->toBe(8);
    expect(DB::table('room_seats')->where('seat', 8)->value('player_id'))->toBe('fast');
});

test('a player who reloads keeps the seat, also while somebody waits outside', function () {
    $room = full_room();
    connected(['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7']);          // p8 is between two pages
    $this->travel(Seats::GRACE_SECONDS - 5)->seconds();
    $this->withHeaders(seat_headers('p9'))->postJson('/rooms/KX7Q/seat')->assertStatus(409);
    $this->withHeaders(seat_headers('p8'))->postJson('/rooms/KX7Q/seat')->assertOk();
    expect(seat_count($room))->toBe(8);
});

test('the seat of somebody whose connection is gone is free after the grace', function () {
    $room = full_room();
    connected(['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7']);
    $this->travel(Seats::GRACE_SECONDS + 1)->seconds();
    $this->withHeaders(seat_headers('p9'))->postJson('/rooms/KX7Q/seat')->assertOk();
    $this->withHeaders(seat_headers('p8'))->postJson('/rooms/KX7Q/seat')->assertStatus(409);
    expect(seat_count($room))->toBe(8);
});

test('somebody who was away long still comes back when nobody took the seat', function () {
    full_room();
    connected([]);
    $this->travel(1)->hours();
    $this->withHeaders(seat_headers('p8'))->postJson('/rooms/KX7Q/seat')->assertOk();
});

test('a connected player keeps the seat however quiet the page is', function () {
    full_room();
    $this->travel(1)->hours();
    $this->withHeaders(seat_headers('p9'))->postJson('/rooms/KX7Q/seat')->assertStatus(409);
});

test('when the websocket server does not answer, only long quiet seats are given on', function () {
    full_room();
    connected(null);
    $this->travel(Seats::BLIND_GRACE_SECONDS - 10)->seconds();
    $this->withHeaders(seat_headers('p9'))->postJson('/rooms/KX7Q/seat')->assertStatus(409);
    $this->travel(20)->seconds();
    $this->withHeaders(seat_headers('p9'))->postJson('/rooms/KX7Q/seat')->assertOk();
});

test('an old room whose players are all gone takes new players at once', function () {
    $room = full_room();
    connected([]);
    $this->travel(1)->days();
    $this->withHeaders(seat_headers('new'))->postJson('/rooms/KX7Q/seat')->assertOk();
    expect(seat_count($room))->toBe(1);
});

test('leaving frees the seat at once, and only my own', function () {
    $room = full_room();
    $this->withHeaders(seat_headers('p3'))->deleteJson('/rooms/KX7Q/seat')->assertOk();
    expect(DB::table('room_seats')->where('player_id', 'p3')->exists())->toBeFalse()->and(seat_count($room))->toBe(7);
    $this->withHeaders(seat_headers('p9'))->postJson('/rooms/KX7Q/seat')->assertOk();
    $this->deleteJson('/rooms/KX7Q/seat', [], ['X-Guest-ID' => 'p1', 'X-Guest-Sig' => 'nope'])->assertUnauthorized();
});

test('somebody outside a full room can neither open a round nor answer', function () {
    full_room();
    $round = ['question' => 'what is under the bed', 'ruleset' => 'all', 'players' => ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8']];
    $this->withHeaders(seat_headers('p9'))->postJson('/rooms/KX7Q/rounds', ['players' => ['p9']] + $round)->assertForbidden();
    $id = $this->withHeaders(seat_headers('p1'))->postJson('/rooms/KX7Q/rounds', $round)->assertCreated()->json('round_id');
    $this->withHeaders(seat_headers('p9'))->postJson("/rounds/$id/answers", ['text' => 'let me in'])->assertForbidden();
    $this->withHeaders(seat_headers('p8'))->postJson("/rounds/$id/answers", ['text' => 'dust'])->assertCreated();
});

test('eight players play a round: eight answers with the AI, eight votes, nothing about authors before the end', function (string $ruleset) {
    full_room();
    $ids = array_map(fn ($i) => "p$i", range(1, 8));
    $id = $this->withHeaders(seat_headers('p1'))->postJson('/rooms/KX7Q/rounds', ['question' => 'why', 'ruleset' => $ruleset, 'players' => $ids])->assertCreated()->json('round_id');
    $authors = $ruleset === 'auto' ? $ids : array_slice($ids, 1);
    foreach ($authors as $p) {
        $this->withHeaders(seat_headers($p))->postJson("/rounds/$id/answers", ['text' => "secret $p ".str_repeat('x', 150)])->assertCreated();
    }
    ai_ready('p2');
    $this->withHeaders(seat_headers('p2'))->postJson("/rounds/$id/answers", ['text' => 'machine', 'ai' => true])->assertCreated();
    expect($this->withHeaders(seat_headers('p2'))->getJson("/rounds/$id")->content())->not->toContain('secret p3')->not->toContain('machine');
    $open = $this->withHeaders(seat_headers('p1'))->postJson("/rounds/$id/voting")->assertOk();
    expect($open->json('answers'))->toHaveCount(count($authors) + 1)->and($open->content())->not->toContain('author');
    $slots = collect($open->json('answers'))->pluck('slot', 'text');
    foreach ($ruleset === 'one' ? ['p1'] : $ids as $n => $voter) {
        $last = $this->withHeaders(seat_headers($voter))->postJson("/rounds/$id/guesses", ['slot' => $slots['machine']])->assertOk();
        expect($last->json('closed'))->toBe($ruleset === 'one' || $n === 7);
    }
    expect($last->json('result.guesses'))->toHaveCount($ruleset === 'one' ? 1 : 8);
})->with(['one', 'all', 'auto']);

test('presence: an empty room (Reverb answers 404) means nobody is connected, other errors mean unknown', function () {
    $fake = fn (int $code) => new \Illuminate\Broadcasting\Broadcasters\PusherBroadcaster(new class($code) extends \Pusher\Pusher
    {
        public function __construct(private int $code)
        {
            parent::__construct('key', 'secret', 'id');
        }

        public function getPresenceUsers(string $channel): object
        {
            throw new \Pusher\ApiErrorException('{}', $this->code);
        }
    });
    \Illuminate\Support\Facades\Broadcast::shouldReceive('connection')->andReturn($fake(404));
    expect((new Presence)->ids(1))->toBe([]);
    \Illuminate\Support\Facades\Broadcast::swap(new class($fake(500))
    {
        public function __construct(private $b) {}

        public function connection()
        {
            return $this->b;
        }
    });
    expect((new Presence)->ids(1))->toBeNull();
});
