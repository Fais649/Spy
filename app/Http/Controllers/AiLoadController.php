<?php

namespace App\Http\Controllers;

use App\Game\Guest;
use App\Models\Room;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Log;

/**
 * How loading the AI went in a browser, one log line per event: only the room, the kind of device, WebGPU, the model,
 * seconds and a short reason. No names, no addresses, no player ids.
 */
class AiLoadController extends Controller
{
    /** Why the start button was only waiting; the page shows the sentence for it. */
    public const WAITS = ['alone', 'ai_loading', 'needs_computer', 'no_ai', 'starting'];

    public function __invoke(Request $request, Room $room): Response
    {
        abort_unless(Guest::id($request) !== null, 401, 'unknown player');
        $data = $request->validate([
            'event' => 'required|in:started,ready,failed,start_waiting',
            'device' => 'required|in:computer,phone',
            'webgpu' => 'required|boolean',
            'model' => ['required', 'string', 'max:40', 'regex:/^[A-Za-z0-9._-]+$/'],
            'seconds' => 'nullable|integer|min:0|max:86400',
            'reason' => 'nullable|string|max:500',
        ]);
        $reason = $data['reason'] ?? null;
        if ($data['event'] === 'start_waiting') {
            abort_unless(in_array($reason, self::WAITS, true), 422, 'unknown reason');
        }
        Log::channel('ai_load')->notice(implode(' ', array_filter([
            'ai-load',
            "event={$data['event']}",
            "room={$room->code}",
            "device={$data['device']}",
            'webgpu='.($request->boolean('webgpu') ? 'yes' : 'no'),
            "model={$data['model']}",
            isset($data['seconds']) ? "seconds={$data['seconds']}" : null,
            $data['event'] === 'failed' ? 'reason="'.self::short((string) $reason).'"' : null,
            $data['event'] === 'start_waiting' ? "reason=$reason" : null,
        ])));

        return response()->noContent();
    }

    /** The browser's error as one short line without addresses. */
    public static function short(string $reason): string
    {
        $reason = (string) preg_replace('~\b[a-z][a-z0-9+.-]*://\S+~i', '[url]', $reason);
        $reason = (string) preg_replace('/\b\d{1,3}(\.\d{1,3}){3}\b/', '[ip]', $reason);
        $reason = (string) preg_replace('/[^\x20-\x7e]+|["\\\\]/', ' ', $reason);

        return mb_substr(trim((string) preg_replace('/ +/', ' ', $reason)), 0, 120) ?: 'unknown';
    }
}
