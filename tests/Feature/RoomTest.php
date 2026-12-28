<?php

use App\Models\Room;

test('a new room gets a code and opens by it', function () {
    $response = $this->post('/rooms');
    $room = Room::firstOrFail();
    expect($room->code)->toMatch('/^[ACDEFGHJKLMNPQRTUVWXY34679]{4}$/');
    $response->assertRedirect('/rooms/'.$room->code);

    $this->get('/rooms/'.$room->code)->assertOk()
        ->assertInertia(fn ($page) => $page->component('rooms/Show')->where('room.code', $room->code)->has('guest.id')->has('guest.sig'));
});

test('a code typed in lower case leads to the room', function () {
    $room = Room::create(['name' => 'KX7Q', 'slug' => 'kx7q', 'code' => 'KX7Q']);
    $this->get('/rooms/kx7q')->assertRedirect('/rooms/KX7Q');
});

test('an old slug link goes to the start page with a note', function () {
    Room::create(['name' => 'Party Room', 'slug' => 'party-room']);
    $this->get('/rooms/party-room')->assertRedirect('/')->assertSessionHas('notice', 'old-link');
});

test('an old-style link whose room is gone also gets the old-link note', function () {
    $this->get('/rooms/friday-night')->assertRedirect('/')->assertSessionHas('notice', 'old-link');
});

test('an unknown code goes to the start page with a note', function () {
    $this->get('/rooms/QQQQ')->assertRedirect('/')->assertSessionHas('notice', 'no-room');
});

test('the start page no longer lists rooms', function () {
    Room::create(['name' => 'KX7Q', 'slug' => 'kx7q', 'code' => 'KX7Q']);
    $this->get('/')->assertOk()->assertInertia(fn ($page) => $page->component('Welcome')->missing('rooms'));
});

test('a code typed straight after the domain opens the room', function () {
    Room::create(['name' => 'ND3N', 'slug' => 'nd3n', 'code' => 'ND3N']);
    $this->get('/nd3n')->assertRedirect('/rooms/ND3N');
    $this->get('/ND3N')->assertRedirect('/rooms/ND3N');
});

test('the word limit is a server setting, off by default, and the room page gets it', function () {
    $room = Room::create(['name' => 'KX7Q', 'slug' => 'kx7q', 'code' => 'KX7Q']);
    $this->get('/rooms/KX7Q')->assertInertia(fn ($page) => $page->where('wordLimit', false));
    config(['spy.word_limit' => true]);
    $this->get('/rooms/KX7Q')->assertInertia(fn ($page) => $page->where('wordLimit', true));
});
