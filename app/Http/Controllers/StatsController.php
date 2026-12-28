<?php

namespace App\Http\Controllers;

use App\Game\Questions;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Analytics for Fais only: how often the AI is caught, per question. Its own password (hash in SPY_STATS_PASSWORD_HASH_B64);
 * without it the page shows only the login and no data. Test games (rounds marked by the server) never count.
 */
class StatsController extends Controller
{
    /** Below this many plays a question gets no rate in the ranking. */
    public const MIN_PLAYS = 5;

    public function show(Request $request): Response
    {
        // The proxy's key opens the page for this request only (nothing in the session): access ends when the proxy stops sending it.
        if (self::proxyKey($request)) {
            return Inertia::render('stats/Index', [...$this->data($request->boolean('cards')), 'viaProxy' => true]);
        }
        if (! $request->session()->get('spy_stats')) {
            return Inertia::render('stats/Login', ['closed' => config('spy.stats_password_hash') === '']);
        }

        return Inertia::render('stats/Index', $this->data($request->boolean('cards')));
    }

    /** X-Spy-Stats-Key matches the configured SHA-256 (never logged). */
    private static function proxyKey(Request $request): bool
    {
        $hash = (string) config('spy.stats_proxy_key_sha256');
        $key = (string) $request->header('X-Spy-Stats-Key', '');

        return $hash !== '' && $key !== '' && hash_equals(strtolower($hash), hash('sha256', $key));
    }

    public function login(Request $request): RedirectResponse
    {
        $data = $request->validate(['password' => 'required|string|max:200']);
        $hash = (string) config('spy.stats_password_hash');
        if ($hash === '' || ! Hash::check($data['password'], $hash)) {
            return redirect()->route('stats')->withErrors(['password' => 'Wrong password.']);
        }
        $request->session()->regenerate();
        $request->session()->put('spy_stats', true);

        return redirect()->route('stats');
    }

    public function logout(Request $request): RedirectResponse
    {
        $request->session()->forget('spy_stats');
        $request->session()->regenerate();

        return redirect()->route('stats');
    }

    private static function rate(int $caught, int $guesses): ?float
    {
        return $guesses > 0 ? round(100 * $caught / $guesses, 1) : null;
    }

    /** @param Collection<int, object> $rows */
    private static function totals(Collection $rows): array
    {
        $guesses = (int) $rows->sum('guesses');
        $caught = (int) $rows->sum('caught');

        return ['plays' => $rows->count(), 'guesses' => $guesses, 'caught' => $caught, 'rate' => self::rate($caught, $guesses)];
    }

    /**
     * Rounds with cards and rounds without are never mixed in one rate: the page shows one of the two kinds, and both
     * totals side by side.
     *
     * @return array<string, mixed>
     */
    public function data(bool $cards = false): array
    {
        $all = DB::table('round_stats')->where('test', false)->orderBy('id')->get();
        $rows = $all->where('cards_used', $cards ? 1 : 0)->values();
        $withCards = $all->where('cards_used', 1);
        // In how many rounds each card was played at least once, how often in all, and how often the AI was caught then.
        $played = [];
        foreach ($withCards as $row) {
            foreach (array_count_values(json_decode((string) $row->cards, true) ?: []) as $card => $times) {
                $played[$card]['times'] = ($played[$card]['times'] ?? 0) + $times;
                $played[$card]['rows'][] = $row;
            }
        }
        $cardList = [];
        foreach ($played as $card => $p) {
            $cardList[] = ['card' => $card, 'name' => config("cards.cards.$card.name", $card), 'times' => $p['times'], ...self::totals(collect($p['rows']))];
        }
        usort($cardList, fn (array $a, array $b) => $b['times'] <=> $a['times'] ?: strcmp($a['card'], $b['card']));
        $texts = Questions::byKey();

        $modes = [];
        foreach ($rows->groupBy('mode') as $mode => $list) {
            $modes[] = ['mode' => $mode, 'plays' => $list->count(), 'guesses' => (int) $list->sum('guesses'), 'caught' => (int) $list->sum('caught'),
                'rate' => self::rate((int) $list->sum('caught'), (int) $list->sum('guesses'))];
        }
        $days = [];
        foreach ($rows->groupBy(fn ($r) => substr((string) $r->created_at, 0, 10)) as $day => $list) {
            $days[] = ['day' => $day, 'plays' => $list->count(), 'guesses' => (int) $list->sum('guesses'), 'caught' => (int) $list->sum('caught'),
                'rate' => self::rate((int) $list->sum('caught'), (int) $list->sum('guesses'))];
        }
        $questions = [];
        foreach ($rows->groupBy(fn ($r) => $r->question_key ?? 'typed:'.mb_strtolower(trim($r->question))) as $key => $list) {
            $first = $list->first();
            $guesses = (int) $list->sum('guesses');
            $caught = (int) $list->sum('caught');
            $questions[] = [
                'key' => $key,
                'question' => $first->question_key ? ($texts[$first->question_key] ?? $first->question) : $first->question,
                'typed' => (bool) $first->typed,
                'plays' => $list->count(),
                'guesses' => $guesses,
                'caught' => $caught,
                'rate' => self::rate($caught, $guesses),
                'enough' => $list->count() >= self::MIN_PLAYS && $guesses > 0,
                'answers' => $list->sortByDesc('id')->take(20)->map(fn ($r) => [
                    'text' => $r->ai_answer, 'words' => $r->ai_words, 'model' => $r->model, 'mode' => $r->mode,
                    'caught' => (int) $r->caught, 'guesses' => (int) $r->guesses, 'day' => substr((string) $r->created_at, 0, 10),
                ])->values()->all(),
            ];
        }

        return [
            'cards' => $cards,
            'kinds' => ['without' => self::totals($all->where('cards_used', 0)), 'with' => self::totals($withCards)],
            'playedCards' => $cardList,
            'total' => ['plays' => $rows->count(), 'guesses' => (int) $rows->sum('guesses'), 'caught' => (int) $rows->sum('caught'),
                'rate' => self::rate((int) $rows->sum('caught'), (int) $rows->sum('guesses'))],
            'modes' => $modes,
            'days' => $days,
            'questions' => $questions,
            'minPlays' => self::MIN_PLAYS,
        ];
    }
}
