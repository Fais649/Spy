<?php

namespace App\Http\Controllers;

use App\Events\GuessMade;
use App\Game\AiDevices;
use App\Game\Guest;
use App\Game\Questions;
use App\Game\RoundStats;
use App\Game\Scoring;
use App\Game\Seats;
use App\Game\TestMark;
use App\Models\Answer;
use App\Models\Room;
use App\Models\Round;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Rounds live on the server so that guesses stay hidden until the round closes. The game's flow
 * (phases, timers, typing) still runs between the browsers; these endpoints hold what must be trusted.
 */
class RoundController extends Controller
{
    /** Seconds to guess: the asker alone has time, everyone together has a clock. */
    public const VOTE_SECONDS = ['one' => 600, 'all' => 45, 'auto' => 45];

    /** A test browser took part: the round is a test (never counted in the analytics). */
    private function markTest(Request $request, Round $round): void
    {
        if (! $round->test && TestMark::is($request)) {
            $round->update(['test' => true]);
        }
    }

    private function player(Request $request): string
    {
        $id = Guest::id($request);
        abort_unless($id !== null, 401, 'unknown player');

        return $id;
    }

    /** Somebody outside a full room (never got in, or was away so long that the seat went to another) does not play. */
    private function mustHaveSeat(int $roomId, string $player): void
    {
        abort_if(app(Seats::class)->isShutOut($roomId, $player), 403, 'room_full');
    }

    /**
     * Whether this player may move the round on for everybody: one of its players (also after a reload, or while the
     * socket is down), or somebody who joined the room later. Others only look on.
     */
    private function takesPart(Round $round, string $player): bool
    {
        return in_array($player, [...($round->players ?? $round->voters), $round->asker_id], true)
            || app(Seats::class)->isInRoom($round->room_id, $player);
    }

    /** For what counts for the whole room: a new game, a new round. */
    private function mustBeInRoom(Room $room, string $player): void
    {
        $this->mustHaveSeat($room->id, $player);
        // Who played the round before may go on also while their socket is down (after an update, a dead network).
        $before = Round::where('room_id', $room->id)->latest('id')->first();
        abort_unless($before ? $this->takesPart($before, $player) : app(Seats::class)->isInRoom($room->id, $player), 403, 'not_in_room');
    }

    /** A new game in the room: its rounds count together, up to the points to win the host picked. */
    public function game(Request $request, Room $room): JsonResponse
    {
        $this->mustBeInRoom($room, $this->player($request));
        $data = $request->validate(['target' => 'required|integer|in:'.implode(',', Scoring::TARGETS)]);
        $room->increment('game');
        $room->update(['target' => $data['target']]);

        return response()->json(['game' => $room->game, 'target' => $room->target], 201);
    }

    /**
     * A new round. With 'one' and 'all' the asker sends the question; with 'auto' nobody asks: the host's device
     * opens the round and the server draws the question.
     */
    public function store(Request $request, Room $room): JsonResponse
    {
        $caller = $this->player($request);
        $this->mustBeInRoom($room, $caller);
        $data = $request->validate([
            'question' => 'required_unless:ruleset,auto|nullable|string|max:200',
            'ruleset' => 'required|in:one,all,auto',
            'players' => 'required|array|min:1|max:'.Seats::max(),
            'players.*' => 'string|max:40',
        ]);
        $players = array_values(array_unique([...$data['players'], $caller]));
        $ruleset = Scoring::effectiveRuleset($data['ruleset'], count($players));
        $auto = $ruleset === 'auto';
        // The server names the device that writes the AI's answer; what older pages send as ai_device is not read.
        $aiDevice = app(AiDevices::class)->chosen($room);
        $aiDevice = in_array($aiDevice, $players, true) ? $aiDevice : null;

        if ($room->ruleset !== $data['ruleset']) {
            $room->update(['ruleset' => $data['ruleset']]);   // the room keeps the mode it plays, also after a reload
        }

        $question = $auto ? Questions::draw($room->id) : $data['question'];
        $round = Round::create([
            'room_id' => $room->id,
            'asker_id' => $auto ? '' : $caller,
            'question' => $question,
            'question_key' => $auto ? Questions::key($question) : null,
            'players_count' => count($players),
            'test' => TestMark::is($request),
            'ruleset' => $ruleset,
            'fell_back' => $ruleset !== $data['ruleset'],
            'voters' => $ruleset === 'one' ? [$caller] : $players,
            'game' => $room->game,
            'players' => $players,
            'ai_device' => $aiDevice,
            'ai_claimed_at' => $aiDevice === null ? null : now(),
            'ai_seen_at' => $aiDevice === null ? null : now(),
        ]);

        return response()->json([
            'round_id' => $round->id,
            'ruleset' => $round->ruleset,
            'fell_back' => $round->fell_back,
            'question' => $round->question,
            'voters' => $round->voters,
            'ai_device' => $round->ai_device,
        ], 201);
    }

    /** A device asks whether the job of writing the AI's answer is its own (see Round::claimAi). */
    public function claimAi(Request $request, Round $round): JsonResponse
    {
        $player = $this->player($request);

        return response()->json(['yours' => $round->claimAi($player)]);
    }

