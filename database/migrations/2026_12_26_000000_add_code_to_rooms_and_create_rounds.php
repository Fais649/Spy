<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Rooms get a 4-character join code (old rooms keep their slug and no code). Rounds, answers and guesses are kept
// on the server so that votes can stay hidden until a round closes and a player cannot pick their own answer.
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('rooms', function (Blueprint $table) {
            $table->string('code', 4)->nullable()->unique();
        });

        Schema::create('rounds', function (Blueprint $table) {
            $table->id();
            $table->foreignId('room_id')->constrained()->cascadeOnDelete();
            $table->string('asker_id');
            $table->text('question');
            $table->string('ruleset', 8);            // 'one' (only the asker guesses) or 'all' (everyone guesses)
            $table->boolean('fell_back')->default(false);
            $table->json('voters');                   // ids of the players still expected to guess
            $table->timestamp('vote_ends_at')->nullable();
            $table->timestamp('closed_at')->nullable();
            $table->timestamps();
        });

        Schema::create('answers', function (Blueprint $table) {
            $table->id();
            $table->foreignId('round_id')->constrained()->cascadeOnDelete();
            $table->string('author_id');              // a player id, or 'AI'
            $table->string('text', 200);
            $table->timestamps();
            $table->unique(['round_id', 'author_id']);
        });

        Schema::create('guesses', function (Blueprint $table) {
            $table->id();
            $table->foreignId('round_id')->constrained()->cascadeOnDelete();
            $table->string('voter_id');
            $table->foreignId('answer_id')->constrained()->cascadeOnDelete();
            $table->timestamps();
            $table->unique(['round_id', 'voter_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('guesses');
        Schema::dropIfExists('answers');
        Schema::dropIfExists('rounds');
        Schema::table('rooms', function (Blueprint $table) {
            $table->dropUnique(['code']);
            $table->dropColumn('code');
        });
    }
};
