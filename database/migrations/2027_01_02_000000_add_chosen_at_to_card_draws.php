<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// When the last place chose one of its two drawn cards: that long (up to a limit) it may write longer.
// And when that player's page last asked for the round: nobody waits for a page that is gone.
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('card_draws', function (Blueprint $table) {
            $table->timestamp('chosen_at')->nullable();
            $table->timestamp('seen_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('card_draws', fn (Blueprint $table) => $table->dropColumn(['chosen_at', 'seen_at']));
    }
};
