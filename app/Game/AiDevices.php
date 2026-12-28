<?php

namespace App\Game;

use App\Models\Room;
use App\Models\Round;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * The one device per room that loads the AI and writes its answers. Every page says what it can do and how far it is;
 * the server chooses, and no request can name a device. The chosen device keeps the job while it is alive, however
 * slow it is. The job moves only when that device is gone, has failed, or makes no progress at all.
 */
class AiDevices
{
    /** Silent for this long and not connected: gone. Pages report every few seconds. */
    public const GONE_SECONDS = 20;

    /** Silent for this long: gone, even if its connection still looks open (a sleeping computer). */
    public const ASLEEP_SECONDS = 70;

    /** A download that has not grown for this long is stuck. The page itself gives up earlier and says so. */
    public const STUCK_SECONDS = 120;

    /** Reading the file and starting the engine shows no progress, so it gets more time. */
    public const START_SECONDS = 300;

    public const CAN = ['webgpu', 'wasm', 'none'];

    public const STATES = ['idle', 'loading', 'starting', 'ready', 'failed'];

    /** @var array<int, array<int, string>|null> who is connected, asked once per request and room */
    private array $connected = [];

    public function __construct(private Presence $presence) {}

    /**
     * What a page says about itself. False: another open page of the same player counts, this one does not.
     *
     * @param  array{page: string, can: string, state: string, model: string, try?: int, percent?: int|null, seconds_left?: int|null, bytes?: int|null}  $report
     */
    public function report(Room $room, string $player, array $report): bool
    {
        $row = $this->rows($room->id)->firstWhere('player_id', $player);
        if ($row !== null && $row->page !== null && $row->page !== $report['page'] && ! $this->silent($row->seen_at, self::GONE_SECONDS)) {
            return false;
        }
        // It failed before somebody pressed "Try again": that failure no longer counts.
        $state = $report['state'] === 'failed' && ($report['try'] ?? 0) < $room->ai_try ? 'idle' : $report['state'];
        $bytes = (int) ($report['bytes'] ?? 0);
        $new = [
            'page' => $report['page'], 'can' => $report['can'], 'state' => $state, 'model' => $report['model'],
            'percent' => $report['percent'] ?? null, 'seconds_left' => $report['seconds_left'] ?? null, 'bytes' => $bytes,
        ];
        if ($row === null) {
            DB::table('ai_devices')->where('room_id', $room->id)->where('seen_at', '<', now()->subHour())->delete();
            DB::table('ai_devices')->insertOrIgnore([...$new, 'room_id' => $room->id, 'player_id' => $player, 'moved_at' => now(), 'seen_at' => now()]);

            return true;
        }
        $moved = $row->state !== $state || $row->model !== $new['model'] || $bytes > (int) $row->bytes;
        $changed = $moved || $row->page !== $new['page'] || $row->can !== $new['can'];
        // Everybody reports every few seconds and the database has one writer: nothing new is written only now and then.
        if ($changed || $this->silent($row->seen_at, 4)) {
            DB::table('ai_devices')->where('id', $row->id)->update([...$new, 'seen_at' => now(), ...($moved ? ['moved_at' => now()] : [])]);
        }

        return true;
    }

    /** A sign of life besides the reports: the player asked for the round. */
    public function seen(int $roomId, string $player): void
    {
        DB::table('ai_devices')->where('room_id', $roomId)->where('player_id', $player)
            ->where('seen_at', '<', now()->subSeconds(4))->update(['seen_at' => now()]);
    }

    /** The page closes. The player may be back in a moment (a reload), so the job stays for now. */
    public function pageClosed(int $roomId, string $player, string $page): void
    {
        DB::table('ai_devices')->where('room_id', $roomId)->where('player_id', $player)->where('page', $page)->update(['page' => null]);
    }

    /** The player left on purpose: the job is free at once. */
    public function leave(int $roomId, string $player): void
    {
        DB::table('ai_devices')->where('room_id', $roomId)->where('player_id', $player)->delete();
    }

    /** Somebody pressed "Try again": who failed may be chosen again. Does nothing while a device has the job. */
    public function retry(Room $room): void
    {
        if ($this->chosen($room) !== null) {
            return;
        }
        DB::table('rooms')->where('id', $room->id)->increment('ai_try');
        DB::table('ai_devices')->where('room_id', $room->id)->where('state', 'failed')
            ->update(['state' => 'idle', 'bytes' => 0, 'percent' => null, 'seconds_left' => null, 'moved_at' => now()]);
        $room->refresh();
    }

