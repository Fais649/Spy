<?php

use App\Http\Controllers\RoomController;
use App\Http\Controllers\RoundController;
use Illuminate\Support\Facades\Route;

Route::get('/', [RoomController::class, 'index'])->name('home');
Route::post('/rooms', [RoomController::class, 'store'])->middleware('throttle:20,1')->name('rooms.store');
Route::get('/rooms/{key}', [RoomController::class, 'show'])->name('rooms.show');

Route::middleware('throttle:240,1')->group(function () {
    Route::post('/rooms/{room:code}/rounds', [RoundController::class, 'store'])->name('rounds.store');
    Route::get('/rounds/{round}', [RoundController::class, 'show'])->name('rounds.show');
    Route::post('/rounds/{round}/answers', [RoundController::class, 'answer'])->name('rounds.answer');
    Route::post('/rounds/{round}/voting', [RoundController::class, 'voting'])->name('rounds.voting');
    Route::post('/rounds/{round}/guesses', [RoundController::class, 'guess'])->name('rounds.guess');
    Route::post('/rounds/{round}/absent', [RoundController::class, 'absent'])->name('rounds.absent');
});

require __DIR__.'/settings.php';
