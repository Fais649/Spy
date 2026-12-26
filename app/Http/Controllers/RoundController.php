<?php

namespace App\Http\Controllers;

use App\Events\GuessMade;
use App\Game\Guest;
use App\Game\Scoring;
use App\Models\Answer;
use App\Models\Room;
use App\Models\Round;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Rounds live on the server so that guesses stay hidden until the round closes. The game's flow
 * (phases, timers, typing) still runs between the browsers; these endpoints hold what must be trusted.
 */
class RoundController extends Controller
{
    /** Seconds to guess: the asker alone has time, everyone together has a clock. */
    public const VOTE_SECONDS = ['one' => 600, 'all' => 45];

    private function player(Request $request): string
    {
        $id = Guest::id($request);
        abort_unless($id !== null, 401, 'unknown player');

        return $id;
    }

    public function store(Request $request, Room $room): JsonResponse
    {
        $asker = $this->player($request);
        $data = $request->validate([
            'question' => 'required|string|max:200',
            'ruleset' => 'required|in:one,all',
            'players' => 'required|array|min:1|max:6',
            'players.*' => 'string|max:40',
        ]);
        $players = array_values(array_unique([...$data['players'], $asker]));
        $ruleset = Scoring::effectiveRuleset($data['ruleset'], count($players));

        $round = Round::create([
            'room_id' => $room->id,
            'asker_id' => $asker,
            'question' => $data['question'],
            'ruleset' => $ruleset,
            'fell_back' => $ruleset !== $data['ruleset'],
            'voters' => $ruleset === 'all' ? $players : [$asker],
        ]);

        return response()->json(['round_id' => $round->id, 'ruleset' => $round->ruleset, 'fell_back' => $round->fell_back], 201);
    }

    public function answer(Request $request, Round $round): JsonResponse
    {
        $player = $this->player($request);
        $data = $request->validate(['text' => 'required|string|max:200', 'ai' => 'boolean']);
        $author = ($data['ai'] ?? false) ? 'AI' : $player;

        abort_if($round->isClosed() || $round->vote_ends_at !== null, 409, 'answers are closed');
        abort_if($author === $round->asker_id, 422, 'the asker does not answer');
        abort_if($round->answers()->where('author_id', $author)->exists(), 409, 'already answered');

        $answer = Answer::create(['round_id' => $round->id, 'author_id' => $author, 'text' => trim($data['text'])]);

        return response()->json(['answer_id' => $answer->id], 201);
    }

    /** Guessing starts: the clock starts once, whoever asks first. */
    public function voting(Request $request, Round $round): JsonResponse
    {
        $this->player($request);
        if ($round->vote_ends_at === null && ! $round->isClosed()) {
            $round->update(['vote_ends_at' => now()->addSeconds(self::VOTE_SECONDS[$round->ruleset])]);
        }

        return $this->state($round);
    }

    public function guess(Request $request, Round $round): JsonResponse
    {
        $voter = $this->player($request);
        $data = $request->validate(['answer_id' => 'required|integer']);

        $round->closeIfDone();
        abort_if($round->isClosed(), 409, 'the round is closed');
        abort_unless(in_array($voter, $round->voters, true), 403, 'you do not guess this round');
        $answer = $round->answers()->whereKey($data['answer_id'])->first();
        abort_unless($answer !== null, 422, 'no such answer');
        if ($answer->author_id === $voter) {
            return response()->json(['message' => 'you cannot pick your own answer', 'error' => 'own_answer'], 422);
        }
        abort_if($round->guesses()->where('voter_id', $voter)->exists(), 409, 'already guessed');

        $round->guesses()->create(['voter_id' => $voter, 'answer_id' => $answer->id]);
        try {
            GuessMade::dispatch($round, $voter);
        } catch (\Throwable $e) {
            report($e);
        }
        $round->closeIfDone();

        return $this->state($round);
    }

    /** A player left: they no longer count as missing; a guess they already made stays. */
    public function absent(Request $request, Round $round): JsonResponse
    {
        $this->player($request);
        $data = $request->validate(['player_id' => 'required|string|max:40']);
        if (! $round->isClosed()) {
            $round->update(['voters' => array_values(array_diff($round->voters, [$data['player_id']]))]);
            $round->closeIfDone();
        }

        return $this->state($round);
    }

    /** The room's latest round, open or closed, so a device that missed a message finds where the game stands. */
    public function latest(Request $request, Room $room): JsonResponse
    {
        $player = $this->player($request);
        $round = Round::where('room_id', $room->id)->latest('id')->first();
        if ($round === null) {
            return response()->json(['round' => null]);
        }
        $round->closeIfDone();
        $round->refresh();
        if ($round->isClosed()) {
            return response()->json(['round' => ['closed' => true, 'result' => $round->result()]]);
        }
        // Only my own answer is marked as mine (a reloaded page shows it again); the others stay anonymous.
        $mine = $round->answers()->where('author_id', $player)->value('id');

        return response()->json(['round' => [...$round->progress(), 'mine' => $mine]]);
    }

    public function show(Request $request, Round $round): JsonResponse
    {
        $this->player($request);
        $round->closeIfDone();

        return $this->state($round);
    }

    private function state(Round $round): JsonResponse
    {
        $round->refresh();

        return response()->json($round->isClosed() ? ['closed' => true, 'result' => $round->result()] : $round->progress());
    }
}
