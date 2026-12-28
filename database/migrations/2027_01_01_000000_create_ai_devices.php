<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// What every page says about running the AI, and which one device of the room has the job (see App\Game\AiDevices).
// Rooms from before have no rows and no chosen device.
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('ai_devices', function (Blueprint $table) {
            $table->id();
            $table->foreignId('room_id')->constrained()->cascadeOnDelete();
            $table->string('player_id', 40);
            $table->string('page', 40)->nullable();          // the one page of this player that counts
            $table->string('can', 10);                       // webgpu, wasm or none
            $table->string('state', 10)->default('idle');    // idle, loading, starting, ready or failed
            $table->string('model', 40);
            $table->unsignedTinyInteger('percent')->nullable();
            $table->unsignedInteger('seconds_left')->nullable();
            $table->unsignedBigInteger('bytes')->default(0); // how far the download is: no growth for long means stuck
            $table->timestamp('moved_at')->nullable();       // the last time the state or the bytes changed
            $table->timestamp('seen_at');
            $table->unique(['room_id', 'player_id']);
        });
        Schema::table('rooms', function (Blueprint $table) {
            $table->string('ai_device', 40)->nullable();     // the one player whose device runs the AI
            $table->string('ai_before', 40)->nullable();     // who had the job before, when it moved
            $table->string('ai_why', 10)->nullable();        // why it moved: gone or failed
            $table->string('ruleset', 10)->default('one');   // the mode the room plays: rooms from before keep theirs
            $table->unsignedInteger('ai_try')->default(0);   // goes up with every "Try again"
        });
    }

    public function down(): void
    {
        Schema::table('rooms', function (Blueprint $table) {
            $table->dropColumn(['ai_device', 'ai_before', 'ai_why', 'ruleset', 'ai_try']);
        });
        Schema::dropIfExists('ai_devices');
    }
};
