<?php

use App\Game\Seats;
use App\Models\Room;
use Illuminate\Support\Facades\Broadcast;

Broadcast::channel('App.Models.User.{id}', function ($user, $id) {
    return (int) $user->id === (int) $id;
});

Broadcast::channel('room.{id}', function ($user, $id) {
    // Joining takes a seat; a full room answers 403 and the page says so. Coming back keeps the seat and its letters.
    // The page has its letters already (SeatController): nobody is refused here because of a name.
    $seats = app(Seats::class);
    if (! Room::whereKey($id)->exists() || ! $seats->claim((int) $id, $user->getAuthIdentifier())) {
        return false;
    }

    return [
        'id' => $user->getAuthIdentifier(),
        'name' => $seats->letters((int) $id, $user->getAuthIdentifier(), $user->name),
    ];
}, ['guards' => ['guest']]);
