<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// The three letters a player goes by in a room. The unique key makes them safe the same way as the seat number: of two
// people who come in with the same letters at the same moment, only one gets them. Seats from before have none (null).
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('room_seats', function (Blueprint $table) {
            $table->char('letters', 3)->nullable();
            $table->unique(['room_id', 'letters']);
        });
    }

    public function down(): void
    {
        Schema::table('room_seats', function (Blueprint $table) {
            $table->dropUnique(['room_id', 'letters']);
            $table->dropColumn('letters');
        });
    }
};
