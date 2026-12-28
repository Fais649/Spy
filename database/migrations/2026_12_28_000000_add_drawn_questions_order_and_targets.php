<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Only new columns with defaults: existing rooms and rounds stay as they are.
// - rooms.game counts the games played in a room (rounds of one game add up to the totals), rooms.target is the
//   points to win of the current game, set by the host when a game starts.
// - rounds.game is the game a round belongs to; rounds.answer_order the answer ids in the order every device shows
//   them, shuffled once when the answers close (null for rounds from before, which fall back to id order).
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('rooms', function (Blueprint $table) {
            $table->unsignedInteger('game')->default(0);
            $table->unsignedTinyInteger('target')->default(5);
        });
        Schema::table('rounds', function (Blueprint $table) {
            $table->unsignedInteger('game')->default(0);
            $table->json('answer_order')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('rounds', function (Blueprint $table) {
            $table->dropColumn(['game', 'answer_order']);
        });
        Schema::table('rooms', function (Blueprint $table) {
            $table->dropColumn(['game', 'target']);
        });
    }
};
