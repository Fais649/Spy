<script lang="ts">
    // A room: the matrix in the middle, the players' orbs around it, one panel under it per phase.
    import { onDestroy, onMount } from 'svelte';
    import { availableModels } from '@/services/AiEngine';
    import { rtc } from '@/services/WebRTCService';
    import Icon from '@/spy/Icon.svelte';
    import { lookFor } from '@/spy/look';
    import type { Matrix } from '@/spy/matrix';
    import Orb, { type OrbState } from '@/spy/Orb.svelte';
    import { SEAT_ANGLES, type SeatView } from '@/spy/seats';
    import Stage from '@/spy/Stage.svelte';
    import WordEntry from '@/spy/WordEntry.svelte';
    import {
        game,
        MIN_PLAYERS_ALL,
        WIN_SCORE,
        type Answer,
        type Player,
    } from '@/stores/GameStore.svelte';

    let {
        room,
        guest,
    }: {
        room: { id: number; code: string };
        guest: { id: string; sig: string };
    } = $props();

    let joined = $state(false);
    let nameInput = $state((localStorage.getItem('displayName') || '').trim());
    let matrix: Matrix | null = $state(null);
    let question = $state('');
    let answer = $state('');
    let selected = $state<number | null>(null);
    let showScores = $state(false);
    let copied = $state(false);
    let now = $state(Date.now());
    let seatMap = $state<Record<string, number>>({});

    const me = $derived(game.localPlayer);
    const nameOf = (id: string | null | undefined, you = 'You') =>
        id === me.id
            ? you
            : ((
                  game.players.find((p) => p.id === id) ??
                  game.departed.find((p) => p.id === id)
              )?.name ?? 'Someone');
    const asker = $derived(
        game.players.find((p) => p.id === game.askerId) ??
            game.departed.find((p) => p.id === game.askerId) ??
            null,
    );
    const look = (id: string) => lookFor(id, game.palettes[id]);
    const answered = (id: string) => game.hasAnswered(id);
    const isTyping = (id: string) => now - (game.typing[id] ?? 0) < 2200;
    const myAnswer = $derived(
        game.answers.find((a) => a.authorId === me.id) ??
            (game.serverAnswered.includes(me.id)
                ? { id: 0, text: 'Your answer is in.', authorId: me.id }
                : null),
    );
    const hostName = $derived(
        game.players.find((p) => p.isHost)?.name ?? 'The host',
    );
    const others = $derived(game.players.filter((p) => p.id !== game.askerId));
    const result = $derived(game.result);
    const found = $derived((result?.found ?? 0) > 0);
    const maxScore = $derived(Math.max(0, ...game.players.map((p) => p.score)));
    const winner = $derived(
        [...game.players].sort((a, b) => b.score - a.score)[0] ?? null,
    );
    let startTried = $state(false);
    let tapHint = $state('');
    let tapHintTimer: ReturnType<typeof setTimeout> | undefined;
    function flashHint(text: string) {
        tapHint = text;
        clearTimeout(tapHintTimer);
        tapHintTimer = setTimeout(() => (tapHint = ''), 4000);
    }
    const names = (list: Player[]) => {
        const n = list.map((p) => (p.id === me.id ? 'you' : p.name));
        return n.length <= 1
            ? (n[0] ?? '')
            : `${n.slice(0, -1).join(', ')} and ${n.at(-1)}`;
    };
    /** What the lobby waits for, in words with names. */
    const lobbyWait = $derived.by(() => {
        if (game.players.length < 2)
            return 'waiting for a second player: share the code';
        if (game.someoneHasModel) return '';
        if (game.needsComputer) return 'someone needs to join from a computer';
        const loading = game.loadingPlayers;
        if (loading.length)
            return `waiting for the AI to load on ${names(loading)}`;
        return 'no device here could load the AI: someone needs to join from a computer';
    });
    const lobbyLine = $derived.by(() => {
        const away = game.players.filter((p) => p.away);
        const awayNote = away.length
            ? ` ${names(away)} ${away.length === 1 ? 'is' : 'are'} away.`
            : '';
        if (game.players.length < 2) return 'Share the code to invite players.';
        if (!me.isHost) {
            const host = game.players.find((p) => p.isHost);
            return (
                (lobbyWait
                    ? `${lobbyWait[0].toUpperCase()}${lobbyWait.slice(1)}. `
                    : '') +
                `${host ? host.name : 'The host'} starts.` +
                awayNote
            );
        }
        return (
            (lobbyWait
                ? `${lobbyWait[0].toUpperCase()}${lobbyWait.slice(1)}.`
                : 'Start when you like.') + awayNote
        );
    });
    const readyCount = $derived(
        game.players.filter((p) => p.modelReady || p.modelFailed).length,
    );
    const canAll = $derived(game.players.length >= MIN_PLAYERS_ALL);
    const ordered = $derived.by(() => {
        // The order this phone shows the answers in, with the server's authors once the round is closed.
        const list = game.shuffledAnswers.length
            ? game.shuffledAnswers
            : game.answers;
        if (!result) return list.map((a) => ({ ...a }));
        const byId = new Map(result.answers.map((a) => [a.id, a]));
        const known = list
            .filter((a) => byId.has(a.id))
            .map((a) => ({
                id: a.id,
                text: byId.get(a.id)!.text,
                authorId: byId.get(a.id)!.author_id,
            }));
        const rest = result.answers
            .filter((a) => !list.some((x) => x.id === a.id))
            .map((a) => ({ id: a.id, text: a.text, authorId: a.author_id }));
        return [...known, ...rest];
    });
    const askerGuess = $derived(
        result?.guesses.find((g) => g.voter_id === game.askerId)?.answer_id ??
            null,
    );
    const scorerOne = $derived.by(() => {
        if (!result || result.ruleset !== 'one' || askerGuess === null)
            return null;
        const a = result.answers.find((x) => x.id === askerGuess);
        return a ? (a.author_id === 'AI' ? game.askerId : a.author_id) : null;
    });

    // Seats stay with a player for the whole game: you at the bottom, the others where they first sat.
    $effect(() => {
        const ids = [...game.players, ...game.departed].map((p) => p.id);
        const map = { ...seatMap };
        let changed = false;
        for (const id of ids) {
            if (map[id] !== undefined) continue;
            const used = Object.values(map);
            const seat =
                id === me.id
                    ? 0
                    : [1, 2, 3, 4, 5].find((s) => !used.includes(s));
            if (seat !== undefined) {
                map[id] = seat;
                changed = true;
            }
        }
        for (const id of Object.keys(map)) {
            if (!ids.includes(id)) {
                delete map[id];
                changed = true;
            }
        }
        if (changed) seatMap = map;
    });
    const angleOf = (id?: string) => SEAT_ANGLES[(id && seatMap[id]) || 0];

    function orbState(p: Player): OrbState {
        if (p.away && game.phase !== 'GAME_OVER') return 'out';
        switch (game.phase) {
            case 'LOBBY':
                if (
                    (p.modelFailed && !p.noModel) ||
                    (p.id === me.id && game.modelError)
                )
                    return 'error';
                return p.modelReady ? 'idle' : 'loading';
            case 'QUESTION':
                return p.id === game.askerId && isTyping(p.id)
                    ? 'typing'
                    : 'idle';
            case 'ANSWERING':
                if (answered(p.id)) return 'done';
                return isTyping(p.id) ? 'typing' : 'idle';
            case 'GUESSING':
                if (game.roundRuleset === 'one')
                    return p.id === game.askerId ? 'thinking' : 'idle';
                return game.voted.includes(p.id) ? 'done' : 'idle';
            case 'ROUND_RESULT':
                if (showScores)
                    return p.score === maxScore && maxScore > 0
                        ? 'chosen'
                        : 'idle';
                return (result?.points[p.id] ?? 0) > 0 ? 'chosen' : 'idle';
            default:
                return 'idle';
        }
    }
    const seats = $derived.by(() => {
        const list: (SeatView | null)[] = Array.from(
            { length: 6 },
            (_, i) =>
                ({
                    key: `e${i}`,
                    state: 'empty',
                    label: 'free seat',
                }) as SeatView,
        );
        if (!joined) {
            const l = lookFor(nameInput || '?', undefined);
            list[0] = {
                key: 'me',
                colors: l.colors,
                seed: l.seed,
                state: 'idle',
                label: 'your orb',
                center: true,
            };
            return list;
        }
        for (const p of game.players) {
            const i = seatMap[p.id];
            if (i === undefined) continue;
            const l = look(p.id);
            const pts = result?.points[p.id] ?? 0;
            let score = '';
            if (game.phase === 'ROUND_RESULT')
                score = showScores ? String(p.score) : pts ? `+${pts}` : '';
            if (game.phase === 'GAME_OVER')
                score = p.id === winner?.id ? '' : String(p.score);
            const st = orbState(p);
            list[i] = {
                key: p.id,
                name: p.name,
                colors: l.colors,
                seed: l.seed,
                state: st,
                progress:
                    game.phase === 'LOBBY' && !p.modelReady && !p.modelFailed
                        ? p.id === me.id
                            ? game.modelLoadProgress
                            : 0
                        : null,
                badge:
                    game.phase !== 'LOBBY' &&
                    game.phase !== 'GAME_OVER' &&
                    p.id === game.askerId &&
                    game.roundNumber > 0
                        ? 'eye'
                        : null,
                score,
                center: game.phase === 'GAME_OVER' && p.id === winner?.id,
                label: `${p.name}${p.id === me.id ? ' (you)' : ''}${p.id === game.askerId && game.phase !== 'LOBBY' ? ', asks' : ''}${st === 'done' ? ', done' : ''}${st === 'loading' ? ', downloading the AI' : ''}${p.away ? ', away' : ''}${st === 'error' ? ', the AI could not load here' : ''}${showScores || game.phase === 'GAME_OVER' ? `, ${p.score} ${p.score === 1 ? 'point' : 'points'}` : ''}`,
            };
        }
        for (const p of game.departed) {
            const i = seatMap[p.id];
            if (i === undefined || game.players.some((q) => q.id === p.id))
                continue;
            list[i] = {
                key: p.id,
                name: p.name,
                state: 'out',
                label: `${p.name} left`,
            };
        }
        return list;
    });
    const stageSize = $derived.by(() => {
        if (
            !joined ||
            game.phase === 'LOBBY' ||
            game.phase === 'GAME_OVER' ||
            (game.phase === 'ROUND_RESULT' && showScores)
        )
            return '' as const;
        if (game.phase === 'QUESTION' || game.phase === 'ANSWERING')
            return 'mid' as const;
        return 'small' as const;
    });

    // ---------- the matrix follows the game ----------
    const matrixKey = $derived.by(() => {
        if (!joined) return 'scan';
        if (game.phase === 'ROUND_RESULT')
            return showScores ? 'scores' : found ? 'lock' : 'away';
        return game.phase;
    });
    $effect(() => {
        const m = matrix;
        if (!m) return;
        switch (matrixKey) {
            case 'scan':
                m.show('scan');
                break;
            case 'LOBBY':
                m.show('text', { text: room.code, ring: 0 });
                break;
            case 'QUESTION':
                m.show('text', { text: '?', breathe: true });
                break;
            case 'ANSWERING':
                m.show('timer', {
                    text: String(game.roundTimer),
                    frac: game.roundTimer / 60,
                });
                break;
            case 'REVEAL':
            case 'GUESSING':
                m.show('eye', { open: 1 });
                break;
            case 'lock':
                m.show('lock');
                m.flash();
                break;
            case 'away':
                m.show('eye', { open: 1 });
                m.gaze(innerWidth, 0);
                m.scatter(true);
                setTimeout(() => m.scatter(false), 1400);
                break;
            case 'scores':
                m.gaze(null);
                m.show('text', {
                    text: String(maxScore),
                    ring: maxScore / WIN_SCORE,
                });
                break;
            case 'GAME_OVER':
                m.show('text', { text: ' ', ring: 1 });
                m.flash();
                break;
        }
    });
    $effect(() => {
        if (matrixKey === 'LOBBY') matrix?.set({ ring: readyCount / 6 });
    });
    $effect(() => {
        if (matrixKey === 'ANSWERING')
            matrix?.set({
                text: String(game.roundTimer),
                frac: game.roundTimer / 60,
            });
    });
    $effect(() => {
        if (
            matrixKey === 'GUESSING' &&
            game.roundRuleset === 'all' &&
            game.voteSecondsLeft !== null
        )
            matrix?.set({
                clock: game.voteSecondsLeft / game.voteSecondsTotal,
            });
    });
    $effect(() => {
        if (game.phase !== 'ROUND_RESULT') showScores = false;
        if (game.phase !== 'GUESSING') selected = null;
        if (game.phase === 'QUESTION') {
            question = '';
            answer = '';
        }
    });
    function lookAt(e: Event) {
        const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
        matrix?.gaze(r.left + r.width / 2, r.top + r.height / 2);
    }

    // ---------- joining and leaving ----------
    function enter() {
        const name = nameInput.trim().slice(0, 16);
        if (!name) return;
        localStorage.setItem('displayName', name);
        document.cookie = `displayName=${encodeURIComponent(name)}; path=/; max-age=31536000`;
        game.localPlayer.name = name;
        game.initRoom(room, tabGuest());
        rtc.joinSignalingChannel(room.id);
        joined = true;
    }
    /** The same guest id for this tab and room across reloads and tab restarts, so a player comes back as themselves. */
    function tabGuest(): { id: string; sig: string } {
        const key = `spyGuest:${room.code}`;
        try {
            const kept = JSON.parse(sessionStorage.getItem(key) || 'null');
            if (kept?.id && kept?.sig) return kept;
            sessionStorage.setItem(key, JSON.stringify(guest));
        } catch {
            /* no storage: a new guest each time */
        }
        return guest;
    }
    function leave() {
        try {
            sessionStorage.removeItem(`spyGuest:${room.code}`);
        } catch {
            /* ignore */
        }
        window.location.href = '/';
    }
    async function share() {
        const url = `${location.origin}/rooms/${room.code}`;
        try {
            if (navigator.share && matchMedia('(pointer: coarse)').matches)
                await navigator.share({ title: 'Spy', url });
            else await navigator.clipboard.writeText(url);
            copied = true;
            matrix?.flash();
            setTimeout(() => (copied = false), 1500);
        } catch {
            /* closed the share sheet */
        }
    }

    let off: (() => void) | undefined;
    let clock: ReturnType<typeof setInterval>;
    onMount(() => {
        document.title = `Spy · ${room.code}`;
        if (nameInput) enter();
        off = game.on((e) => {
            const m = matrix;
            if (!m) return;
            if (e.type === 'joined') m.pulseAngle(angleOf(e.playerId), 1);
            if (e.type === 'typing') m.pulseAngle(angleOf(e.playerId), 0.3);
            if (e.type === 'answered' || e.type === 'guessed')
                m.pulseAngle(angleOf(e.playerId), 1);
            if (e.type === 'left') m.pulse(0, 0, 1);
            if (e.type === 'timeup') m.flash();
        });
        clock = setInterval(() => (now = Date.now()), 500);
    });
    onDestroy(() => {
        off?.();
        clearInterval(clock);
        if (joined) rtc.leaveRoom(room.id);
    });

    const status = $derived.by(() => {
        if (!joined) return 'Type your name.';
        switch (game.phase) {
            case 'LOBBY':
                return `Room ${room.code.split('').join(' ')}. ${readyCount} of ${game.players.length} ready.`;
            case 'QUESTION':
                return game.isAsker
                    ? 'You ask. Write a question of 5 to 10 words.'
                    : `${asker?.name ?? 'Someone'} asks a question.`;
            case 'ANSWERING':
                return game.roundTimer === 10
                    ? '10 seconds left'
                    : `Question: ${game.currentQuestion}`;
            case 'REVEAL':
                return 'One of these answers is the AI.';
            case 'GUESSING':
                return game.iGuess
                    ? 'Which answer is the AI? Pick one, then press the eye.'
                    : `${asker?.name ?? 'The asker'} is choosing.`;
            case 'ROUND_RESULT':
                return found ? 'Found.' : 'Got away.';
            case 'GAME_OVER':
                return `${winner?.name ?? ''} wins.`;
        }
        return '';
    });
