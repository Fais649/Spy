<?php

use App\Game\PageVersion;
use App\Models\Room;

test('the seat tells every open page which page is the newest', function () {
    Room::create(['name' => 'KX7Q', 'slug' => 'kx7q', 'code' => 'KX7Q']);
    $this->withHeaders(as_player('ann'))->postJson('/rooms/KX7Q/seat')->assertOk()->assertJson(['page' => PageVersion::NEWEST]);
});

test('the server and the page have the same number', function () {
    preg_match('/PAGE_VERSION = (\d+);/', file_get_contents(resource_path('js/stores/GameStore.svelte.ts')), $m);
    expect((int) $m[1])->toBe(PageVersion::NEWEST);
});
