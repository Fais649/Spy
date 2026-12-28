<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // The players whose right guess gives more in this round (config cards.last_third_bonus), fixed when it opens.
        Schema::table('rounds', fn (Blueprint $table) => $table->json('boost')->nullable());
    }

    public function down(): void
    {
        Schema::table('rounds', fn (Blueprint $table) => $table->dropColumn('boost'));
    }
};
