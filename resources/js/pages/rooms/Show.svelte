<script lang="ts">
    // A room: the matrix in the middle, the players' orbs around it, one panel under it per phase.
    import { onDestroy, onMount } from 'svelte';
    import { availableModels } from '@/services/AiEngine';
    import { rtc } from '@/services/WebRTCService';
    import CardDraw from '@/spy/CardDraw.svelte';
    import CardHand from '@/spy/CardHand.svelte';
    import CardReveal from '@/spy/CardReveal.svelte';
    import { reasonText, type CardRules } from '@/spy/cards';
    import Gems from '@/spy/Gems.svelte';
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
        TARGETS,
        type Player,
    } from '@/stores/GameStore.svelte';

    let {
        room,
        guest,
        wordLimit = false,
        cardRules = null,
    }: {
        room: { id: number; code: string };
        guest: { id: string; sig: string };
        wordLimit?: boolean;
        cardRules?: CardRules | null;
    } = $props();
    // svelte-ignore state_referenced_locally
    game.wordLimit = wordLimit;
    // svelte-ignore state_referenced_locally
    game.cardRules = cardRules;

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

    /** The card whose player is being chosen; the page shows only that then. */
    let choosing = $state<number | null>(null);
    /** The round whose card steps I have been through. */
    let cardsSeen = $state<number | null>(null);
    let marked = $state<string[]>([]);
    let secondPick = $state<number | null>(null);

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
        game.myAnswerText
            ? { text: game.myAnswerText }
            : game.hasAnswered(me.id)
              ? { text: 'Your answer is in.' }
              : null,
    );
    const hostName = $derived(
        game.players.find((p) => p.isHost)?.name ?? 'The host',
    );
    const others = $derived(game.players.filter((p) => p.id !== game.askerId));
    const result = $derived(game.result);
    /** The card steps come first, then who wrote what. */
    const showCards = $derived(
        !!result?.cards?.plays.length &&
            cardsSeen !== result.round_id &&
            !!cardRules,
    );
    const secondNow = $derived(
        game.phase === 'GUESSING' && game.cards?.second?.yours
            ? game.cards.second
            : null,
    );
    const drawing = $derived(
        !!game.cards &&
            (!!game.cards.draw?.choose || game.drawSeen !== game.roundId),
    );
    const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
    const found = $derived((result?.found ?? 0) > 0);
    const maxScore = $derived(Math.max(0, ...game.players.map((p) => p.score)));
    /** The server names the winners; a shared win (same total at the target) has several. */
    const winnerIds = $derived(
        game.winners.length
            ? game.winners
            : [...game.players].sort((a, b) => b.score - a.score)[0]
              ? [[...game.players].sort((a, b) => b.score - a.score)[0].id]
              : [],
    );
    const winner = $derived(
        winnerIds.length === 1
            ? (game.players.find((p) => p.id === winnerIds[0]) ?? null)
            : null,
    );
    const winnersLine = $derived.by(() => {
        const ids = winnerIds;
        if (ids.length === 0) return '';
        const youWin = ids.includes(me.id);
        const others = ids.filter((id) => id !== me.id).map((id) => nameOf(id));
        const list = youWin ? ['You', ...others] : others;
        const text =
            list.length <= 1
                ? (list[0] ?? '')
                : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`;
        if (ids.length === 1) return `${text} ${youWin ? 'win' : 'wins'}.`;
        const pts =
            game.result?.totals?.[ids[0]] ??
            game.players.find((p) => p.id === ids[0])?.score ??
            game.target;
        return `${text} win together, ${pts} points each.`;
    });
    const modeNote = $derived.by(() => {
        if (game.settings.ruleset === 'all' && !canAll)
            return 'Everyone guesses needs 3 players.';
        if (game.settings.ruleset === 'all')
            return "Everyone picks the AI's answer.";
        if (game.settings.ruleset === 'auto')
            return "Nobody asks: a random question each round. Everyone answers and picks the AI's answer.";
        return "The asker picks the AI's answer.";
    });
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
    // The answers exactly as the server ordered them (the same on every device, after a reload too). Before the
    // result only my own is marked; with the result each has its author. Ids here are slots in that order.
    type Shown = {
        id: number;
        text: string;
        mine: boolean;
        authorId: string;
        answerId?: number;
    };
    const ordered = $derived.by((): Shown[] => {
        if (!result)
            return game.answers.map((a) => ({
                ...a,
                authorId: a.mine ? me.id : '',
            }));
        return result.answers.map((a, i) => ({
            id: a.slot ?? i,
            text: a.text,
            mine: a.author_id === me.id,
            authorId: a.author_id,
            answerId: a.id,
        }));
    });
    const askerGuess = $derived(
        result?.guesses.find((g) => g.voter_id === game.askerId)?.answer_id ??
            null,
    );

    /**
     * The reveal: every voter's orb gathers in the middle of the list, then flies to the right side of the answer
     * that voter picked. Only when the result came in live (not after a reload or a late join: those show the end
     * state at once), never with reduced motion. The end state is the plain layout.
     */
    function flyVotes(node: HTMLElement, live: boolean) {
        if (!live || matchMedia('(prefers-reduced-motion: reduce)').matches)
            return;
        requestAnimationFrame(() => {
            const box = node.getBoundingClientRect();
            const orbs = [
                ...node.querySelectorAll<HTMLElement>('.votes .vote'),
            ].sort((a, b) => Number(a.dataset.n) - Number(b.dataset.n));
            const n = orbs.length;
            const gather = 350,
                step = 170,
                flight = 750;
            const total = gather + Math.max(0, n - 1) * step + flight + 250;
            // While they fly, the orbs stay above every answer box (each .votes is its own layer); at rest nothing changes.
            node.classList.add('flying');
            const flights: Animation[] = [];
            orbs.forEach((el, i) => {
                const r = el.getBoundingClientRect();
                const spread = Math.min(26, (box.width - 40) / Math.max(n, 1));
                const cx =
                    box.left + box.width / 2 + (i - (n - 1) / 2) * spread;
                const cy = box.top + box.height / 2;
                const dx = cx - (r.left + r.width / 2),
                    dy = cy - (r.top + r.height / 2);
                const start = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(1.6)`;
                const leave = (gather + 250 + i * step) / total;
                const a = el.animate(
                    [
                        { transform: start, opacity: 0, offset: 0 },
                        {
                            transform: start,
                            opacity: 1,
                            offset: gather / total,
                        },
                        { transform: start, opacity: 1, offset: leave },
                        {
                            transform: 'translate(0, 0) scale(1)',
                            opacity: 1,
                            offset: Math.min(1, leave + flight / total),
                        },
                        { transform: 'translate(0, 0) scale(1)', opacity: 1 },
                    ],
                    { duration: total, easing: 'linear', fill: 'both' },
                );
                flights.push(a);
            });
            // Back to the resting layers once every orb has landed (or the animations were cancelled).
            Promise.allSettled(flights.map((a) => a.finished)).then(() =>
                node.classList.remove('flying'),
            );
        });
    }
    /** What the cards did to this answer, in one line above it. */
    function cardLine(author: string): string {
        const c = result?.cards;
        if (!c || author === 'AI') return '';
        const named = c.names[author] ?? author;
        const parts: string[] = [];
        if (named !== author)
            parts.push(
                `${nameOf(author)} wrote it, ${nameOf(named, 'your')}${named === me.id ? '' : "'s"} name on it (Swap)`,
            );
        if (c.disguised.includes(author)) parts.push('Disguise');
        else if (c.gagged.includes(author)) parts.push('Gag');
        if (c.framed[named])
            parts.push(`framed by ${nameOf(c.framed[named], 'you')}`);
        return parts.join(', ');
    }
    // The AI's device dropped out and nobody could take over: the round was played without an AI answer.
    const noAi = $derived(
        !!result && !result.answers.some((a) => a.author_id === 'AI'),
    );
    const scorerOne = $derived.by(() => {
        // One guesses only: who scores from the asker's pick.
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
            case 'REVEAL':
                return 'idle';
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
                if (showCards) return 'idle';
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
                score = showScores
                    ? String(p.score)
                    : pts && !showCards
                      ? signed(pts)
                      : '';
            if (game.phase === 'GAME_OVER')
                score = p.id === winner?.id ? '' : String(p.score);
            const wins = game.phase === 'GAME_OVER' && winnerIds.includes(p.id);
            const st = orbState(p);
            const played = ['ANSWERING', 'REVEAL', 'GUESSING'].includes(
                game.phase,
            )
                ? (game.cards?.counts[p.id] ?? 0)
                : 0;
            list[i] = {
                played,
                marked: showCards && marked.includes(p.id),
                key: p.id,
                name: p.name,
                colors: l.colors,
                seed: l.seed,
                state: wins && !winner ? 'chosen' : st,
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
                label: `${p.name}${p.id === me.id ? ' (you)' : ''}${p.id === game.askerId && game.phase !== 'LOBBY' ? ', asks' : ''}${st === 'done' ? ', done' : ''}${played ? `, ${played} ${played === 1 ? 'card' : 'cards'} face down` : ''}${st === 'loading' ? ', downloading the AI' : ''}${p.away ? ', away' : ''}${st === 'error' ? ', the AI could not load here' : ''}${showScores || game.phase === 'GAME_OVER' ? `, ${p.score} ${p.score === 1 ? 'point' : 'points'}` : ''}`,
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
            return showScores
                ? 'scores'
                : showCards
                  ? 'cards'
                  : found
                    ? 'lock'
                    : 'away';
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
            case 'cards':
                m.gaze(null);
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
                    ring: maxScore / game.target,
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
        if (game.phase !== 'ANSWERING') choosing = null;
        if (!game.cards?.second?.yours) secondPick = null;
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
                if (game.settings.ruleset === 'auto')
                    return 'A random question is coming.';
                return game.isAsker
                    ? game.wordLimit
                        ? 'You ask. Write a question of 5 to 10 words.'
                        : 'You ask. Write a question.'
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
                    : game.noAsker
                      ? 'The others are choosing. You play from the next round.'
                      : `${asker?.name ?? 'The asker'} is choosing.`;
            case 'ROUND_RESULT':
                if (showCards) return 'All played cards turn over.';
                return noAi
                    ? 'No AI this round.'
                    : found
                      ? 'Found.'
                      : 'Got away.';
            case 'GAME_OVER':
                return winnersLine;
        }
        return '';
    });
