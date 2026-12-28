<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Analytics: one row per finished round (how often the AI was caught, per question). Only new columns with defaults
// on rounds; existing data stays. No player names, no addresses, no answers of people in round_stats.
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('rounds', function (Blueprint $table) {
            $table->string('question_key', 12)->nullable();      // stored questions (Nobody asks): App\Game\Questions::key()
            $table->unsignedSmallInteger('players_count')->nullable();
            $table->string('ai_model', 40)->nullable();           // as the answering browser said (unchecked, cleaned)
            $table->string('ai_source', 8)->nullable();           // model / cut / stored (as the browser said)
            $table->boolean('test')->default(false);              // an agents' test game: set by the server (App\Game\TestMark)
        });

        Schema::create('round_stats', function (Blueprint $table) {
            $table->id();
            $table->foreignId('round_id')->unique()->constrained()->cascadeOnDelete();
            $table->string('question_key', 12)->nullable();      // stored questions
            $table->string('question', 200);                     // the text (typed ones are only known by it)
            $table->boolean('typed')->default(false);
            $table->string('mode', 8);                           // one / all / auto
            $table->boolean('word_limit')->default(false);
            $table->string('model', 40)->nullable();             // model id, 'stored answer', or null without an AI answer
            $table->unsignedSmallInteger('players');
            $table->unsignedSmallInteger('guesses');
            $table->unsignedSmallInteger('caught');               // guesses that picked the AI's answer
            $table->string('ai_answer', 200)->nullable();
            $table->unsignedSmallInteger('ai_words')->nullable();
            $table->boolean('cards_used')->default(false);       // for the cards (later): played with cards or not
            $table->json('cards')->nullable();                   // which cards were played (no player names)
            $table->boolean('test')->default(false);
            $table->timestamp('created_at')->nullable();
            $table->index(['test', 'question_key']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('round_stats');
        Schema::table('rounds', function (Blueprint $table) {
            $table->dropColumn(['question_key', 'players_count', 'ai_model', 'ai_source', 'test']);
        });
    }
};
