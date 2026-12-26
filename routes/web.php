<?php

use App\Http\Controllers\RoomController;
use App\Http\Controllers\RoundController;
use Illuminate\Support\Facades\Route;

Route::get('/', [RoomController::class, 'index'])->name('home');
Route::post('/rooms', [RoomController::class, 'store'])->middleware('throttle:rooms')->name('rooms.store');
Route::get('/rooms/{key}', [RoomController::class, 'show'])->name('rooms.show');

// A whole party often shares one address (home wifi): six players polling every few seconds fit easily.
Route::middleware('throttle:rounds')->group(function () {
    Route::get('/rooms/{room:code}/round', [RoundController::class, 'latest'])->name('rounds.latest');
    Route::post('/rooms/{room:code}/rounds', [RoundController::class, 'store'])->name('rounds.store');
    Route::get('/rounds/{round}', [RoundController::class, 'show'])->name('rounds.show');
    Route::post('/rounds/{round}/answers', [RoundController::class, 'answer'])->name('rounds.answer');
    Route::post('/rounds/{round}/voting', [RoundController::class, 'voting'])->name('rounds.voting');
    Route::post('/rounds/{round}/guesses', [RoundController::class, 'guess'])->name('rounds.guess');
    Route::post('/rounds/{round}/absent', [RoundController::class, 'absent'])->name('rounds.absent');
});

require __DIR__.'/settings.php';

// People type the code straight after the domain: spy.punk.systems/nd3n opens room ND3N.
Route::get('/{key}', [RoomController::class, 'show'])->where('key', '[A-Za-z0-9]{4}')->name('rooms.short');