    public function answer(Request $request, Round $round): JsonResponse
    {
        $player = $this->player($request);
        $data = $request->validate([
            'text' => 'required|string|max:200',
            'ai' => 'boolean',
            'model' => 'nullable|string|max:100',
            'source' => 'nullable|in:model,cut,stored',
        ]);
        $author = ($data['ai'] ?? false) ? 'AI' : $player;
        $this->mustHaveSeat($round->room_id, $player);

        abort_if($round->isClosed() || $round->isLocked() || $round->vote_ends_at !== null, 409, 'answers are closed');
        abort_if($author === $round->asker_id, 422, 'the asker does not answer');
        // Without an asker, the players of the round answer; who joined later (or left) plays from the next round.
        abort_if($round->ruleset === 'auto' && $author !== 'AI' && ! in_array($author, $round->voters, true), 403, 'you play from the next round');
        abort_unless($this->takesPart($round, $player), 403, 'not_in_room');
        abort_if($round->answers()->where('author_id', $author)->exists(), 409, 'already answered');
        // The AI's answer comes only from the device that has the job (see AiDevices).
        abort_if($author === 'AI' && ! $round->claimAi($player), 403, 'another device writes the answer of the AI');

        try {
            DB::transaction(function () use ($round, $author, $player, $data) {
                Answer::create(['round_id' => $round->id, 'author_id' => $author, 'text' => trim($data['text'])]);
                // Looked at again under the write lock: the answers may have closed, or the job moved, meanwhile.
                $round->refresh();
                abort_if($round->isLocked() || $round->isClosed(), 409, 'answers are closed');
                abort_if($author === 'AI' && $round->ai_device !== $player, 403, 'another device writes the answer of the AI');
            });
        } catch (UniqueConstraintViolationException) {
            abort(409, 'already answered');
        }
        if ($author === 'AI') {
            // What the browser says about the model is unchecked: a short cleaned name and one of three sources.
            $round->update(['ai_model' => RoundStats::cleanModel($data['model'] ?? null), 'ai_source' => $data['source'] ?? null]);
        }
        $this->markTest($request, $round);

        // No answer id: ids follow the order of arrival, and nothing before the reveal may hint at the AI's answer.
        return response()->json(['ok' => true], 201);
    }

    /** The answers close and their order is fixed (the reveal): every device gets the same list. */
    public function reveal(Request $request, Round $round): JsonResponse
    {
        $player = $this->player($request);
        if (! $round->isClosed() && $this->takesPart($round, $player)) {
            $round->lockAnswers();
        }

        return $this->view($round, $player);
    }

    /** Guessing starts: the clock starts once, whoever asks first. */
    public function voting(Request $request, Round $round): JsonResponse
    {
        $player = $this->player($request);
        if ($round->vote_ends_at === null && ! $round->isClosed() && $this->takesPart($round, $player)) {
            $round->lockAnswers();
            DB::table('rounds')->where('id', $round->id)->whereNull('vote_ends_at')
                ->update(['vote_ends_at' => now()->addSeconds(self::VOTE_SECONDS[$round->ruleset] ?? 45)]);
        }

        return $this->view($round, $player);
    }

    public function guess(Request $request, Round $round): JsonResponse
    {
        $voter = $this->player($request);
        // The pick is a slot in the round's order (0, 1, ...): answer ids are not shown before the reveal.
        $data = $request->validate(['slot' => 'required|integer|min:0']);

        $round->closeIfDone();
        abort_if($round->isClosed(), 409, 'the round is closed');
        abort_unless(in_array($voter, $round->voters, true), 403, 'you do not guess this round');
        abort_unless($round->isLocked(), 409, 'the answers are not shown yet');
        $answerId = $round->answer_order[$data['slot']] ?? null;
        $answer = $answerId === null ? null : $round->answers()->whereKey($answerId)->first();
        abort_unless($answer !== null, 422, 'no such answer');
        if ($answer->author_id === $voter) {
            return response()->json(['message' => 'you cannot pick your own answer', 'error' => 'own_answer'], 422);
        }
        abort_if($round->guesses()->where('voter_id', $voter)->exists(), 409, 'already guessed');

        try {
            $round->guesses()->create(['voter_id' => $voter, 'answer_id' => $answer->id]);
        } catch (UniqueConstraintViolationException) {
            abort(409, 'already guessed');   // two taps at the same moment: the first one counts
        }
        $this->markTest($request, $round);
        try {
            GuessMade::dispatch($round, $voter);
        } catch (\Throwable $e) {
            report($e);
        }
        $round->closeIfDone();

        return $this->view($round, $voter);
    }

    /** A player left: they no longer count as missing; a guess they already made stays. */
    public function absent(Request $request, Round $round): JsonResponse
    {
        $player = $this->player($request);
        $data = $request->validate(['player_id' => 'required|string|max:40']);
        if (! $round->isClosed() && $this->takesPart($round, $player)) {
            $round->update(['voters' => array_values(array_diff($round->voters, [$data['player_id']]))]);
            $round->closeIfDone();
        }

        return $this->view($round, $player);
    }

    /** The room's latest round, open or closed, so a device that missed a message finds where the game stands. */
    public function latest(Request $request, Room $room): JsonResponse
    {
        $player = $this->player($request);
        $round = Round::where('room_id', $room->id)->latest('id')->first();
        if ($round === null) {
            return response()->json(['round' => null]);
        }
        $round->seenBy($player);
        $round->closeIfDone();
        $round->refresh();
        if ($round->isClosed()) {
            return response()->json(['round' => ['closed' => true, 'result' => $round->result()]]);
        }

        // Only my own answer is marked as mine (a reloaded page shows it again); the others stay anonymous.
        return response()->json(['round' => $round->overview($player)]);
    }

    public function show(Request $request, Round $round): JsonResponse
    {
        $player = $this->player($request);
        $round->seenBy($player);
        $round->closeIfDone();

        return $this->view($round, $player);
    }

    /** The round as this player may see it: the result once closed, else the open round without authors. */
    private function view(Round $round, string $player): JsonResponse
    {
        $round->refresh();

        return response()->json($round->isClosed() ? ['closed' => true, 'result' => $round->result()] : $round->overview($player));
    }
}
