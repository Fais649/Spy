<?php

namespace App\Http\Controllers;

use App\Game\Cards\CardTable;
use App\Game\Guest;
use App\Game\RoomCode;
use App\Game\Seats;
use App\Models\Room;
use Illuminate\Http\RedirectResponse;
use Inertia\Inertia;
use Inertia\Response;

class RoomController extends Controller
{
    public function index(): Response
    {
        return Inertia::render('Welcome');
    }

    public function store(): RedirectResponse
    {
        do {
            $code = RoomCode::random();
        } while (Room::where('code', $code)->orWhere('name', $code)->orWhere('slug', strtolower($code))->exists());

        $room = Room::create(['name' => $code, 'slug' => strtolower($code), 'code' => $code, 'ruleset' => 'auto']);

        return redirect()->route('rooms.show', $room->code);
    }

    /** A room by its code. Old links (by slug) and unknown codes go to the start page with a short note. */
    public function show(string $key): Response|RedirectResponse
    {
        $code = RoomCode::normalize($key);
        $room = $code ? Room::where('code', $code)->first() : null;

        if (! $room) {
            // Not code-shaped (old links were slugs like "friday-night"), or a slug from before codes.
            $old = $code === null || Room::where('slug', $key)->whereNull('code')->exists();

            return redirect()->route('home')->with('notice', $old ? 'old-link' : 'no-room');
        }
        if ($key !== $room->code) {
            return redirect()->route('rooms.show', $room->code);
        }

        return Inertia::render('rooms/Show', [
            'room' => ['id' => $room->id, 'code' => $room->code],
            'ruleset' => $room->ruleset,
            'guest' => Guest::issue(),
            'cardRules' => CardTable::pageRules(),
            'maxPlayers' => Seats::max(),
            'wordLimit' => (bool) config('spy.word_limit'),
        ]);
    }
}
