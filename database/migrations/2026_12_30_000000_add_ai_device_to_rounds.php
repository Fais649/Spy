<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// The one device that writes the AI's answer of a round (see Round::claimAi). Only new nullable columns: rounds from
// before have none of them.
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('rounds', function (Blueprint $table) {
            $table->json('players')->nullable();             // who was in the room when the round opened
            $table->string('ai_device', 40)->nullable();     // the player whose device writes the AI's answer
            $table->timestamp('ai_claimed_at')->nullable();
            $table->timestamp('ai_seen_at')->nullable();     // the last sign of life of that device
        });
    }

    public function down(): void
    {
        Schema::table('rounds', function (Blueprint $table) {
            $table->dropColumn(['players', 'ai_device', 'ai_claimed_at', 'ai_seen_at']);
        });
    }
};
