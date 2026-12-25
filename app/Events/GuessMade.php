<?php

namespace App\Events;

use App\Models\Round;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PresenceChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;

/** Somebody guessed. Carries only who, never which answer. */
class GuessMade implements ShouldBroadcastNow
{
    use Dispatchable, InteractsWithSockets;

    public function __construct(public Round $round, public string $voterId) {}

    public function broadcastOn(): PresenceChannel
    {
        return new PresenceChannel('room.'.$this->round->room_id);
    }

    public function broadcastAs(): string
    {
        return 'guess-made';
    }

    public function broadcastWith(): array
    {
        return ['round_id' => $this->round->id, 'voter_id' => $this->voterId];
    }
}