</script>

{#snippet answerPills(interactive: boolean)}
    <ul class="answers">
        {#each ordered as a, i (a.id)}
            {@const own = a.mine}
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
                    <button
                        type="button"
                        aria-pressed={game.settings.ruleset === 'auto'}
                        aria-label="Nobody asks: a random question each round, everyone answers and picks the AI's answer"
                        title="Nobody asks"
                        class:off={!me.isHost}
                        aria-disabled={!me.isHost}
                        onclick={() =>
                            me.isHost
                                ? game.setRuleset('auto')
                                : flashHint(`${hostName} picks who guesses.`)}
                        ><Icon name="draw" /></button
                    >
                </div>
                <div
                    class="seg target"
                    role="group"
                    aria-label="Points to win, chosen by the host"
                    aria-disabled={!me.isHost}
                >
                    {#each TARGETS as t (t)}
                        <button
                            type="button"
                            aria-pressed={game.settings.target === t}
                            aria-label="First to {t} points wins"
                            title="First to {t} points"
                            class:off={!me.isHost}
                            aria-disabled={!me.isHost}
                            onclick={() =>
                                me.isHost
                                    ? game.setTarget(t)
                                    : flashHint(
                                          `${hostName} picks the points to win.`,
                                      )}>{t}</button
                        >
                    {/each}
                </div>
                {#if cardRules}
                    <div
                        class="seg cards"
                        role="group"
                        aria-label="Cards, chosen by the host"
                        aria-disabled={!me.isHost || !game.cardsAllowed}
                    >
                        {#each [false, true] as on (on)}
                            <button
                                type="button"
                                aria-pressed={(game.settings.cards &&
                                    game.cardsAllowed) === on}
                                aria-label={on ? 'Cards on' : 'Cards off'}
                                title={on ? 'Play with cards' : 'No cards'}
                                class:off={!me.isHost ||
                                    (on && !game.cardsAllowed)}
                                aria-disabled={!me.isHost ||
                                    (on && !game.cardsAllowed)}
                                onclick={() =>
                                    !me.isHost
                                        ? flashHint(
                                              `${hostName} picks if you play with cards.`,
                                          )
                                        : on && !game.cardsAllowed
                                          ? flashHint(
                                                'No cards in One guesses: only one player picks.',
                                            )
                                          : game.setCards(on)}
                                >{#if on}<Icon name="cards" />Cards{:else}No
                                    cards{/if}</button
                            >
                        {/each}
                    </div>
                {/if}
                {#if game.settings.cards && game.cardsAllowed && cardRules}<p
                        class="note"
                    >
                        Everyone draws a card each round. Energy: {cardRules.start_energy}
                        in round 1, one more each round, up to {cardRules.max_energy}.
                    </p>{/if}
                <p class="note">
                    {modeNote} First to {game.settings.target} points wins.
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
                        game.someoneHasModel &&
                        game.players.length >= 2 &&
                        !game.starting}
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
                            ok
                                ? game.startGame()
                                : (game.reportStartWaiting(),
                                  (startTried = true))}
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
        {:else if game.phase === 'QUESTION' && game.settings.ruleset === 'auto'}
            <p class="line">A random question is coming.</p>
            {#if me.isHost && game.error}
                <button
                    class="circ l solid"
                    type="button"
                    aria-label="Draw the question again"
                    title="Try again"
                    onclick={() => game.openDrawnRound()}
                    ><Icon name="retry" /></button
                >
            {/if}
        {:else if game.phase === 'QUESTION'}
            {#if game.isAsker}
                <p class="line">Ask the room.</p>
                <WordEntry
                    placeholder={wordLimit
                        ? 'Your question, 5 to 10 words'
                        : 'Your question'}
                    limit={wordLimit}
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
            {@const answerers =
                game.noAsker && game.voters.length
                    ? game.voters
                    : others.map((p) => p.id)}
            <p class="q">{game.currentQuestion}</p>
            {#if game.cards?.boost?.length && cardRules?.boost_text}
                <p class="line" role="status">{cardRules.boost_text}</p>
            {/if}
            {#if drawing && game.cards && cardRules}
                <CardDraw
                    cards={game.cards}
                    rules={cardRules}
                    busy={game.cardBusy}
                    {nameOf}
                    onchoose={(id) => game.chooseCard(id)}
                    ondone={() => (game.drawSeen = game.roundId)}
                />
            {:else if game.cards === undefined && game.settings.cards && !game.sittingOut}
                <p class="line" role="status">Your cards are coming.</p>
            {:else if choosing !== null}
                <!-- the player choice below has the page to itself -->
            {:else if game.isAsker}
                <p class="line">Everyone answers. So does the AI.</p>
                {@render countDots(answerers, game.answeredIds)}
            {:else if game.sittingOut}
                <p class="line">
                    You joined during this round: you play from the next one.
                </p>
                {@render countDots(answerers, game.answeredIds)}
            {:else if myAnswer && !game.cards?.disguised}
                <p class="quote">{myAnswer.text}</p>
                {@render countDots(answerers, game.answeredIds)}
            {:else if game.cards?.disguised}
                {#if game.hasAnswered(me.id)}
                    <p class="quote">
                        <small>Disguise</small>Your answer is the AI's. You see
                        it at the vote, like everyone.
                    </p>
                    {@render countDots(answerers, game.answeredIds)}
                {:else}
                    <p class="hint" role="status">
                        <b>Disguise:</b> your answer will be the AI's, word for word.
                        You see it at the vote, like everyone. Take the card back
                        to write your own.
                    </p>
                    <button
                        class="pill solid"
                        type="button"
                        onclick={() => game.submitDisguise(answer)}
                        ><Icon name="check" />Done</button
                    >
                {/if}
            {:else}
                {@const gag = game.cards?.gag}
                {#if gag}<p class="hint" role="alert">
                        <b>Gag:</b> somebody played it on you. Answer in {gag.text}.
                    </p>{/if}
                <WordEntry
                    placeholder={gag
                        ? `Your answer, ${gag.text}`
                        : wordLimit
                          ? 'Your answer, 5 to 10 words'
                          : 'Your answer'}
                    limit={wordLimit || !!gag}
                    min={gag ? (gag.exact ? gag.words : 1) : 5}
                    max={gag ? gag.words : 10}
                    label="Send answer"
                    bind:value={answer}
                    ontype={() => game.sendTyping()}
                    onsend={(t) => game.submitAnswer(t)}
                />
            {/if}
            {#if game.cards && cardRules && !drawing}
                {#if choosing === null}
                    {#each game.cards.played.filter((p) => p.peek) as p (p.id)}
                        <p class="quote">
                            <small>Peek: {nameOf(p.target)}</small>{p.peek
                                ?.text ?? 'No answer of their own this round.'}
                        </p>
                    {/each}
                    <Gems {...game.cards.energy} />
                {/if}
                <CardHand
                    cards={game.cards}
                    rules={cardRules}
                    busy={game.cardBusy}
                    bind:choosing
                    {nameOf}
                    {look}
                    onplay={(id, target) => game.playCard(id, target)}
                    onlook={(id, target) => game.lookForSwap(id, target)}
                    onback={(id) => game.takeBackCard(id)}
                />
                {#if game.hasAnswered(me.id) && choosing === null}<p
                        class="note"
                    >
                        Cards can be played until the answers show.
                    </p>{/if}
            {/if}
            {#if game.cardError}<p class="hint" role="alert">
                    {game.cardError}
                </p>{/if}
            {#if game.fellBack}<p class="note">
                    Two players: only the asker guesses this round.
                </p>{/if}
        {:else if game.phase === 'REVEAL'}
            <p class="line">One of these is the AI.</p>
            {#if game.currentQuestion && game.noAsker}<p class="note">
                    {game.currentQuestion}
                </p>{/if}
            {@render answerPills(false)}
        {:else if game.phase === 'GUESSING' && secondNow?.counts}
            {@const counts = secondNow.counts}
            {@const mine = secondNow.pick}
            {@const chosen = secondPick ?? mine}
            <h2>Second guess</h2>
            <p class="line">
                Dots: how many others picked each answer. Change your vote once,
                or keep it. {secondNow.seconds_left} seconds.
            </p>
            <ul class="answers">
                {#each ordered as a (a.id)}
                    <li style="display:contents">
                        <button
                            class="ans"
                            class:own={a.mine}
                            style="animation:none"
                            type="button"
                            disabled={a.mine}
                            aria-pressed={chosen === a.id}
                            aria-label="{a.text}{a.mine
                                ? ' (your answer)'
                                : ''}, {counts[a.id] ?? 0} {counts[a.id] === 1
                                ? 'vote'
                                : 'votes'} from others{mine === a.id
                                ? ', your vote'
                                : ''}"
                            onclick={() => (secondPick = a.id)}
                            >{a.text}<span class="tally" aria-hidden="true"
                                >{#each Array.from( { length: counts[a.id] ?? 0 } ) as _, i (i)}<i
                                    ></i>{/each}</span
                            ></button
                        >
                    </li>
                {/each}
            </ul>
            <div class="row wrap">
                <button
                    class="pill"
                    type="button"
                    onclick={() => game.secondGuess(null)}>Keep my vote</button
                >
                <button
                    class="pill solid"
                    class:wait={chosen === mine}
                    type="button"
                    aria-disabled={chosen === mine}
                    onclick={() =>
                        chosen === mine || chosen === null
                            ? flashHint('Tap another answer first.')
                            : game.secondGuess(chosen)}
                    ><Icon name="eye" />Change to this</button
                >
            </div>
            {#if game.cardError}<p class="hint" role="alert">
                    {game.cardError}
                </p>{/if}
        {:else if game.phase === 'GUESSING'}
            {#if game.iGuess}
                <p class="line">
                    {game.myGuess !== null
                        ? 'Waiting for the others.'
                        : 'Which one is the AI?'}
                </p>
                {@render answerPills(true)}
                {#if game.myGuess === null && game.cards?.played.some((p) => p.card === 'double')}<p
                        class="hint"
                    >
                        Double or nothing: right is 2 points, wrong costs 1.
                    </p>{/if}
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
                {#if game.myGuess === null && game.cards && cardRules && (game.cards.hand.some((c) => !c.why && !c.automatic) || game.cards.played.some((p) => p.can_take_back))}
                    <CardHand
                        cards={game.cards}
                        rules={cardRules}
                        voting
                        busy={game.cardBusy}
                        bind:choosing
                        {nameOf}
                        {look}
                        onplay={(id, target) => game.playCard(id, target)}
                        onlook={(id, target) => game.lookForSwap(id, target)}
                        onback={(id) => game.takeBackCard(id)}
                    />
                    {#if game.cardError}<p class="hint" role="alert">
                            {game.cardError}
                        </p>{/if}
                {/if}
                {#if game.roundRuleset !== 'one'}{@render countDots(
                        game.voters.length
                            ? game.voters
                            : game.players.map((p) => p.id),
                        game.voted,
                    )}{/if}
            {:else}
                <p class="line">
                    {game.noAsker
                        ? 'The others are choosing. You play from the next round.'
                        : `${asker?.name ?? 'The asker'} is choosing.`}
                </p>
                {@render answerPills(false)}
            {/if}
        {:else if game.phase === 'ROUND_RESULT' && result?.cards && showCards && cardRules}
            <CardReveal
                result={result.cards}
                rules={cardRules}
                me={me.id}
                live={game.resultLive}
                {nameOf}
                {look}
                onhighlight={(ids) => (marked = ids)}
                ondone={() => (cardsSeen = result.round_id)}
            />
        {:else if game.phase === 'ROUND_RESULT' && result && !showScores}
            <div class="grp">
                <h2>
                    {noAi
                        ? 'No AI this round.'
                        : found
                          ? 'Found.'
                          : 'Got away.'}
                </h2>
                <p class="line">
                    {#if noAi}
                        The device writing its answer dropped out. Points only
                        for answers taken for the AI.
                    {:else if result.ruleset !== 'one'}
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
            <ul class="answers reveal" use:flyVotes={game.resultLive}>
                {#each ordered as a (a.id)}
                    {@const isAi = a.authorId === 'AI'}
                    {@const picked =
                        result.ruleset === 'one' && a.answerId === askerGuess}
                    {@const voters = result.guesses
                        .map((g, n) => ({ ...g, n }))
                        .filter((g) =>
                            g.slot !== null && g.slot !== undefined
                                ? g.slot === a.id
                                : g.answer_id === a.answerId,
                        )}
                    {@const author =
                        game.players.find((p) => p.id === a.authorId) ??
                        game.departed.find((p) => p.id === a.authorId)}
                    <li
                        class="ans"
                        class:ai={isAi}
                        class:picked
                        style="animation:none;--votes:{Math.min(
                            voters.length,
                            4,
                        )}"
                        data-author={isAi ? 'ai' : 'player'}
                    >
                        <span class="who">
                            {#if isAi}<Orb ai label="the AI" />{:else}<Orb
                                    colors={look(a.authorId).colors}
                                    seed={look(a.authorId).seed}
                                    label={author?.name ?? 'a player who left'}
                                />{/if}
                        </span>
                        <span
                            >{#if result.cards && cardLine(a.authorId)}<span
                                    class="by">{cardLine(a.authorId)}</span
                                >{/if}{a.text}</span
                        >
                        {#if voters.length}
                            <span class="votes">
                                {#each voters as v (v.voter_id)}<span
                                        class="vote"
                                        data-n={v.n}
                                        ><Orb
                                            colors={look(v.voter_id).colors}
                                            seed={look(v.voter_id).seed}
                                            label="{nameOf(
                                                v.voter_id,
                                            )} picked this"
                                        /></span
                                    >{/each}
                            </span>
                        {/if}
                    </li>
                {/each}
            </ul>
            {#if result.cards}
                <h3>Points this round</h3>
                <ul class="pts">
                    {#each game.players as p (p.id)}
                        <li>
                            <Orb
                                colors={look(p.id).colors}
                                seed={look(p.id).seed}
                            />
                            <span
                                ><b>{nameOf(p.id)}</b>
                                {#each result.cards.reasons[p.id] ?? [] as r, i (i)}<small
                                        >{signed(r.points)}: {reasonText(
                                            r,
                                            p.id,
                                            me.id,
                                            nameOf,
                                        )}</small
                                    >{:else}<small>No points</small
                                    >{/each}</span
                            >
                            <span class="p"
                                >{signed(result.points[p.id] ?? 0)}</span
                            >
                        </li>
                    {/each}
                </ul>
            {/if}
            <button
                class="circ solid"
                type="button"
                aria-label="Show scores"
                title="Show scores"
                onclick={() => (showScores = true)}
                ><Icon name="arrow" /></button
            >
        {:else if game.phase === 'ROUND_RESULT'}
            <p class="line">First to {game.target} points wins.</p>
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
            <h2>{winnersLine}</h2>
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
