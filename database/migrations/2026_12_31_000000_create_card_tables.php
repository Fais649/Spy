<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Cards (a lobby switch, off by default). Only new tables and new columns with defaults: rounds and games from before
// have no cards and count exactly as they did. The numbers and rules live in config/cards.php.
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('rooms', function (Blueprint $table) {
            $table->boolean('cards')->default(false);              // the current game is played with cards
        });

        Schema::table('rounds', function (Blueprint $table) {
            $table->boolean('cards')->default(false);
            $table->unsignedSmallInteger('game_round')->nullable();   // 1, 2, ... within its game (energy); cards only
            $table->timestamp('second_ends_at')->nullable();       // the short window of Second guess, once everyone voted
            $table->json('card_effects')->nullable();              // what the cards did and the round's points, stored at the close
        });

        // One row per card a player ever held in a game. 'offered': drawn, the player has yet to choose.
        Schema::create('hand_cards', function (Blueprint $table) {
            $table->id();
            $table->foreignId('room_id')->constrained()->cascadeOnDelete();
            $table->unsignedInteger('game');
            $table->string('player_id', 40);
            $table->string('card', 16);
            $table->string('state', 8)->default('hand');           // hand / offered / played / gone
            $table->foreignId('drawn_round_id')->nullable()->constrained('rounds')->cascadeOnDelete();
            $table->json('look')->nullable();                      // Swap: the one answer looked at with this card this round
            $table->timestamps();
            $table->index(['room_id', 'game', 'player_id', 'state']);
        });

        // One draw per player and round, whatever is asked twice.
        Schema::create('card_draws', function (Blueprint $table) {
            $table->id();
            $table->foreignId('round_id')->constrained()->cascadeOnDelete();
            $table->string('player_id', 40);
            $table->boolean('last_place')->default(false);
            $table->timestamps();
            $table->unique(['round_id', 'player_id']);
        });

        Schema::create('card_plays', function (Blueprint $table) {
            $table->id();
            $table->foreignId('round_id')->constrained()->cascadeOnDelete();
            $table->foreignId('hand_card_id')->unique()->constrained()->cascadeOnDelete();   // a card is played once
            $table->string('player_id', 40);
            $table->string('card', 16);
            $table->string('target_id', 40)->nullable();
            $table->unsignedSmallInteger('cost');
            $table->foreignId('against_id')->nullable()->constrained('card_plays')->cascadeOnDelete();   // Shield/Mirror from the hand: the play it acted on
            $table->json('data')->nullable();                      // Peek: what it showed; Second guess: how it was used
            $table->timestamps();
            $table->index(['round_id', 'player_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('card_plays');
        Schema::dropIfExists('card_draws');
        Schema::dropIfExists('hand_cards');
        Schema::table('rounds', fn (Blueprint $table) => $table->dropColumn(['cards', 'game_round', 'second_ends_at', 'card_effects']));
        Schema::table('rooms', fn (Blueprint $table) => $table->dropColumn('cards'));
    }
};
