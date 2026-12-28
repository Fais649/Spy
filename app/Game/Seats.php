<?php

namespace App\Game;

use Illuminate\Support\Facades\DB;

/**
 * The places in a room: at most spy.max_players people play in it. A player keeps the seat while connected, and for
 * GRACE_SECONDS after the last sign of life (a reload, a locked screen, a dead network). Seats of people who are
 * gone are given on only when somebody needs one, so a player who comes back later still gets in if there is room.
 */
class Seats
{
    /** The pages count a player as gone 20 s after the socket dropped; the seat outlives that a little. */
    public const GRACE_SECONDS = 30;

    /** When the websocket server cannot say who is connected: only seats this quiet are given on. */
    public const BLIND_GRACE_SECONDS = 120;

    public function __construct(private Presence $presence) {}

    public static function max(): int
    {
        return max(2, (int) config('spy.max_players'));
    }

    /** Takes a seat, or keeps the one the player has. False: the room is full. */
    public function claim(int $roomId, string $playerId): bool
    {
        $freed = false;
        // Every turn either ends or means that somebody else took the seat this one was after.
        for ($try = 0; $try <= self::max() * 2; $try++) {
            if ($this->touch($roomId, $playerId)) {
                return true;
            }
            $taken = DB::table('room_seats')->where('room_id', $roomId)->pluck('seat')->all();
            $free = count($taken) < self::max() ? array_values(array_diff(range(1, self::max()), $taken)) : [];
            if ($free === []) {
                if ($freed) {
                    return false;
                }
                $this->freeGone($roomId);
                $freed = true;

                continue;
            }
            DB::table('room_seats')->insertOrIgnore([
                'room_id' => $roomId, 'player_id' => $playerId, 'seat' => $free[0], 'seen_at' => now(),
            ]);
        }

        return false;
    }

    /** The player left on purpose: the seat is free at once. */
    public function leave(int $roomId, string $playerId): void
    {
        DB::table('room_seats')->where('room_id', $roomId)->where('player_id', $playerId)->delete();
    }

    /** All seats are taken and this player has none: they lost it, or never had one. */
    public function isShutOut(int $roomId, string $playerId): bool
    {
        $holders = DB::table('room_seats')->where('room_id', $roomId)->pluck('player_id')->all();

        return count($holders) >= self::max() && ! in_array($playerId, $holders, true);
    }

    /**
     * Whether the player is in the room: has a seat, or is connected. A page from before the seats is connected
     * without one until its socket comes back once. When the websocket server cannot say, the player is believed.
     */
    public function isInRoom(int $roomId, string $playerId): bool
    {
        if (DB::table('room_seats')->where('room_id', $roomId)->where('player_id', $playerId)->exists()) {
            return true;
        }
        $connected = $this->presence->ids($roomId);

        return $connected === null || in_array($playerId, $connected, true);
    }

    private function touch(int $roomId, string $playerId): bool
    {
        return DB::table('room_seats')->where('room_id', $roomId)->where('player_id', $playerId)
            ->update(['seen_at' => now()]) > 0;
    }

    private function freeGone(int $roomId): void
    {
        $connected = $this->presence->ids($roomId);
        DB::table('room_seats')->where('room_id', $roomId)
            ->where('seen_at', '<', now()->subSeconds($connected === null ? self::BLIND_GRACE_SECONDS : self::GRACE_SECONDS))
            ->when($connected, fn ($seats) => $seats->whereNotIn('player_id', $connected))
            ->delete();
    }
}
