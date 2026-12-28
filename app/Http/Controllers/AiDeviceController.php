<?php

namespace App\Http\Controllers;

use App\Game\AiDevices;
use App\Game\Guest;
use App\Game\Seats;
use App\Models\Room;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** Every page reports every few seconds whether it can run the AI and how far it is, and hears which device has the job. */
class AiDeviceController extends Controller
{
    public function __invoke(Request $request, Room $room, AiDevices $devices, Seats $seats): JsonResponse
    {
        $player = Guest::id($request);
        abort_unless($player !== null, 401, 'unknown player');
        $data = $request->validate([
            'page' => 'required|string|max:40',
            'closing' => 'boolean',
            'retry' => 'boolean',
            'can' => ['required_without:closing', Rule::in(AiDevices::CAN)],
            'state' => ['required_without:closing', Rule::in(AiDevices::STATES)],
            'model' => ['required_without:closing', 'string', 'max:40', 'regex:/^[A-Za-z0-9._-]+$/'],
            'try' => 'integer|min:0',
            'percent' => 'nullable|integer|min:0|max:100',
            'seconds_left' => 'nullable|integer|min:0|max:86400',
            'bytes' => 'nullable|integer|min:0',
        ]);
        if ($data['closing'] ?? false) {
            $devices->pageClosed($room->id, $player, $data['page']);

            return response()->json(['ok' => true]);
        }
        abort_unless($seats->isInRoom($room->id, $player), 403, 'not_in_room');

        $counts = $devices->report($room, $player, $data);
        if ($data['retry'] ?? false) {
            $devices->retry($room);
        }
        $status = $devices->status($room);

        // 'yours': this page has the job. The other pages of the same player only look on.
        return response()->json([...$status, 'yours' => $counts && $status['device'] === $player]);
    }
}
