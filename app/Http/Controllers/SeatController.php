<?php

namespace App\Http\Controllers;

use App\Game\AiDevices;
use App\Game\Guest;
use App\Game\PageVersion;
use App\Game\Seats;
use App\Models\Room;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** A player's place in a room: taken when joining (see routes/channels.php), kept alive by the page, given back on leaving. */
class SeatController extends Controller
{
    public function __construct(private Seats $seats, private AiDevices $aiDevices) {}

    /** Keeps my seat, or asks for one (the page of somebody waiting outside a full room asks every few seconds). */
    public function store(Request $request, Room $room): JsonResponse
    {
        abort_unless($this->seats->claim($room->id, $this->player($request)), 409, 'room_full');

        return response()->json(['ok' => true, 'page' => PageVersion::NEWEST]);
    }

    public function destroy(Request $request, Room $room): JsonResponse
    {
        $this->seats->leave($room->id, $this->player($request));
        $this->aiDevices->leave($room->id, $this->player($request));

        return response()->json(['ok' => true]);
    }

    private function player(Request $request): string
    {
        $id = Guest::id($request);
        abort_unless($id !== null, 401, 'unknown player');

        return $id;
    }
}
