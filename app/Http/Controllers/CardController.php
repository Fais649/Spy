<?php

namespace App\Http\Controllers;

use App\Game\Cards\CardTable;
use App\Game\Cards\Refused;
use App\Game\Guest;
use App\Models\Round;
use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Card moves. The caller only ever moves their own cards, and the reply is the round as they may see it. */
class CardController extends Controller
{
    public function play(Request $request, Round $round): JsonResponse
    {
        $data = $request->validate(['card' => 'required|integer', 'target' => 'nullable|string|max:40', 'look' => 'boolean']);

        return $this->move($request, $round, fn (CardTable $table, string $player) => ($data['look'] ?? false)
            ? $table->look($player, $data['card'], $data['target'] ?? null)
            : $table->play($player, $data['card'], $data['target'] ?? null));
    }

    public function takeBack(Request $request, Round $round): JsonResponse
    {
        $data = $request->validate(['play' => 'required|integer']);

        return $this->move($request, $round, fn (CardTable $table, string $player) => $table->takeBack($player, $data['play']));
    }

    public function choose(Request $request, Round $round): JsonResponse
    {
        $data = $request->validate(['card' => 'required|integer']);

        return $this->move($request, $round, fn (CardTable $table, string $player) => $table->choose($player, $data['card']));
    }

    public function secondGuess(Request $request, Round $round): JsonResponse
    {
        $data = $request->validate(['slot' => 'nullable|integer|min:0']);
        $reply = $this->move($request, $round, fn (CardTable $table, string $player) => $table->secondGuess($player, $data['slot'] ?? null));
        if ($reply->isOk() && $round->refresh()->closeIfDone()) {
            return response()->json(['closed' => true, 'result' => $round->result()]);
        }

        return $reply;
    }

    /** @param Closure(CardTable, string): void $run */
    private function move(Request $request, Round $round, Closure $run): JsonResponse
    {
        $player = Guest::id($request);
        abort_unless($player !== null, 401, 'unknown player');
        try {
            if (! $round->cards || ! in_array($player, $round->players ?? [], true)) {
                throw new Refused('no_cards');
            }
            $run(new CardTable($round), $player);
        } catch (Refused $no) {
            return response()->json(['message' => rtrim($no->getMessage(), '.').'.', 'error' => $no->reason], 409);
        }

        return response()->json($round->refresh()->overview($player));
    }
}
