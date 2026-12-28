<?php

namespace App\Game;

use App\Models\Room;
use App\Models\Round;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * The one device per room that loads the AI and writes its answers. Every page says what it can do and how far it is;
 * the server chooses, and nobody can name a device in a request. The chosen device keeps the job while it is alive,
 * however slow it is. The job moves only when that device is gone, has failed, or makes no progress at all.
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

    public const STATES = ['idle', 'loading', 'starting', 'ready', 'failed'];

    public function __construct(private Presence $presence) {}

    /**
     * What a page says about itself. False: another open page of the same player counts, this one does not.
     *
     * @param  array{page: string, can: string, state: string, model: string, percent?: int|null, seconds_left?: int|null, bytes?: int|null}  $report
     */
    public function report(Room $room, string $player, array $report): bool
    {
        $row = DB::table('ai_devices')->where('room_id', $room->id)->where('player_id', $player)->first();
        if ($row !== null && $row->page !== null && $row->page !== $report['page'] && $row->seen_at > now()->subSeconds(self::GONE_SECONDS)) {
            return false;
        }
        $bytes = (int) ($report['bytes'] ?? 0);
        $new = [
            'page' => $report['page'],
            'can' => $report['can'],
            'state' => $report['state'],
            'model' => $report['model'],
            'percent' => $report['percent'] ?? null,
            'seconds_left' => $report['seconds_left'] ?? null,
            'bytes' => $bytes,
        ];
        if ($row === null) {
            DB::table('ai_devices')->insertOrIgnore([...$new, 'room_id' => $room->id, 'player_id' => $player, 'moved_at' => now(), 'seen_at' => now()]);

            return true;
        }
        $moved = $row->state !== $new['state'] || $row->model !== $new['model'] || $bytes > (int) $row->bytes;
        $changed = $moved || $row->page !== $new['page'] || $row->can !== $new['can'] || (int) $row->percent !== (int) $new['percent'];
        // Everybody reports every few seconds and the database has one writer: nothing new is written only now and then.
        if ($changed || $row->seen_at <= now()->subSeconds(4)) {
            DB::table('ai_devices')->where('id', $row->id)->update([...$new, 'seen_at' => now(), ...($moved ? ['moved_at' => now()] : [])]);
        }

        return true;
    }

    /** The page closes. The player may be back in a moment (a reload), so the job stays for now. */
    public function pageClosed(Room $room, string $player, string $page): void
    {
        DB::table('ai_devices')->where('room_id', $room->id)->where('player_id', $player)->where('page', $page)->update(['page' => null]);
    }

    /** The player left on purpose: the job is free at once. */
    public function leave(int $roomId, string $player): void
    {
        DB::table('ai_devices')->where('room_id', $roomId)->where('player_id', $player)->delete();
    }

    /** Somebody pressed "Try again": devices that failed or got stuck may be chosen again. */
    public function retry(Room $room): void
    {
        DB::table('ai_devices')->where('room_id', $room->id)->whereIn('state', ['failed', 'loading', 'starting'])->get()
            ->reject(fn (object $row) => $this->works($row))
            ->each(fn (object $row) => DB::table('ai_devices')->where('id', $row->id)
                ->update(['state' => 'idle', 'bytes' => 0, 'percent' => null, 'seconds_left' => null, 'moved_at' => now()]));
    }

    /** The device that has the job now. Moves the job if its device dropped out; null when nobody can do it. */
    public function chosen(Room $room): ?string
    {
        $rows = DB::table('ai_devices')->where('room_id', $room->id)->orderBy('id')->get();
        $now = $room->ai_device;
        $row = $rows->firstWhere('player_id', $now);
        if ($now !== null && $row !== null && $this->works($row) && ! $this->isGone($room->id, $row->seen_at)) {
            return $now;
        }
        if ($rows->isEmpty()) {
            return $this->fromBefore($room);
        }
        $next = $this->next($room, $rows);
        if ($next !== $now) {
            // Of two requests that move the job together, one wins and the other reads what it wrote.
            DB::table('rooms')->where('id', $room->id)->where('ai_device', $now)
                ->update(['ai_device' => $next, 'ai_before' => $now ?? $room->ai_before]);
            $room->refresh();
        }

        return $room->ai_device;
    }

    /**
     * What the whole room may know: who has the job and how far it is.
     *
     * @return array{device: string|null, state: string, percent: int|null, seconds_left: int|null, before: string|null}
     */
    public function status(Room $room): array
    {
        $device = $this->chosen($room);
        $rows = DB::table('ai_devices')->where('room_id', $room->id)->get();
        $row = $rows->firstWhere('player_id', $device);
        $here = $rows->reject(fn (object $r) => $this->isGone($room->id, $r->seen_at));
        $state = match (true) {
            $row !== null => $row->state === 'idle' ? 'loading' : $row->state,
            $device !== null => 'ready',   // a page from before the update that already wrote answers here
            $here->contains(fn (object $r) => $r->can !== 'none') => 'failed',
            default => 'none',
        };

        return [
            'device' => $device,
            'state' => $state,
            'percent' => $state === 'loading' ? $row?->percent : null,
            'seconds_left' => $state === 'loading' ? $row?->seconds_left : null,
            'before' => $device === null || $room->ai_before === $device ? null : $room->ai_before,
        ];
    }

    /** No sign of life: judged by its reports and, when those stop, by whether it is still connected. */
    public function isGone(int $roomId, mixed $seenAt): bool
    {
        if ($seenAt === null || $seenAt < now()->subSeconds(self::ASLEEP_SECONDS)) {
            return true;
        }
        if ($seenAt >= now()->subSeconds(self::GONE_SECONDS)) {
            return false;
        }

        return ! in_array($this->silentPlayers[$roomId.'|'.$seenAt] ?? '', $this->presence->ids($roomId) ?? [], true);
    }

    /** @var array<string, string> */
    private array $silentPlayers = [];
}
