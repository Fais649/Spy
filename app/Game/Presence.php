<?php

namespace App\Game;

use Illuminate\Broadcasting\Broadcasters\PusherBroadcaster;
use Illuminate\Support\Facades\Broadcast;

/** Who is connected to a room's websocket channel right now, as Reverb says. */
class Presence
{
    /** @return array<int, string>|null player ids; null when the websocket server cannot say */
    public function ids(int $roomId): ?array
    {
        try {
            $broadcaster = Broadcast::connection();
            if (! $broadcaster instanceof PusherBroadcaster) {
                return null;
            }
            $users = $broadcaster->getPusher()->getPresenceUsers('presence-room.'.$roomId)->users ?? [];

            return array_map(fn ($user) => (string) $user->id, $users);
        } catch (\Throwable $e) {
            report($e);

            return null;
        }
    }
}