    /** The player whose device has the job now. Moves the job if that device dropped out; null: nobody can do it. */
    public function chosen(Room $room): ?string
    {
        $now = $room->ai_device;
        if ($now === null && ($before = $this->fromBefore($room)) !== null) {
            return $before;
        }
        $rows = $this->rows($room->id);
        $row = $rows->firstWhere('player_id', $now);
        if ($row !== null && ! $this->isGone($room->id, $row) && $row->can !== 'none') {
            if ($row->state !== 'failed' && ! $this->isStuck($row)) {
                return $now;
            }
            DB::table('ai_devices')->where('id', $row->id)->update(['state' => 'failed']);
            $row->state = 'failed';
        }
        $next = $rows->filter(fn (object $r) => $r->can !== 'none' && $r->state !== 'failed' && ! $this->isGone($room->id, $r))
            // Who has the AI already, then who can run it well, then who came first: in a new room that is the host.
            ->sortBy(fn (object $r) => [$r->state === 'ready' ? 0 : 1, $r->can === 'webgpu' ? 0 : 1, $r->id])
            ->first();
        if ($next?->player_id === $now) {
            return $now;
        }
        // Of two requests that move the job together one wins, and the other reads what it wrote.
        $won = DB::table('rooms')->where('id', $room->id)->where('ai_device', $now)->update([
            'ai_device' => $next?->player_id,
            // While nobody has the job, the last one who had it stays noted.
            'ai_before' => $now ?? $room->ai_before,
            'ai_why' => $now === null ? $room->ai_why : ($row?->state === 'failed' ? 'failed' : 'gone'),
        ]) === 1;
        if ($won && $next !== null) {
            DB::table('ai_devices')->where('id', $next->id)->update(['moved_at' => now()]);
        }
        $room->refresh();

        return $room->ai_device;
    }

    /**
     * What everybody in the room may know: who has the job and how far it is.
     * none: no device here can run the AI. failed: every device that could has failed.
     *
     * @return array{device: string|null, state: string, percent: int|null, seconds_left: int|null, model: string|null, before: string|null, why: string|null, try: int}
     */
    public function status(Room $room): array
    {
        $device = $this->chosen($room);
        $rows = $this->rows($room->id);
        $row = $rows->firstWhere('player_id', $device);
        $state = match (true) {
            $device === null => $rows->contains(fn (object $r) => $r->can !== 'none' && ! $this->isGone($room->id, $r)) ? 'failed' : 'none',
            $row === null => 'ready',   // a page from before the update that already wrote answers here
            $row->state === 'idle' => 'loading',
            default => $row->state,
        };
        $moved = $room->ai_before !== null && $room->ai_before !== $device;

        return [
            'device' => $device,
            'state' => $state,
            'percent' => $state === 'loading' && $row->percent !== null ? (int) $row->percent : null,
            'seconds_left' => $state === 'loading' && $row->seconds_left !== null ? (int) $row->seconds_left : null,
            'model' => $row?->model,
            'before' => $moved ? $room->ai_before : null,
            'why' => $moved ? $room->ai_why : null,
            'try' => (int) $room->ai_try,
        ];
    }

    /** @return Collection<int, object> */
    private function rows(int $roomId): Collection
    {
        return DB::table('ai_devices')->where('room_id', $roomId)->orderBy('id')->get();
    }

    private function silent(?string $since, int $seconds): bool
    {
        return $since === null || now()->subSeconds($seconds)->greaterThan($since);
    }

    /** No sign of life: judged by the reports and, when those stop, by whether the player is still connected. */
    private function isGone(int $roomId, object $row): bool
    {
        if (! $this->silent($row->seen_at, self::GONE_SECONDS)) {
            return false;
        }

        return $this->silent($row->seen_at, self::ASLEEP_SECONDS) || ! in_array($row->player_id, $this->connected($roomId) ?? [], true);
    }

    /** It has the job but nothing moves any more. */
    private function isStuck(object $row): bool
    {
        return match ($row->state) {
            'ready' => false,
            'starting' => $this->silent($row->moved_at, self::START_SECONDS),
            default => $this->silent($row->moved_at, self::STUCK_SECONDS),
        };
    }

    /** @return array<int, string>|null */
    private function connected(int $roomId): ?array
    {
        return array_key_exists($roomId, $this->connected) ? $this->connected[$roomId] : $this->connected[$roomId] = $this->presence->ids($roomId);
    }

    /**
     * A game that was running when this came: its pages do not report. The device the server accepted in the last
     * round keeps the job while its player is connected. Nobody gets the job this way who did not have it.
     */
    private function fromBefore(Room $room): ?string
    {
        if ($room->ai_before !== null) {
            return null;   // the job has been given and lost since the update
        }
        $round = Round::where('room_id', $room->id)->latest('id')->first();
        if ($round?->ai_device === null || $round->created_at?->lessThan(now()->subHour())) {
            return null;
        }
        $connected = $this->connected($room->id);
        $here = $connected === null
            ? $round->ai_seen_at?->greaterThan(now()->subMinutes(10))
            : in_array($round->ai_device, $connected, true)
                // Right after a restart nobody is connected yet, but the page still asks for the round.
                || $round->ai_seen_at?->greaterThan(now()->subSeconds(self::GONE_SECONDS));

        return $here ? $round->ai_device : null;
    }
}
