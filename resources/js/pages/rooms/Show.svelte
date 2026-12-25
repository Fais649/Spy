<script lang="ts">
    import { onMount, onDestroy } from 'svelte';
    import { game } from '@/stores/GameStore.svelte';
    import { rtc } from '@/services/WebRTCService';
    import { ai, availableModels } from '@/services/AiEngine';

    let { room } = $props<{
        room: { id: number; name: string };
    }>();

    let questionInput = $state('');
    let answerInput = $state('');
    let editingName = $state(false);
    let nameInput = $state('');
    let joined = $state(false);

    function setDisplayName(name: string) {
        const trimmed = name.trim();
        if (!trimmed) return;
        localStorage.setItem('displayName', trimmed);
        document.cookie = `displayName=${encodeURIComponent(trimmed)}; path=/; max-age=31536000`;
        game.localPlayer.name = trimmed;
        editingName = false;
        if (!joined) {
            joined = true;
            game.initRoom(room.id, false);
            rtc.joinSignalingChannel(room.id);
            game.startModelLoad();
        }
    }

    function openNameEditor() {
        nameInput = game.localPlayer.name;
        editingName = true;
    }

    onMount(() => {
        const saved = localStorage.getItem('displayName');
        if (saved && saved.trim()) {
            nameInput = saved;
            setDisplayName(saved);
        } else {
            editingName = true;
            nameInput = '';
        }
    });

    onDestroy(() => {
        rtc.leaveRoom(room.id);
    });

    function wordCount(text: string): number {
        return text.trim() ? text.trim().split(/\s+/).length : 0;
    }

    function validWordCount(text: string): boolean {
        const n = wordCount(text);
        return n >= 5 && n <= 10;
    }

    function submitQuestion() {
        if (!validWordCount(questionInput)) return;
        game.submitQuestion(questionInput.trim());
        questionInput = '';
    }

    function submitAnswer() {
        if (!validWordCount(answerInput)) return;
        game.submitAnswer(answerInput.trim());
        answerInput = '';
    }

    function isAsker(): boolean {
        return game.localPlayer.id === game.askerId;
    }

    function isHost(): boolean {
        return game.localPlayer.isHost;
    }

    function getAskerName(): string {
        const asker = game.players.find((p) => p.id === game.askerId);
        return asker?.name ?? 'Unknown';
    }

    function getWinnerName(): string {
        const w = game.players.find((p) => p.id === game.winnerId);
        return w?.name ?? 'Unknown';
    }

    function isAnswerAi(a: { authorId: string }): boolean {
        return a.authorId === 'AI';
    }

    function modelLoading(): boolean {
        return !game.localPlayer.modelReady && game.modelLoadProgress < 1;
    }
</script>

