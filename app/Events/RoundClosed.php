<?php

namespace App\Events;

use App\Models\Round;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PresenceChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;

/** The round is closed: now everybody gets the authors, the guesses and the points. */
class RoundClosed implements ShouldBroadcastNow
{
    use Dispatchable, InteractsWithSockets;

    public function __construct(public Round $round) {}

    public function broadcastOn(): PresenceChannel
    {
        return new PresenceChannel('room.'.$this->round->room_id);
    }

    public function broadcastAs(): string
    {
        return 'round-closed';
    }

    public function broadcastWith(): array
    {
        return $this->round->result();
    }
}
