<?php

use App\Http\Controllers\AiDeviceController;
use App\Http\Controllers\AiLoadController;
use App\Http\Controllers\CardController;
use App\Http\Controllers\RoomController;
use App\Http\Controllers\RoundController;
use App\Http\Controllers\SeatController;
use App\Http\Controllers\StatsController;
use App\Http\Middleware\HandleAppearance;
use App\Http\Middleware\HandleInertiaRequests;
use App\Http\Middleware\RefuseBrokenText;
use Illuminate\Foundation\Http\Middleware\PreventRequestForgery;
use Illuminate\Foundation\Http\Middleware\ValidateCsrfToken;
use Illuminate\Session\Middleware\StartSession;
use Illuminate\Support\Facades\Route;
use Illuminate\View\Middleware\ShareErrorsFromSession;

Route::get('/', [RoomController::class, 'index'])->name('home');
Route::post('/rooms', [RoomController::class, 'store'])->middleware('throttle:rooms')->name('rooms.store');
Route::get('/rooms/{key}', [RoomController::class, 'show'])->name('rooms.show');

// Analytics, for Fais only (own password, see StatsController).
Route::get('/stats', [StatsController::class, 'show'])->name('stats');
Route::post('/stats/login', [StatsController::class, 'login'])->middleware('throttle:stats-login')->name('stats.login');
Route::post('/stats/logout', [StatsController::class, 'logout'])->name('stats.logout');

// The game's calls identify the player by signed headers (X-Guest-ID/Sig, see App\Game\Guest), not by the
// session: no session row is written per call (every device polls every few seconds, SQLite has one writer),
// and no CSRF token is needed (custom headers cannot be sent cross-site without CORS, which is off).
Route::middleware(['throttle:rounds', RefuseBrokenText::class])->withoutMiddleware([
    StartSession::class,
    ShareErrorsFromSession::class,
    ValidateCsrfToken::class,
    PreventRequestForgery::class,
    HandleInertiaRequests::class,
    HandleAppearance::class,
])->group(function () {
    // Which one device of the room runs the AI: every page reports here and hears how it goes.
    Route::post('/rooms/{room:code}/ai', AiDeviceController::class)->name('rooms.ai');
    // How loading the AI went, for the log.
    Route::post('/rooms/{room:code}/ai-load', AiLoadController::class)->middleware('throttle:ai-load')->name('rooms.ai-load');
    Route::post('/rooms/{room:code}/seat', [SeatController::class, 'store'])->name('seats.store');
    Route::delete('/rooms/{room:code}/seat', [SeatController::class, 'destroy'])->name('seats.destroy');
    Route::get('/rooms/{room:code}/round', [RoundController::class, 'latest'])->name('rounds.latest');
    Route::post('/rooms/{room:code}/rounds', [RoundController::class, 'store'])->name('rounds.store');
    Route::post('/rooms/{room:code}/games', [RoundController::class, 'game'])->name('rooms.game');
    Route::get('/rounds/{round}', [RoundController::class, 'show'])->name('rounds.show');
    Route::post('/rounds/{round}/answers', [RoundController::class, 'answer'])->name('rounds.answer');
    Route::post('/rounds/{round}/ai', [RoundController::class, 'claimAi'])->name('rounds.ai');
    Route::post('/rounds/{round}/reveal', [RoundController::class, 'reveal'])->name('rounds.reveal');
    Route::post('/rounds/{round}/voting', [RoundController::class, 'voting'])->name('rounds.voting');
    Route::post('/rounds/{round}/guesses', [RoundController::class, 'guess'])->name('rounds.guess');
    Route::post('/rounds/{round}/cards', [CardController::class, 'play'])->name('rounds.cards.play');
    Route::post('/rounds/{round}/cards/back', [CardController::class, 'takeBack'])->name('rounds.cards.back');
    Route::post('/rounds/{round}/cards/choose', [CardController::class, 'choose'])->name('rounds.cards.choose');
    Route::post('/rounds/{round}/second', [CardController::class, 'secondGuess'])->name('rounds.second');
    Route::post('/rounds/{round}/absent', [RoundController::class, 'absent'])->name('rounds.absent');
});

require __DIR__.'/settings.php';

// People type the code straight after the domain: spy.punk.systems/nd3n opens room ND3N.
Route::get('/{key}', fn (string $key) => redirect('/rooms/'.strtoupper($key)))->where('key', '[A-Za-z0-9]{4}')->name('rooms.short');
