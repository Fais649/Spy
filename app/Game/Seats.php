<?php

namespace App\Game;

use App\Models\Round;
use Illuminate\Database\Query\Builder;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;

/**
 * The places in a room, each with the three letters its player goes by: at most spy.max_players people play in it. A player keeps the seat while connected, and for
 * GRACE_SECONDS after the last sign of life (a reload, a locked screen, a dead network). Seats of people who are
 * gone are given on only when somebody needs one, so a player who comes back later still gets in if there is room.
 */
class Seats
{
    /** The pages count a player as gone 20 s after the socket dropped; the seat outlives that a little. */
    public const GRACE_SECONDS = 30;

    /** When the websocket server cannot say who is connected: only seats this quiet are given on. */
    public const BLIND_GRACE_SECONDS = 120;

    /** Letters of somebody who has not left but is disconnected: only this long after the last sign of life can another take them. */
    public const LETTERS_GRACE_SECONDS = 120;

    /** Letters of a player of the last round stay theirs this long after it opened, however long they are away. */
    public const LETTERS_KEPT_MINUTES = 10;

    public const FULL = 'room_full';

    public const TAKEN = 'letters_taken';

    public function __construct(private Presence $presence) {}

    public static function max(): int
    {
        return max(2, (int) config('spy.max_players'));
    }

    /** Takes a seat, or keeps the one the player has. False: the room is full. */
    public function claim(int $roomId, string $playerId): bool
    {
        return $this->take($roomId, $playerId) === null;
    }

    /**
     * Takes a seat with these letters. Whoever has a seat keeps it and its letters; only somebody who has just typed
     * other ones changes them, if those are free.
     *
     * @return string|null why not (FULL or TAKEN); null: the player sits
     */
    public function take(int $roomId, string $playerId, ?string $letters = null, bool $typed = false): ?string
    {
        $freed = false;
        // Every turn either ends or means that somebody else took the seat or the letters this one was after.
        for ($try = 0; $try <= self::max() * 2; $try++) {
            if ($this->touch($roomId, $playerId)) {
                return $letters === null || $this->rename($roomId, $playerId, $letters, $typed) ? null : self::TAKEN;
            }
            $seats = DB::table('room_seats')->where('room_id', $roomId)->get(['seat', 'letters'])->pluck('letters', 'seat')->all();
            $free = count($seats) < self::max() ? array_values(array_diff(range(1, self::max()), array_keys($seats))) : [];
            if ($free === []) {
                if ($freed) {
                    return self::FULL;
                }
                $this->freeGone($roomId);
                $freed = true;

                continue;
            }
            if ($letters !== null && in_array($letters, $seats, true) && ! $this->freeLetters($roomId, $letters)) {
                return self::TAKEN;
            }
            DB::table('room_seats')->insertOrIgnore([
                'room_id' => $roomId, 'player_id' => $playerId, 'seat' => $free[0], 'seen_at' => now(), 'letters' => $letters,
            ]);
        }

        return self::FULL;
    }

    /** The letters of a seated player. A page from before the letters only sends a name: it gets the nearest free ones. */
    public function letters(int $roomId, string $playerId, string $name = ''): ?string
    {
        $seat = fn () => DB::table('room_seats')->where('room_id', $roomId)->where('player_id', $playerId);
        foreach (Letters::near($name) as $letters) {
            $has = $seat()->value('letters');
            if ($has !== null) {
                return $has;
            }
            if ($seat()->doesntExist()) {
                return null;
            }
            $this->rename($roomId, $playerId, $letters);
        }

        return $seat()->value('letters');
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

    /** Gives a seated player these letters, unless somebody else has them. Letters the player already has stay, except for `typed` ones. */
    private function rename(int $roomId, string $playerId, string $letters, bool $typed = false): bool
    {
        $seats = DB::table('room_seats')->where('room_id', $roomId)->pluck('letters', 'player_id')->all();
        $mine = $seats[$playerId] ?? null;
        if ($mine === $letters || ($mine !== null && ! $typed)) {
            return true;
        }
        if (in_array($letters, $seats, true) && ! $this->freeLetters($roomId, $letters)) {
            return false;
        }

        try {
            return DB::table('room_seats')->where('room_id', $roomId)->where('player_id', $playerId)
                ->update(['letters' => $letters]) > 0;
        } catch (UniqueConstraintViolationException) {
            return false;                                                 // somebody else was faster by a moment
        }
    }

    /**
     * Somebody wants the letters of another seat: that seat is given on if its player is gone. Not the seat of a player
     * of the round that is played: they may come back, and the letters stand on what they wrote.
     */
    private function freeLetters(int $roomId, string $letters): bool
    {
        $round = Round::where('room_id', $roomId)->latest('id')->first();
        $playing = $round?->created_at?->gt(now()->subMinutes(self::LETTERS_KEPT_MINUTES)) ? $round->players ?? [] : [];

        return $this->freeGone($roomId, fn (Builder $seats) => $seats->where('letters', $letters)->whereNotIn('player_id', $playing)
            ->where('seen_at', '<', now()->subSeconds(self::LETTERS_GRACE_SECONDS))) > 0;
    }

    /** @param (callable(Builder): Builder)|null $which only these seats */
    private function freeGone(int $roomId, ?callable $which = null): int
    {
        $connected = $this->presence->ids($roomId);

        return DB::table('room_seats')->where('room_id', $roomId)
            ->when($which, $which)
            ->where('seen_at', '<', now()->subSeconds($connected === null ? self::BLIND_GRACE_SECONDS : self::GRACE_SECONDS))
            ->when($connected, fn ($seats) => $seats->whereNotIn('player_id', $connected))
            ->delete();
    }
}