{#if editingName}
    <div
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
    >
        <div class="w-full max-w-md rounded-lg bg-white dark:bg-black p-8 shadow-xl">
            <h2 class="mb-2 text-xl font-bold">
                {joined ? 'Edit Your Name' : 'Enter Your Name'}
            </h2>
            <p class="mb-4 text-sm text-gray-600">
                {joined
                    ? 'Your name will be updated for other players.'
                    : 'Choose a display name before joining the room.'}
            </p>
            <form
                class="flex flex-col gap-4"
                onsubmit={(e) => {
                    e.preventDefault();
                    setDisplayName(nameInput);
                }}
            >
                <input
                    type="text"
                    bind:value={nameInput}
                    placeholder="Your display name"
                    maxlength={24}
                    class="w-full rounded border px-4 py-3 text-lg focus:border-blue-500 focus:outline-none"
                />
                <button
                    type="submit"
                    disabled={!nameInput.trim()}
                    class="w-full rounded bg-blue-600 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                    {joined ? 'Save' : 'Join Room'}
                </button>
            </form>
        </div>
    </div>
{/if}

<!-- Model loading overlay -->
{#if joined && modelLoading() && game.phase === 'LOBBY'}
    <div
        class="fixed inset-0 z-40 flex items-center justify-center bg-black/60"
    >
        <div
            class="w-full max-w-md rounded-lg bg-white dark:bg-black p-8 text-center shadow-xl"
        >
            <h2 class="mb-2 text-xl font-bold">Loading AI Model</h2>
            <p class="mb-6 text-sm text-gray-600">
                The game AI is being loaded on your device.
                <br />This happens once, then stays cached.
            </p>
            <div class="mb-2 h-4 w-full overflow-hidden rounded-full bg-gray-200 dark:bg-black">
                <div
                    class="h-full rounded-full bg-blue-600 transition-all duration-300"
                    style="width: {Math.round(game.modelLoadProgress * 100)}%"
                ></div>
            </div>
            <p class="text-sm font-mono text-gray-500">
                {Math.round(game.modelLoadProgress * 100)}% &mdash; {game.modelLoadMessage}
            </p>
            {#if game.modelError}
                <div class="mt-4 rounded bg-red-50 p-3 text-sm text-red-700">
                    {game.modelError}
                    <button
                        class="ml-2 font-semibold underline"
                        onclick={() => game.startModelLoad()}>Retry</button
                    >
                </div>
            {/if}
        </div>
    </div>
{/if}

<div class="mx-auto max-w-4xl p-6">
    <header class="mb-6 flex items-center justify-between border-b pb-4">
        <div>
            <h1 class="text-2xl font-bold">{room.name}</h1>
            <p class="text-sm text-gray-500">
                Playing as
                <button
                    class="font-semibold text-blue-600 underline hover:text-blue-800"
                    onclick={openNameEditor}
                >
                    {game.localPlayer.name || 'set name'}
                </button>
                {#if game.roundNumber > 0}
                    &middot; Round {game.roundNumber}
                {/if}
            </p>
        </div>
        <div
            class="rounded-full bg-blue-100 px-4 py-1 text-sm font-semibold text-blue-800"
        >
            Phase: {game.phase}
        </div>
    </header>

    {#if game.phase === 'LOBBY'}
        <div class="rounded-lg border bg-white dark:bg-black p-6 shadow-sm">
            <h2 class="mb-4 text-lg font-semibold">
                Players ({game.players.length}/6)
            </h2>
            <ul class="mb-6 space-y-2">
                {#each game.players as p (p.id)}
                    <li
                        class="flex items-center justify-between rounded bg-white dark:bg-black p-3"
                    >
                        <span class="flex items-center gap-2 font-medium">
                            {p.name}
                            {p.id === game.localPlayer.id ? '(You)' : ''}
                            {#if !p.modelReady}
                                <span
                                    class="inline-block h-2 w-2 animate-pulse rounded-full bg-yellow-400"
                                    title="Loading AI model..."
                                ></span>
                            {:else}
                                <span
                                    class="inline-block h-2 w-2 rounded-full bg-green-500"
                                    title="AI model ready"
                                ></span>
                            {/if}
                        </span>
                        <div class="flex items-center space-x-2">
                            {#if p.isHost}
                                <span
                                    class="rounded bg-yellow-100 px-2 py-0.5 text-xs text-yellow-800"
                                    >Host</span
                                >
                            {/if}
                            <span class="text-sm text-gray-600"
                                >{p.score} pts</span
                            >
                        </div>
                    </li>
                {/each}
            </ul>

            <div class="mb-6">
                <label class="block mb-2 text-sm font-medium text-gray-400">AI Model</label>
                <select
                    class="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm text-black dark:border-gray-700 dark:bg-black dark:text-white"
                    value={ai.currentModelId}
                    onchange={(e) => {
                        const val = (e.target as HTMLSelectElement).value;
                        ai.switchModel(val);
                        game.startModelLoad();
                    }}
                >
                    {#each availableModels as m}
                        <option value={m.id}>{m.name} ({m.size})</option>
                    {/each}
                </select>
            </div>

            {#if game.localPlayer.isHost}
                {#if game.allPlayersReady}
                    <button
                        class="w-full rounded bg-green-600 py-3 font-semibold text-white hover:bg-green-700"
                        onclick={() => {
                            game.startNewRound();
                            rtc.broadcast('START_GAME', {});
                        }}
                    >
                        Start Game
                    </button>
                {:else}
                    <p class="text-center text-sm text-yellow-400">
                        Waiting for all players to load the AI model...
                    </p>
                {/if}
            {:else}
                <p class="text-center text-sm text-gray-500">
                    {#if game.allPlayersReady}
                        Waiting for host to start the game...
                    {:else}
                        Waiting for all players to load the AI model...
                    {/if}
                </p>
            {/if}
        </div>
    {:else if game.phase === 'QUESTION'}
        <div class="rounded-lg border bg-white dark:bg-black p-6 shadow-sm">
            {#if isAsker()}
                <h2 class="mb-2 text-lg font-semibold">Write a Question</h2>
                <p class="mb-1 text-sm text-gray-600">
                    Write a question for the other players and the AI to answer
                    (5–10 words).
                </p>
                <div class="relative mb-4">
                    <input
                        type="text"
                        bind:value={questionInput}
                        placeholder="e.g. What is the worst advice you could give?"
                        class="w-full rounded border px-4 py-3 text-lg focus:border-blue-500 focus:outline-none"
                    />
                    <span
                        class="absolute right-3 top-1/2 -translate-y-1/2 text-sm font-mono"
                        class:text-green-600={validWordCount(questionInput)}
                        class:text-red-500={!validWordCount(questionInput) &&
                            wordCount(questionInput) > 0}
                    >
                        {wordCount(questionInput)}/10
                    </span>
                </div>
                <button
                    class="w-full rounded bg-blue-600 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                    disabled={!validWordCount(questionInput)}
                    onclick={submitQuestion}
                >
                    Submit Question
                </button>
            {:else}
                <div class="py-12 text-center">
                    <p class="text-lg font-medium">
                        {getAskerName()} is writing a question...
                    </p>
                    <p class="mt-2 text-sm text-gray-500">
                        Answers and the AI will follow.
                    </p>
                </div>
            {/if}
        </div>
    {:else if game.phase === 'ANSWERING'}
        <div class="rounded-lg border bg-white dark:bg-black p-6 shadow-sm">
            <div class="mb-4 flex items-center justify-between border-b pb-3">
                <div>
                    <h2 class="text-xl font-bold">{game.currentQuestion}</h2>
                    <p class="text-sm text-gray-500">
                        — asked by {getAskerName()}
                    </p>
                </div>
                <span
                    class="font-mono text-lg font-bold"
                    class:text-red-600={game.roundTimer <= 10}
                    class:text-gray-700={game.roundTimer > 10}
                >
                    {game.roundTimer}s
                </span>
            </div>

            {#if isAsker()}
                <div class="py-12 text-center">
                    <p class="text-lg text-gray-600">
                        Players and the AI are writing answers...
                    </p>
                    <p class="mt-2 text-sm text-gray-400">
                        {game.answers.length} answer{game.answers.length !== 1
                            ? 's'
                            : ''} received
                    </p>
                </div>
            {:else if game.answers.some((a) => a.authorId === game.localPlayer.id)}
                <div class="py-12 text-center text-green-600">
                    <p class="text-lg font-semibold">Answer submitted!</p>
                    <p class="text-sm text-gray-500">
                        Waiting for others to finish...
                    </p>
                </div>
            {:else}
                <p class="mb-2 text-sm text-gray-600">
                    Your answer (5–10 words):
                </p>
                <div class="relative mb-4">
                    <input
                        type="text"
                        bind:value={answerInput}
                        placeholder="Type your answer..."
                        class="w-full rounded border px-4 py-3 text-lg focus:border-blue-500 focus:outline-none"
                    />
                    <span
                        class="absolute right-3 top-1/2 -translate-y-1/2 text-sm font-mono"
                        class:text-green-600={validWordCount(answerInput)}
                        class:text-red-500={!validWordCount(answerInput) &&
                            wordCount(answerInput) > 0}
                    >
                        {wordCount(answerInput)}/10
                    </span>
                </div>
                <button
                    class="w-full rounded bg-green-600 py-3 font-semibold text-white hover:bg-green-700 disabled:opacity-50"
                    disabled={!validWordCount(answerInput)}
                    onclick={submitAnswer}
                >
                    Submit Answer
                </button>
            {/if}
        </div>
    {:else if game.phase === 'REVEAL'}
        <div class="rounded-lg border bg-white dark:bg-black p-6 shadow-sm">
            <h2 class="mb-2 text-xl font-bold">Answers</h2>
            <p class="mb-6 text-sm text-gray-600">
                Question: <span class="font-semibold"
                    >{game.currentQuestion}</span
                >
            </p>
            <div class="space-y-3">
                {#each game.shuffledAnswers as answer (answer.id)}
                    <div
                        class="rounded-lg border bg-white dark:bg-black px-6 py-4 text-center text-lg"
                    >
                        {answer.text}
                    </div>
                {/each}
            </div>
            <p class="mt-6 text-center text-sm text-gray-400">
                {isAsker()
                    ? 'Get ready to guess...'
                    : "The asker will now guess which answer is the AI's..."}
            </p>
        </div>
    {:else if game.phase === 'GUESSING'}
        <div class="rounded-lg border bg-white dark:bg-black p-6 shadow-sm">
            <h2 class="mb-2 text-xl font-bold">
                {isAsker() ? 'Guess the AI Answer' : 'Waiting for the guess...'}
            </h2>
            <p class="mb-6 text-sm text-gray-600">
                Question: <span class="font-semibold"
                    >{game.currentQuestion}</span
                >
            </p>

            {#if isAsker()}
                <p class="mb-4 text-sm text-yellow-700 dark:text-yellow-400">
                    One of these answers was written by the AI. Pick which one
                    you think it is!
                </p>
                <div class="space-y-3">
                    {#each game.shuffledAnswers as answer (answer.id)}
                        <button
                            class="w-full rounded-lg border px-6 py-4 text-left text-lg transition hover:border-blue-500 hover:bg-blue-50 dark:hover:bg-blue-950"
                            onclick={() => game.guessAnswer(answer.id)}
                        >
                            {answer.text}
                        </button>
                    {/each}
                </div>
            {:else}
                <div class="space-y-3 opacity-60">
                    {#each game.shuffledAnswers as answer (answer.id)}
                        <div
                            class="rounded-lg border bg-white dark:bg-black px-6 py-4 text-center text-lg"
                        >
                            {answer.text}
                        </div>
                    {/each}
                </div>
                <p class="mt-6 text-center text-sm text-gray-500">
                    {getAskerName()} is deciding...
                </p>
            {/if}
        </div>
    {:else if game.phase === 'ROUND_RESULT'}
        <div class="rounded-lg border bg-white dark:bg-black p-6 shadow-sm">
            <h2 class="mb-4 text-xl font-bold">Round Result</h2>

            <div class="mb-6 space-y-3">
                {#each game.shuffledAnswers as answer (answer.id)}
                    <div
                        class="rounded-lg border px-6 py-4 text-center text-lg {isAnswerAi(answer)
                            ? 'border-green-500 bg-green-50 dark:bg-green-950'
                            : answer.id === game.chosenAnswerId
                              ? 'border-yellow-400 bg-yellow-50 dark:bg-yellow-950'
                              : 'border-gray-200 bg-gray-50 dark:border-gray-700 dark:bg-gray-900'}"
                    >
                        <div>{answer.text}</div>
                        <div
                            class="mt-1 text-xs font-semibold {isAnswerAi(answer)
                                ? 'text-green-700 dark:text-green-400'
                                : 'text-yellow-700 dark:text-yellow-400'}"
                        >
                            {isAnswerAi(answer) ? 'AI Answer' : ''}
                            {answer.id === game.chosenAnswerId &&
                            !isAnswerAi(answer)
                                ? 'Player Answer (chosen)'
                                : ''}
                        </div>
                    </div>
                {/each}
            </div>

            <div class="mb-6 rounded-lg bg-white dark:bg-black p-4 text-center">
                {#if game.guessResult === 'correct'}
                    <p class="text-lg font-bold text-green-700 dark:text-green-400">
                        Correct! {getAskerName()} spotted the AI!
                    </p>
                    <p class="text-sm text-gray-600">
                        {getAskerName()} gets +1 point.
                    </p>
                {:else if game.guessResult === 'wrong'}
                    <p class="text-lg font-bold text-red-700 dark:text-red-400">Wrong guess!</p>
                    <p class="text-sm text-gray-600">
                        {getWinnerName()} gets +1 point.
                    </p>
                {/if}
            </div>

            <div class="mb-6">
                <h3 class="mb-2 font-semibold">Scores</h3>
                <ul class="space-y-1">
                    {#each [...game.players].sort((a, b) => b.score - a.score) as p (p.id)}
                        <li
                            class="flex justify-between rounded px-3 py-2 {p.score >= 5
                                ? 'bg-yellow-100 dark:bg-yellow-950'
                                : 'bg-white dark:bg-black'}"
                        >
                            <span
                                >{p.name}
                                {p.id === game.localPlayer.id
                                    ? '(You)'
                                    : ''}</span
                            >
                            <span class="font-mono font-bold"
                                >{p.score} pts</span
                            >
                        </li>
                    {/each}
                </ul>
            </div>

            {#if game.localPlayer.isHost}
                <button
                    class="w-full rounded bg-blue-600 py-3 font-semibold text-white hover:bg-blue-700"
                    onclick={() => game.advanceAfterResult()}
                >
                    Next Round
                </button>
            {:else}
                <p class="text-center text-sm text-gray-500">
                    Waiting for host to continue...
                </p>
            {/if}
        </div>
    {:else if game.phase === 'GAME_OVER'}
        <div class="rounded-lg border bg-white dark:bg-black p-6 shadow-sm text-center">
            <h2 class="mb-2 text-3xl font-bold text-yellow-600">Game Over!</h2>
            <p class="mb-6 text-lg text-gray-600">
                {#each [...game.players].sort((a, b) => b.score - a.score) as p, i (p.id)}
                    {#if i === 0}
                        <span class="font-bold">{p.name}</span> wins with {p.score}
                        points!
                    {/if}
                {/each}
            </p>

            <h3 class="mb-3 text-left font-semibold">Final Scores</h3>
            <ul class="mb-6 space-y-2 text-left">
                {#each [...game.players].sort((a, b) => b.score - a.score) as p, i (p.id)}
                    <li
                        class="flex items-center justify-between rounded px-4 py-3 {i === 0
                            ? 'bg-yellow-100 dark:bg-yellow-950'
                            : 'bg-white dark:bg-black'}"
                    >
                        <span class="font-medium">
                            {#if i === 0}1st
                            {/if}
                            {#if i === 1}2nd
                            {/if}
                            {#if i === 2}3rd
                            {/if}
                            {p.name}
                        </span>
                        <span class="font-mono font-bold">{p.score} pts</span>
                    </li>
                {/each}
            </ul>

            {#if game.localPlayer.isHost}
                <button
                    class="w-full rounded bg-green-600 py-3 font-semibold text-white hover:bg-green-700"
                    onclick={() => game.newGame()}
                >
                    Play Again
                </button>
            {:else}
                <p class="text-sm text-gray-500">
                    Waiting for host to start a new game...
                </p>
            {/if}
        </div>
    {/if}
</div>
