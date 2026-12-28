<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// When the last place chose one of its two drawn cards: that long (up to a limit) it may write longer.
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('card_draws', fn (Blueprint $table) => $table->timestamp('chosen_at')->nullable());
    }

    public function down(): void
    {
        Schema::table('card_draws', fn (Blueprint $table) => $table->dropColumn('chosen_at'));
    }
};
