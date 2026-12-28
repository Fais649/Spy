<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Who holds a place in a room. The two unique keys make the limit safe: of two people who join at the same moment,
// only one can get the last seat number, and nobody can hold two.
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('room_seats', function (Blueprint $table) {
            $table->id();
            $table->foreignId('room_id')->constrained()->cascadeOnDelete();
            $table->string('player_id', 40);
            $table->unsignedTinyInteger('seat');      // 1 up to spy.max_players
            $table->timestamp('seen_at');
            $table->unique(['room_id', 'seat']);
            $table->unique(['room_id', 'player_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('room_seats');
    }
};