</script>

{#snippet answerPills(interactive: boolean)}
    <ul class="answers">
        {#each ordered as a, i (a.id)}
            {@const own = a.authorId === me.id}
            <li style="display:contents">
                {#if interactive}
                    <button
                        class="ans"
                        class:own
                        style="animation:none"
                        aria-pressed={(game.myGuess ?? selected) === a.id}
                        aria-label={own ? `${a.text} (your answer)` : a.text}
                        disabled={!game.canPick(a) && game.myGuess !== a.id}
                        onclick={(e) => {
                            selected = a.id;
                            lookAt(e);
                            matrix?.set({ pupil: 0.16 });
                        }}>{a.text}</button
                    >
                {:else}
                    <span
                        class="ans"
                        class:mine={own}
                        style="animation-delay:{i * 0.22}s">{a.text}</span
                    >
                {/if}
            </li>
        {/each}
    </ul>
{/snippet}

{#snippet countDots(ids: string[], done: string[])}
    <div
        class="count"
        role="img"
        aria-label="{done.filter((d) => ids.includes(d))
            .length} of {ids.length} done"
    >
        {#each ids as id (id)}<i class:on={done.includes(id)}></i>{/each}
    </div>
{/snippet}

<main class="col">
    <Stage
        {seats}
        size={stageSize}
        scored={game.phase === 'ROUND_RESULT'}
        bind:matrix
    />
    <div class="panel">
        {#if !joined}
            <p class="line">Your name</p>
            <label class="field" style="max-width:300px">
                <input
                    maxlength="16"
                    placeholder="name"
                    aria-label="Your name"
                    autocomplete="nickname"
                    bind:value={nameInput}
                    oninput={() => matrix?.pulse(0, 0, 0.5)}
                    onkeydown={(e) => e.key === 'Enter' && enter()}
                />
                <button
                    class="circ s solid"
                    class:wait={!nameInput.trim()}
                    type="button"
                    aria-label="Enter the room"
                    title="Enter the room"
                    aria-disabled={!nameInput.trim()}
                    onclick={() =>
                        nameInput.trim()
                            ? enter()
                            : flashHint('Type your name first.')}
                    ><Icon name="arrow" /></button
                >
            </label>
        {:else if game.catchingUp}
            <p class="line" role="status">Joining the room…</p>
        {:else if game.phase === 'LOBBY'}
            <button
                class="pill codepill"
                type="button"
                onclick={share}
                aria-label="Share invite link for room {room.code
                    .split('')
                    .join(' ')}"
                title="Share invite link"
            >
                <Icon name={copied ? 'check' : 'share'} />{room.code}
            </button>
            <div class="grp">
                <div
                    class="seg"
                    role="group"
                    aria-label="AI model, chosen by the host"
                    aria-disabled={!me.isHost}
                >
                    {#each availableModels as m, i (m.id)}
                        <button
                            type="button"
                            aria-pressed={game.settings.model === m.id}
                            aria-label="{i === 0
                                ? 'Small'
                                : 'Large'} AI model, {m.name}, {m.size} download"
                            title={m.name}
                            class:off={!me.isHost}
                            aria-disabled={!me.isHost}
                            onclick={() =>
                                me.isHost
                                    ? game.setModel(m.id)
                                    : flashHint(
                                          `${hostName} picks the AI model.`,
                                      )}
                            ><Icon dots={i === 0 ? 2 : 3} /><span class="mb"
                                >{m.size.replace(' MB', '')}</span
                            >MB</button
                        >
                    {/each}
                </div>
                <div
                    class="seg"
                    role="group"
                    aria-label="Who guesses, chosen by the host"
                    aria-disabled={!me.isHost}
                >
                    <button
                        type="button"
                        aria-pressed={game.settings.ruleset === 'one'}
                        aria-label="One guesses: the asker picks the AI's answer"
                        title="One guesses"
                        class:off={!me.isHost}
                        aria-disabled={!me.isHost}
                        onclick={() =>
                            me.isHost
                                ? game.setRuleset('one')
                                : flashHint(`${hostName} picks who guesses.`)}
                        ><Icon name="eye" /></button
                    >
                    <button
                        type="button"
                        aria-pressed={game.settings.ruleset === 'all'}
                        aria-label="Everyone guesses: all players pick the AI's answer{canAll
                            ? ''
                            : ', needs 3 players'}"
                        title="Everyone guesses"
                        class:off={!me.isHost || !canAll}
                        aria-disabled={!me.isHost || !canAll}
                        onclick={() =>
                            !me.isHost
                                ? flashHint(`${hostName} picks who guesses.`)
                                : !canAll
                                  ? flashHint(
                                        'Everyone guesses needs 3 players.',
                                    )
                                  : game.setRuleset('all')}
                        ><Icon name="eyes" /></button
                    >
                </div>
                <p class="note">
                    {#if game.settings.ruleset === 'all' && !canAll}Everyone
                        guesses needs 3 players.
                    {:else if game.settings.ruleset === 'all'}Everyone picks the
                        AI's answer.
                    {:else}The asker picks the AI's answer.{/if}
                </p>
            </div>
            {#if game.modelError}<p class="err" role="alert">
                    The AI could not load on this device. You can still play:
                    another player's device writes its answer.
                </p>{/if}
            {#if game.needsComputer}<p class="err" role="status">
                    Someone needs to join from a computer. The AI runs on a
                    computer; phones and tablets play without it.
                </p>
            {:else if me.isHost && game.players.length >= 2 && game.allPlayersReady && !game.someoneHasModel}<p
                    class="err"
                >
                    No device here could load the AI. Try again, or pick the
                    small model.
                </p>{/if}
            {#if me.noModel && !game.needsComputer}<p class="note">
                    This device plays without downloading the AI: a computer in
                    the room writes its answer.
                </p>{/if}
            <div class="row">
                <button
                    class="circ s"
                    type="button"
                    aria-label="Leave room"
                    title="Leave room"
                    onclick={leave}><Icon name="leave" /></button
                >
                {#if me.isHost}
                    {@const ok =
                        game.someoneHasModel && game.players.length >= 2}
                    <button
                        class="circ l solid"
                        class:wait={!ok}
                        type="button"
                        aria-disabled={!ok}
                        aria-label={ok
                            ? 'Start the round'
                            : `Start the round (${lobbyWait})`}
                        title="Start the round"
                        onclick={() =>
                            ok ? game.startGame() : (startTried = true)}
                    >
                        <Icon name="play" />
                        <svg
                            class="wait"
                            viewBox="0 0 100 100"
                            aria-hidden="true"
                            ><circle
                                cx="50"
                                cy="50"
                                r="49"
                                pathLength="100"
                                stroke-dasharray="100"
                                stroke-dashoffset={100 -
                                    (readyCount /
                                        Math.max(game.players.length, 2)) *
                                        100}
                            /></svg
                        >
                    </button>
                {:else}
                    <span
                        class="circ l"
                        role="img"
                        aria-label="Waiting for the host to start"
                        title="Waiting for the host"><Icon name="wait" /></span
                    >
                {/if}
                {#if game.modelError}
                    <button
                        class="circ s"
                        type="button"
                        aria-label="Try the AI download again"
                        title="Try again"
                        onclick={() => game.startModelLoad()}
                        ><Icon name="retry" /></button
                    >
                {:else}
                    <span style="width:44px" aria-hidden="true"></span>
                {/if}
            </div>
            {#if game.reloadPlayers.length}<p class="err" role="status">
                    Ask {names(game.reloadPlayers)} to reload the page: {game
                        .reloadPlayers.length === 1
                        ? 'their page is'
                        : 'their pages are'} out of date.
                </p>{/if}
            <p
                class="line"
                class:hint={startTried &&
                    !(game.someoneHasModel && game.players.length >= 2)}
                role={startTried ? 'alert' : undefined}
            >
                {lobbyLine}
            </p>
        {:else if game.phase === 'QUESTION'}
            {#if game.isAsker}
                <p class="line">Ask the room.</p>
                <WordEntry
                    placeholder="Your question, 5 to 10 words"
                    label="Send question"
                    bind:value={question}
                    ontype={() => game.sendTyping()}
                    onsend={(t) => game.submitQuestion(t)}
                />
            {:else}
                <p class="line">{asker?.name ?? 'Someone'} asks a question.</p>
            {/if}
            {#if game.settings.ruleset === 'all' && !canAll}<p class="note">
                    Two players: only the asker guesses this round.
                </p>{/if}
        {:else if game.phase === 'ANSWERING'}
            <p class="q">{game.currentQuestion}</p>
            {#if game.isAsker}
                <p class="line">Everyone answers. So does the AI.</p>
                {@render countDots(
                    others.map((p) => p.id),
                    [
                        ...game.answers.map((a) => a.authorId),
                        ...game.serverAnswered,
                    ],
                )}
            {:else if myAnswer}
                <p class="quote">{myAnswer.text}</p>
                {@render countDots(
                    others.map((p) => p.id),
                    [
                        ...game.answers.map((a) => a.authorId),
                        ...game.serverAnswered,
                    ],
                )}
            {:else}
                <WordEntry
                    placeholder="Your answer, 5 to 10 words"
                    label="Send answer"
                    bind:value={answer}
                    ontype={() => game.sendTyping()}
                    onsend={(t) => game.submitAnswer(t)}
                />
            {/if}
            {#if game.fellBack}<p class="note">
                    Two players: only the asker guesses this round.
                </p>{/if}
        {:else if game.phase === 'REVEAL'}
            <p class="line">One of these is the AI.</p>
            {@render answerPills(false)}
        {:else if game.phase === 'GUESSING'}
            {#if game.iGuess}
                <p class="line">
                    {game.myGuess !== null
                        ? 'Waiting for the others.'
                        : 'Which one is the AI?'}
                </p>
                {@render answerPills(true)}
                {#if game.myGuess === null}
                    <button
                        class="circ l solid"
                        class:wait={selected === null}
                        type="button"
                        aria-label="This one is the AI"
                        title="This one is the AI"
                        aria-disabled={selected === null}
                        onclick={() =>
                            selected !== null
                                ? game.guess(selected)
                                : flashHint(
                                      'Tap the answer you think is the AI first.',
                                  )}><Icon name="eye" /></button
                    >
                {/if}
                {#if game.roundRuleset === 'all'}{@render countDots(
                        game.voters.length
                            ? game.voters
                            : game.players.map((p) => p.id),
                        game.voted,
                    )}{/if}
            {:else}
                <p class="line">{asker?.name ?? 'The asker'} is choosing.</p>
                {@render answerPills(false)}
            {/if}
        {:else if game.phase === 'ROUND_RESULT' && result && !showScores}
            <div class="grp">
                <h2>{found ? 'Found.' : 'Got away.'}</h2>
                <p class="line">
                    {#if result.ruleset === 'all'}
                        {result.found} of {result.voters.length} found the AI.
                    {:else if askerGuess === null}
                        No guess this round.
                    {:else if found}
                        {game.askerId === me.id
                            ? 'You'
                            : (asker?.name ?? 'The asker')} found the AI.
                    {:else}
                        {nameOf(game.askerId)} picked {nameOf(
                            scorerOne,
                            'you',
                        )}. {scorerOne === me.id
                            ? 'You score'
                            : `${nameOf(scorerOne)} scores`}.
                    {/if}
                </p>
            </div>
            <ul class="answers">
                {#each ordered as a (a.id)}
                    {@const isAi = a.authorId === 'AI'}
                    {@const picked =
                        result.ruleset === 'one' && a.id === askerGuess}
                    {@const voters =
                        result.ruleset === 'all'
                            ? result.guesses
                                  .filter((g) => g.answer_id === a.id)
                                  .map((g) => g.voter_id)
                            : []}
                    {@const author =
                        game.players.find((p) => p.id === a.authorId) ??
                        game.departed.find((p) => p.id === a.authorId)}
                    <li
                        class="ans"
                        class:ai={isAi}
                        class:picked
                        style="animation:none"
                    >
                        <span class="who">
                            {#if isAi}<Orb ai dark label="the AI" />{:else}<Orb
                                    colors={look(a.authorId).colors}
                                    seed={look(a.authorId).seed}
                                    label={author?.name ?? 'a player who left'}
                                />{/if}
                        </span>
                        <span>{a.text}</span>
                        {#if picked && !isAi}<span
                                class="plus"
                                aria-label="plus one">+1</span
                            >{/if}
                        {#if voters.length}
                            <span class="votes">
                                {#each voters as v (v)}<Orb
                                        colors={look(v).colors}
                                        seed={look(v).seed}
                                        label="{nameOf(v)} picked this"
                                    />{/each}
                            </span>
                        {/if}
                    </li>
                {/each}
            </ul>
            <button
                class="circ solid"
                type="button"
                aria-label="Show scores"
                title="Show scores"
                onclick={() => (showScores = true)}
                ><Icon name="arrow" /></button
            >
        {:else if game.phase === 'ROUND_RESULT'}
            <p class="line">First to {WIN_SCORE} wins.</p>
            {#if me.isHost}
                <button
                    class="circ l solid"
                    class:wait={!game.someoneHasModel}
                    type="button"
                    aria-label="Next round"
                    title="Next round"
                    aria-disabled={!game.someoneHasModel}
                    onclick={() =>
                        game.someoneHasModel
                            ? game.advanceAfterResult()
                            : flashHint(
                                  'Someone needs to join from a computer: no device here has the AI any more.',
                              )}><Icon name="play" /></button
                >
            {:else}
                <span
                    class="circ l"
                    role="img"
                    aria-label="Waiting for the host"
                    title="Waiting for the host"><Icon name="wait" /></span
                >
            {/if}
        {:else if game.phase === 'GAME_OVER'}
            <h2>
                {winner?.id === me.id
                    ? 'You win.'
                    : `${winner?.name ?? ''} wins.`}
            </h2>
            <div class="row">
                <button
                    class="circ s"
                    type="button"
                    aria-label="Leave room"
                    title="Leave room"
                    onclick={leave}><Icon name="leave" /></button
                >
                {#if me.isHost}
                    <button
                        class="circ l solid"
                        type="button"
                        aria-label="Play again"
                        title="Play again"
                        onclick={() => game.newGame()}
                        ><Icon name="retry" /></button
                    >
                {:else}
                    <span
                        class="circ l"
                        role="img"
                        aria-label="Waiting for the host"
                        title="Waiting for the host"><Icon name="wait" /></span
                    >
                {/if}
                <span style="width:44px" aria-hidden="true"></span>
            </div>
        {/if}
        {#if game.modelError && game.phase !== 'LOBBY' && game.phase !== 'GAME_OVER'}<p
                class="note"
            >
                The AI could not load on this device; another player's device
                writes its answer.
            </p>{/if}
        {#if (game.phase === 'REVEAL' || game.phase === 'GUESSING') && game.answers.length > 0 && !game.hasAnswered('AI')}<p
                class="note"
            >
                No AI answer came this round: the device writing it dropped out.
            </p>{/if}
        {#if game.error}<p class="err" role="alert">{game.error}</p>{/if}
        {#if tapHint}<p class="hint" role="alert">{tapHint}</p>{/if}
    </div>
</main>
<div class="sr" aria-live="polite">{status}</div>
