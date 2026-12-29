<?php

namespace App\Http\Controllers;

use App\Game\AiDevices;
use App\Game\Guest;
use App\Game\Letters;
use App\Game\PageVersion;
use App\Game\Seats;
use App\Models\Room;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** A player's place in a room: taken when joining (see routes/channels.php), kept alive by the page, given back on leaving. */
class SeatController extends Controller
{
    public function __construct(private Seats $seats, private AiDevices $aiDevices) {}

    /**
     * Keeps my seat, or asks for one (the page of somebody waiting outside a full room asks every few seconds). With
     * `letters` before joining: 422 when they are not three letters, 409 when somebody else in the room has them. The
     * reply says which letters I have: on coming back those of my seat, whatever was sent, unless I `typed` new ones.
     */
    public function store(Request $request, Room $room): JsonResponse
    {
        $player = $this->player($request);
        $letters = null;
        if ($request->has('letters')) {
            $sent = $request->input('letters');
            $letters = is_string($sent) ? Letters::typed($sent) : null;
            abort_if($letters === null, 422, 'letters_form');
        }
        $refused = $this->seats->take($room->id, $player, $letters, $request->boolean('typed'));
        abort_if($refused !== null, 409, (string) $refused);

        return response()->json([
            'ok' => true,
            'page' => PageVersion::NEWEST,
            'letters' => $letters === null ? null : $this->seats->letters($room->id, $player),
        ]);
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
