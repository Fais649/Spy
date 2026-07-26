<?php

namespace App\Http\Controllers;

use App\Models\Room;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

class RoomController extends Controller
{
    public function index(): Response
    {
        return Inertia::render('Welcome', [
            'rooms' => Room::withCount('users')->get(),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $request->merge([
            'slug' => Str::slug($request->input('name')),
        ]);

        $validated = $request->validate([
            'name' => 'required|string|max:32',
            'slug' => 'required|string|unique:rooms,slug',
        ]);

        $room = Room::create($validated);

        return redirect()->route('rooms.show', $room);
    }

    public function show(Room $room): Response
    {
        return inertia('rooms/Show', [
            'room' => $room,
        ]);
    }
}
