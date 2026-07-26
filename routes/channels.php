<?php

use Illuminate\Support\Facades\Broadcast;

Broadcast::channel('App.Models.User.{id}', function ($user, $id) {
    return (int) $user->id === (int) $id;
});

Broadcast::channel('room.{id}', function ($user, $id) {
    return [
        'id' => $user->getAuthIdentifier(),
        'name' => $user->name,
    ];
}, ['guards' => ['guest']]);
