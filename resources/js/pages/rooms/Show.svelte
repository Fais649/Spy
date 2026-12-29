<script lang="ts">
    // A room: the matrix in the middle, the players' orbs around it, one panel under it per phase.
    import { onDestroy, onMount, tick } from 'svelte';
    import { availableModels } from '@/services/AiEngine';
    import { api, lettersTaken, setGuest } from '@/services/api';
    import { rtc } from '@/services/WebRTCService';
    import AiState from '@/spy/AiState.svelte';
    import { aiLine, aiSpoken, smallerLine } from '@/spy/aiText';
    import CardGallery from '@/spy/CardGallery.svelte';
    import type { CardRules } from '@/spy/cards';
    import CardShow from '@/spy/CardShow.svelte';
    import CardTable from '@/spy/CardTable.svelte';
    import type { Asking, Opened } from '@/spy/CardTable.svelte';
    import Connection from '@/spy/Connection.svelte';
    import { ART } from '@/spy/dotArt';
    import DotArt from '@/spy/DotArt.svelte';
    import { fit } from '@/spy/fit';
    import { Fx } from '@/spy/fx';
    import type { Hand } from '@/spy/hand';
    import HowToPlay from '@/spy/HowToPlay.svelte';
    import Icon from '@/spy/Icon.svelte';
    import { LETTERS, lettersOf, onlyLetters } from '@/spy/letters';
    import { lookFor, PALETTES } from '@/spy/look';
    import type { Matrix } from '@/spy/matrix';
    import Orb from '@/spy/Orb.svelte';
    import type { OrbState } from '@/spy/Orb.svelte';
    import RoomHub from '@/spy/RoomHub.svelte';
    import { NEEDS_THREE, roomSettings } from '@/spy/roomSettings';
    import type { Option, SettingKey } from '@/spy/roomSettings';
    import { angleAt, assignSeats, MAX_PLAYERS } from '@/spy/seats';
    import type { SeatView } from '@/spy/seats';
    import SettingsBox from '@/spy/SettingsBox.svelte';
    import Stage from '@/spy/Stage.svelte';
    import StartButton from '@/spy/StartButton.svelte';
    import type { Choice, Table } from '@/spy/table.svelte';
    import WordEntry from '@/spy/WordEntry.svelte';
    import { aiJob } from '@/stores/AiJob.svelte';
    import { game, MIN_PLAYERS_ALL, TARGETS } from '@/stores/GameStore.svelte';
    import type { Player, Ruleset } from '@/stores/GameStore.svelte';

    let {
        room,
        guest,
        wordLimit = false,
        ruleset = 'auto',
        cardRules = null,
        maxPlayers = MAX_PLAYERS,
    }: {
        room: { id: number; code: string };
        guest: { id: string; sig: string };
        wordLimit?: boolean;
        ruleset?: 'one' | 'all' | 'auto';
        cardRules?: CardRules | null;
        maxPlayers?: number;
    } = $props();
    // svelte-ignore state_referenced_locally
    game.wordLimit = wordLimit;
    // svelte-ignore state_referenced_locally
    game.startWith(ruleset);
    // svelte-ignore state_referenced_locally
    game.cardRules = cardRules;
    // svelte-ignore state_referenced_locally
    game.maxPlayers = maxPlayers;

    let joined = $state(false);
    /** A longer name from before the three letters gives its first three; with fewer the page asks. */
    const saved = lettersOf(localStorage.getItem('displayName'));
    let nameInput = $state(saved ?? '');
    /** The page asks for the letters; else it is on its way in with the saved ones. */
    let asksName = $state(saved === null);
    let entering = $state(false);
    /** Letters somebody else in this room has. */
    let takenName = $state('');
    let nameField = $state<HTMLInputElement>();
    let matrix: Matrix | null = $state(null);
    let question = $state('');
    let answer = $state('');
    let selected = $state<number | null>(null);
    let showScores = $state(false);
    let now = $state(Date.now());
    let seatMap = $state<Record<string, number>>({});

    // A game with cards: everything stands on the table, which knows the places (CardTable.svelte).
    let table = $state.raw<Table | null>(null);
    let hand = $state.raw<Hand | null>(null);
    let asking = $state.raw<Asking | null>(null);
    let opened = $state.raw<Opened | null>(null);
    /** A card is being read or carried: the panel steps back. */
    let cardUp = $state(false);
    let panel = $state<HTMLElement>();
    /** What the orbs show at the end of a round with cards. */
    let cardStep = $state<'show' | 'gain' | 'total'>('show');
    let gallery = $state(false);
    let rules = $state(false);
    /** How large the room is shown: it shrinks until it fits the screen. */
    let scale = $state(1);
    let lost = $state(false);
    /** Who has just left, for a few seconds. */
    let leftName = $state('');
    let secondPick = $state<number | null>(null);

    const csrf =
        document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')
            ?.content || '';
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
    /** This game is played with cards: the table takes the place of the column, from the first question to the last result. */
    const onTable = $derived(
        joined &&
            !!cardRules &&
            !game.full &&
            !game.catchingUp &&
            game.settings.cards &&
            game.cardsAllowed &&
            game.phase !== 'LOBBY' &&
            game.phase !== 'GAME_OVER',
    );
    const secondNow = $derived(
        game.phase === 'GUESSING' && game.cards?.second?.yours
            ? game.cards.second
            : null,
    );
    const choose = $derived(
        game.phase === 'ANSWERING' ? (game.cards?.draw?.choose ?? null) : null,
    );
    const boosted = $derived(
        (game.phase === 'ROUND_RESULT'
            ? result?.cards?.boost
            : game.cards?.boost) ?? [],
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

        if (ids.length === 0) {
            return '';
        }

        const youWin = ids.includes(me.id);
        const others = ids.filter((id) => id !== me.id).map((id) => nameOf(id));
        const list = youWin ? ['You', ...others] : others;
        const text =
            list.length <= 1
                ? (list[0] ?? '')
                : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`;

        if (ids.length === 1) {
            return `${text} ${youWin ? 'win' : 'wins'}.`;
        }

        const pts =
            game.result?.totals?.[ids[0]] ??
            game.players.find((p) => p.id === ids[0])?.score ??
            game.target;

        return `${text} win together, ${pts} points each.`;
    });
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
    const ai = $derived(aiJob.status);
    const spokenAi = $derived(aiSpoken(ai, me.id, (id) => nameOf(id)));
    /** In the room, before a game. */
    const lobby = $derived(
        joined && !game.full && !game.catchingUp && game.phase === 'LOBBY',
    );
    /** Before a game, from the question for the letters on: the page looks as the start page does. */
    const front = $derived(
        !game.full && (lobby || !joined || game.catchingUp),
    );
    const aiLoads = $derived(
        ai?.state === 'loading' || ai?.state === 'starting',
    );
    const canStart = $derived(
        me.isHost && game.aiReady && game.players.length >= 2,
    );
    const startWord = $derived(
        canStart
            ? 'START'
            : !aiLoads
              ? 'WAITING'
              : ai?.state === 'loading' && ai.percent !== null
                ? `LOADING ${ai.percent}%`
                : 'LOADING',
    );
    /** What the start button waits for, in full: a line and what goes with it. */
    const waiting = $derived.by((): [string, string] => {
        if (aiLoads) {
            return [
                aiLine(ai, me.id, (id) => nameOf(id)),
                ai?.device === me.id ? '' : 'You have nothing to load.',
            ];
        }

        if (game.players.length < 2) {
            return [
                'Waiting for a second player',
                'Share the code to invite someone',
            ];
        }

        if (!game.aiReady) {
            return [
                ai?.state === 'none'
                    ? 'Waiting for a computer'
                    : 'Waiting for the AI',
                me.isHost
                    ? 'You can start when a device here has the AI.'
                    : `${hostName} starts when a device here has the AI.`,
            ];
        }

        return [`Waiting for ${hostName}`, `${hostName} starts the game.`];
    });
    const canAll = $derived(game.players.length >= MIN_PLAYERS_ALL);
    const settings = $derived(
        roomSettings({
            settings: game.settings,
            models: availableModels,
            targets: TARGETS,
            cardModes: cardRules?.modes ?? null,
            canAll,
            host: me.isHost ? null : hostName,
        }),
    );
    function pickSetting(key: SettingKey, id: Option['id']) {
        if (key === 'model') {
            game.setModel(id as string);
        } else if (key === 'ruleset') {
            game.setRuleset(id as Ruleset);
        } else if (key === 'target') {
            game.setTarget(id as number);
        } else if (id !== game.settings.cards) {
            game.setCards(id as boolean);
        }
    }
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
        if (!result) {
            return game.answers.map((a) => ({
                ...a,
                authorId: a.mine ? me.id : '',
            }));
        }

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
        if (!live || matchMedia('(prefers-reduced-motion: reduce)').matches) {
            return;
        }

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
                // The name appears when its orb has landed.
                const name = el.parentElement?.querySelector('.pn');

                if (name) {
                    flights.push(
                        name.animate(
                            [
                                { opacity: 0, offset: 0 },
                                {
                                    opacity: 0,
                                    offset: Math.min(1, leave + flight / total),
                                },
                                { opacity: 1, offset: 1 },
                            ],
                            { duration: total, fill: 'both' },
                        ),
                    );
                }
            });
            // Back to the resting layers once every orb has landed (or the animations were cancelled).
            Promise.allSettled(flights.map((a) => a.finished)).then(() =>
                node.classList.remove('flying'),
            );
        });
    }
    // The AI's device dropped out and nobody could take over: the round was played without an AI answer.
    const noAi = $derived(
        !!result && !result.answers.some((a) => a.author_id === 'AI'),
    );
    const scorerOne = $derived.by(() => {
        // One guesses only: who scores from the asker's pick.
        if (!result || result.ruleset !== 'one' || askerGuess === null) {
            return null;
        }

        const a = result.answers.find((x) => x.id === askerGuess);

        return a ? (a.author_id === 'AI' ? game.askerId : a.author_id) : null;
    });

    // Seats stay with a player for the whole game: you at the bottom, the others where they first sat.
    $effect(() => {
        const map = assignSeats(
            seatMap,
            me.id,
            game.players,
            game.departed.map((p) => p.id),
            maxPlayers,
        );
        const ids = Object.keys(map);

        if (
            ids.length !== Object.keys(seatMap).length ||
            ids.some((id) => map[id] !== seatMap[id])
        ) {
            seatMap = map;
        }
    });
    /** Who sits on the ring, in its order; they share it evenly. */
    const ring = $derived(
        [...game.players, ...game.departed]
            .filter(
                (p, i, all) =>
                    seatMap[p.id] !== undefined &&
                    all.findIndex((q) => q.id === p.id) === i,
            )
            .sort((a, b) => seatMap[a.id] - seatMap[b.id])
            .map((p) => p.id),
    );
    // More than six people in the round: names next to the orbs, colours alone no longer tell everybody apart.
    const named = $derived(
        !!result &&
            (ring.length > 6 ||
                new Set([
                    ...result.voters,
                    ...result.answers
                        .map((a) => a.author_id)
                        .filter((id) => id !== 'AI'),
                ]).size > 6),
    );
    const angleOf = (id?: string) =>
        angleAt(Math.max(0, ring.indexOf(id ?? '')), ring.length);
    const tablePlayers = $derived(
        ring.map((id) => ({
            id,
            name: nameOf(id),
            angle: angleOf(id),
            look: look(id),
        })),
    );

    function orbState(p: Player): OrbState {
        if (p.away && game.phase !== 'GAME_OVER' && game.phase !== 'LOBBY') {
            return 'out';
        }

        switch (game.phase) {
            case 'QUESTION':
                return p.id === game.askerId && isTyping(p.id)
                    ? 'typing'
                    : 'idle';
            case 'REVEAL':
                return 'idle';
            case 'ANSWERING':
                if (answered(p.id)) {
                    return 'done';
                }

                return isTyping(p.id) ? 'typing' : 'idle';
            case 'GUESSING':
                if (game.roundRuleset === 'one') {
                    return p.id === game.askerId ? 'thinking' : 'idle';
                }

                return game.voted.includes(p.id) ? 'done' : 'idle';
            case 'ROUND_RESULT':
                if (showScores) {
                    return p.score === maxScore && maxScore > 0
                        ? 'chosen'
                        : 'idle';
                }

                if (onTable && result?.cards && cardStep !== 'gain') {
                    return 'idle';
                }

                return (result?.points[p.id] ?? 0) > 0 ? 'chosen' : 'idle';
            default:
                return 'idle';
        }
    }
    const seats = $derived.by(() => {
        const list: SeatView[] = [];

        if (!joined) {
            const l = lookFor(nameInput || '?', undefined);
            list.push({
                key: 'me',
                letters: nameInput,
                angle: angleAt(0, 1),
                colors: l.colors,
                seed: l.seed,
                state: 'idle',
                label: 'your orb',
                center: true,
            });

            return list;
        }

        if (game.full) {
            // Somebody sits everywhere; who it is stays in the room.
            return Array.from({ length: maxPlayers }, (_, i) => ({
                key: `taken${i}`,
                angle: angleAt(i, maxPlayers),
                colors: PALETTES[i % PALETTES.length],
                seed: i,
                state: 'idle' as const,
                label: 'taken seat',
            }));
        }

        const aimed = table?.aimed ?? null;
        const choice: Choice[] | null = onTable
            ? (table?.choice ?? null)
            : null;

        for (const p of game.players) {
            if (seatMap[p.id] === undefined) {
                continue;
            }

            const l = look(p.id);
            const pts = result?.points[p.id] ?? 0;
            let score = '';

            if (game.phase === 'ROUND_RESULT') {
                if (onTable && result?.cards) {
                    score =
                        cardStep === 'show'
                            ? ''
                            : cardStep === 'gain' && pts
                              ? signed(pts)
                              : String(p.score);
                } else {
                    score = showScores
                        ? String(p.score)
                        : pts
                          ? signed(pts)
                          : '';
                }
            }

            if (game.phase === 'GAME_OVER') {
                score = p.id === winner?.id ? '' : String(p.score);
            }

            const wins = game.phase === 'GAME_OVER' && winnerIds.includes(p.id);
            const st = orbState(p);
            const played = ['ANSWERING', 'REVEAL', 'GUESSING'].includes(
                game.phase,
            )
                ? (game.cards?.counts[p.id] ?? 0)
                : 0;
            const boost = onTable && boosted.includes(p.id);
            list.push({
                key: p.id,
                angle: angleOf(p.id),
                ink: l.ink,
                boost,
                ring: aimed?.id === p.id ? look(aimed.by).ring : null,
                pick: choice?.find((t) => t.id === p.id) ?? null,
                name: p.name,
                letters: game.phase === 'LOBBY' ? p.name : '',
                dim: game.phase === 'LOBBY' && p.away,
                colors: l.colors,
                seed: l.seed,
                state: wins && !winner ? 'chosen' : st,
                badge:
                    game.phase !== 'LOBBY' &&
                    game.phase !== 'GAME_OVER' &&
                    p.id === game.askerId &&
                    game.roundNumber > 0
                        ? 'eye'
                        : null,
                score,
                center: game.phase === 'GAME_OVER' && p.id === winner?.id,
                label: `${p.name}${p.id === me.id ? ' (you)' : ''}${p.id === game.askerId && game.phase !== 'LOBBY' ? ', asks' : ''}${st === 'done' ? ', done' : ''}${played ? `, ${played} ${played === 1 ? 'card' : 'cards'} face down` : ''}${boost ? ', last: a right guess counts double' : ''}${st === 'loading' ? ', loads the AI' : ''}${p.away ? ', away' : ''}${showScores || game.phase === 'GAME_OVER' ? `, ${p.score} ${p.score === 1 ? 'point' : 'points'}` : ''}`,
            });
        }

        for (const p of game.departed) {
            if (
                seatMap[p.id] === undefined ||
                game.players.some((q) => q.id === p.id)
            ) {
                continue;
            }

            list.push({
                key: p.id,
                angle: angleOf(p.id),
                name: p.name,
                state: 'out',
                label: `${p.name} left`,
            });
        }

        return list;
    });
    const stageSize = $derived.by(() => {
        if (!joined || (game.phase === 'LOBBY' && !game.full)) {
            return 'room' as const;
        }

        if (
            game.full ||
            game.phase === 'GAME_OVER' ||
            (game.phase === 'ROUND_RESULT' && showScores)
        ) {
            return '' as const;
        }

        if (game.phase === 'QUESTION' || game.phase === 'ANSWERING') {
            return 'mid' as const;
        }

        return 'small' as const;
    });

    // ---------- the matrix follows the game ----------
    const matrixKey = $derived.by(() => {
        if (game.full) {
            return 'full';
        }

        if (!joined || game.catchingUp) {
            return 'scan';
        }

        if (game.phase === 'ROUND_RESULT') {
            return showScores
                ? 'scores'
                : onTable && result?.cards && cardStep === 'show'
                  ? 'cards'
                  : found
                    ? 'lock'
                    : 'away';
        }

        return game.phase;
    });
    $effect(() => {
        const m = matrix;

        if (!m) {
            return;
        }

        switch (matrixKey) {
            case 'scan':
                m.show('scan');
                break;
            case 'full':
                m.show('text', { text: 'FULL', ring: 1 });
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
        if (matrixKey === 'ANSWERING') {
            matrix?.set({
                text: String(game.roundTimer),
                frac: game.roundTimer / 60,
            });
        }
    });
    $effect(() => {
        if (
            matrixKey === 'GUESSING' &&
            game.roundRuleset === 'all' &&
            game.voteSecondsLeft !== null
        ) {
            matrix?.set({
                clock: game.voteSecondsLeft / game.voteSecondsTotal,
            });
        }
    });
    $effect(() => {
        if (game.phase !== 'ROUND_RESULT') {
            showScores = false;
        }

        if (game.phase !== 'GUESSING') {
            selected = null;
        }

        if (game.phase === 'QUESTION') {
            question = '';
            answer = '';
        }

        if (game.phase !== 'ROUND_RESULT') {
            cardStep = 'show';
        }

        if (!game.cards?.second?.yours) {
            secondPick = null;
        }
    });
    function lookAt(e: Event) {
        const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
        matrix?.gaze(r.left + r.width / 2, r.top + r.height / 2);
    }

    // ---------- joining and leaving ----------
    /** Takes a seat with my letters, then joins. `typed`: they were just typed, not saved from before. */
    async function enter(typed: boolean) {
        const letters = lettersOf(nameInput);

        if (!letters || entering) {
            return;
        }

        entering = true;
        const mine = tabGuest();
        setGuest(mine.id, mine.sig);
        let name = letters;

        try {
            name = (await api.join(room.code, letters, typed)).letters ?? name;
        } catch (e) {
            if (lettersTaken(e)) {
                entering = false;
                asksName = true;
                takenName = letters;
                nameInput = '';
                void tick().then(() => nameField?.focus());

                return;
            }
            // A full room, or no reply: the websocket channel says the same, and there the page has its words for it.
        }

        entering = false;
        localStorage.setItem('displayName', name);
        document.cookie = `displayName=${encodeURIComponent(name)}; path=/; max-age=31536000`;
        game.localPlayer.name = name;
        game.initRoom(room, mine);
        rtc.joinSignalingChannel(room.id);
        joined = true;
    }
    function typedName(e: Event) {
        const field = e.currentTarget as HTMLInputElement;
        nameInput = field.value = onlyLetters(field.value);
        matrix?.pulse(0, 0, 0.5);
    }
    function sendName() {
        if (nameInput.length === LETTERS) {
            void enter(true);
        } else {
            flashHint('Type three letters, A to Z.');
        }
    }
    /** The same guest id for this tab and room across reloads and tab restarts, so a player comes back as themselves. */
    function tabGuest(): { id: string; sig: string } {
        const key = `spyGuest:${room.code}`;

        try {
            const kept = JSON.parse(sessionStorage.getItem(key) || 'null');

            if (kept?.id && kept?.sig) {
                return kept;
            }

            sessionStorage.setItem(key, JSON.stringify(guest));
        } catch {
            /* no storage: a new guest each time */
        }

        return guest;
    }
    function leave() {
        // Tell the room and give the seat back now, not when the others notice.
        if (!game.full) {
            rtc.leaveRoom(room.id);
            void api.leaveSeat(room.code).catch(() => {});
        }

        try {
            sessionStorage.removeItem(`spyGuest:${room.code}`);
        } catch {
            /* ignore */
        }

        window.location.href = '/';
    }
    let off: (() => void) | undefined;
    let clock: ReturnType<typeof setInterval>;
    let leftTimer: ReturnType<typeof setTimeout> | undefined;
    onMount(() => {
        document.title = `Spy · ${room.code}`;

        if (saved) {
            void enter(false);
        }

        off = game.on((e) => {
            const m = matrix;

            if (!m) {
                return;
            }

            if (e.type === 'joined') {
                m.pulseAngle(angleOf(e.playerId), 1);
            }

            if (e.type === 'typing') {
                m.pulseAngle(angleOf(e.playerId), 0.3);
            }

            if (e.type === 'answered' || e.type === 'guessed') {
                m.pulseAngle(angleOf(e.playerId), 1);
            }

            if (e.type === 'left') {
                m.pulse(0, 0, 1);
                leftName = game.departed.at(-1)?.name ?? '';
                clearTimeout(leftTimer);
                leftTimer = setTimeout(() => (leftName = ''), 6000);
            }

            if (e.type === 'timeup') {
                m.flash();
            }
        });
        clock = setInterval(() => (now = Date.now()), 500);
    });
    onDestroy(() => {
        off?.();
        clearInterval(clock);
        clearTimeout(leftTimer);

        if (joined) {
            rtc.leaveRoom(room.id);
        }
    });

    /** The winners' colours fly out of the eye. */
    function cheer(canvas: HTMLCanvasElement) {
        const fx = new Fx(canvas);
        const timers = winnerIds.map((id, i) =>
            setTimeout(
                () => {
                    const at = document
                        .querySelector(
                            `.stage [data-id="${CSS.escape(id)}"] .orb`,
                        )
                        ?.getBoundingClientRect();

                    if (at) {
                        fx.burst(
                            {
                                x: at.x + at.width / 2,
                                y: at.y + at.height / 2,
                            },
                            look(id).colors,
                        );
                    }
                },
                650 + i * 300,
            ),
        );

        return {
            destroy() {
                timers.forEach(clearTimeout);
                fx.stop();
            },
        };
    }
    const standings = $derived(
        [...game.players].sort((a, b) => b.score - a.score),
    );

    const status = $derived.by(() => {
        if (!joined) {
            return asksName ? 'Type your name: three letters.' : '';
        }

        if (game.full) {
            return 'This room is full.';
        }

        switch (game.phase) {
            case 'LOBBY':
                return `Room ${room.code.split('').join(' ')}. ${game.players.length} ${game.players.length === 1 ? 'player' : 'players'}. ${spokenAi}`;
            case 'QUESTION':
                if (game.settings.ruleset === 'auto') {
                    return 'A random question is coming.';
                }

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

{#snippet outOfDate()}
    {#if game.askReload}<div class="aistate bad" role="status">
            <p>There is a newer version of this page.</p>
            <button
                class="pill solid"
                type="button"
                onclick={() => game.reloadPage()}
                ><Icon name="retry" />Reload</button
            >
        </div>{/if}
{/snippet}
{#snippet answerPills(interactive: boolean)}
    <ul class="answers">
        {#each ordered as a, i (a.id)}
            {@const own = a.mine}
            <li class:pickrow={interactive}>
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
                    {#if interactive && selected === a.id && game.myGuess === null}<button
                            class="circ s"
                            type="button"
                            aria-label="This one is the AI"
                            title="This one is the AI"
                            onclick={() => game.guess(a.id)}
                            ><Icon name="eye" /></button
                        >{/if}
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

{#snippet wrote(id: string | null, text: string | null)}
    <p class="told">
        <span
            ><Orb
                colors={look(id ?? '').colors}
                seed={look(id ?? '').seed}
            />{nameOf(id)}</span
        >
        <span>{text === null ? 'has no answer of their own.' : 'wrote:'}</span>
        {#if text !== null}<q>{text}</q>{/if}
    </p>
{/snippet}

{#snippet renamed()}
    <p class="note" role="status">
        Somebody else took {game.lostLetters} while you were away. You are {me.name}
        now.
    </p>
{/snippet}
{#snippet hub()}
    <RoomHub
        code={room.code}
        players={game.players.length}
        places={maxPlayers}
    />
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

<Connection bind:lost />
<main
    class="col"
    class:table={onTable}
    class:front
    class:lost-room={lost}
    use:fit={{ on: front, onscale: (n) => (scale = n) }}
>
        <Stage
            {seats}
            size={stageSize}
            fit={onTable && table
                ? { m: table.m, o: table.o, cx: table.cx, cy: table.cy }
                : null}
            onpick={(id) => hand?.pick(id)}
            hub={lobby ? hub : undefined}
            bind:matrix
        />
        <div class="panel" class:away={cardUp && !asking} bind:this={panel}>
            {#if !joined}
                <div class="side">
                    {#if asksName}
                        <p role={takenName ? 'alert' : undefined}>
                            {takenName
                                ? `${takenName} is already in this room. Pick other letters.`
                                : 'Your name, in 3 letters'}
                        </p>
                        <div class="hb">
                            <input
                                maxlength={LETTERS}
                                placeholder="abc"
                                aria-label="Your name, three letters from A to Z"
                                autocomplete="off"
                                autocapitalize="characters"
                                spellcheck="false"
                                enterkeyhint="go"
                                value={nameInput}
                                bind:this={nameField}
                                oninput={typedName}
                                onkeydown={(e) =>
                                    e.key === 'Enter' && sendName()}
                            />
                            {#if nameInput.length === LETTERS}<button
                                    type="button"
                                    aria-label="Enter the room"
                                    title="Enter the room"
                                    aria-disabled={entering}
                                    onclick={sendName}
                                    ><DotArt
                                        art={ART.arrow}
                                        pitch={3.2}
                                    /></button
                                >{/if}
                        </div>
                        {#if tapHint}<p class="note" role="alert">
                                {tapHint}
                            </p>{/if}
                    {:else}
                        <p role="status">Joining the room…</p>
                    {/if}
                </div>
            {:else if game.full}
                <div class="grp" role="status">
                    <h2>This room is full.</h2>
                    <p class="line">
                        {game.full === 'lost'
                            ? `You were away for a while and somebody else has your seat in ${room.code}.`
                            : `${maxPlayers} people are playing in ${room.code}. There is no free seat right now.`}
                    </p>
                    <p class="note">
                        Keep this page open: when somebody leaves, you come in
                        by yourself.
                    </p>
                </div>
                <form method="post" action="/rooms">
                    <input type="hidden" name="_token" value={csrf} />
                    <button class="pill solid wide" type="submit"
                        ><Icon name="plus" />New room</button
                    >
                </form>
                <button class="pill wide" type="button" onclick={leave}
                    ><Icon name="leave" />Start page</button
                >
            {:else if game.catchingUp}
                <div class="side"><p role="status">Joining the room…</p></div>
            {:else if game.phase === 'LOBBY'}
                <SettingsBox
                    {settings}
                    {scale}
                    onpick={pickSetting}
                    oncards={cardRules &&
                    game.settings.cards &&
                    game.cardsAllowed
                        ? () => (gallery = true)
                        : null}
                />
                <div class="go-row">
                    {@render outOfDate()}
                    {#if ai?.state === 'failed' || ai?.state === 'none'}<AiState
                            me={me.id}
                            {nameOf}
                            {look}
                        />{:else if aiJob.smaller}<p class="note">
                            {smallerLine(ai, me.id, nameOf)}
                        </p>{/if}
                    {#if game.reloadPlayers.length}<p class="err" role="status">
                            Ask {names(game.reloadPlayers)} to reload the page: {game
                                .reloadPlayers.length === 1
                                ? 'their page is'
                                : 'their pages are'} out of date.
                        </p>{/if}
                    {#if game.players.length === 2 && game.settings.ruleset === 'all'}<p
                            class="note"
                        >
                            {NEEDS_THREE} With 2, only the asker guesses.
                        </p>{/if}
                    {#if game.lostLetters}{@render renamed()}{/if}
                    {#if game.error}<p class="err" role="alert">
                            {game.error}
                        </p>{/if}
                    <StartButton
                        text={startWord}
                        ready={canStart}
                        label={canStart
                            ? 'Start the round'
                            : `${me.isHost ? 'Start the round: ' : ''}${waiting.join('. ')}`}
                        onpress={() =>
                            canStart
                                ? void game.startGame()
                                : me.isHost && game.reportStartWaiting()}
                        ><b>{waiting[0]}</b>{waiting[1]}</StartButton
                    >
                    <div class="icons">
                        <button
                            class="ib"
                            type="button"
                            aria-label="Leave room"
                            title="Leave room"
                            onclick={leave}
                            ><DotArt art={ART.leave} r={0.43} /></button
                        >
                        <button
                            class="ib"
                            type="button"
                            aria-label="How to play"
                            title="How to play"
                            onclick={() => (rules = true)}
                            ><DotArt
                                art={ART.question}
                                pitch={3.6}
                                r={0.43}
                            /></button
                        >
                    </div>
                </div>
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
                    <p class="line">
                        {asker?.name ?? 'Someone'} asks a question.
                    </p>
                {/if}
                {#if game.settings.ruleset === 'all' && !canAll}<p class="note">
                        Two players: only the asker guesses this round.
                    </p>{/if}
            {:else if game.phase === 'ANSWERING'}
                {@const answerers =
                    game.noAsker && game.voters.length
                        ? game.voters
                        : others.map((p) => p.id)}
                <!-- When the time is up only the last place still writes: its clock stood while it chose a card. -->
                {@const lowest = Math.min(...game.players.map((p) => p.score))}
                {@const missing = game.players.filter(
                    (p) =>
                        answerers.includes(p.id) &&
                        !game.hasAnswered(p.id) &&
                        !p.away &&
                        (!game.timeUp ||
                            (p.id !== me.id && p.score === lowest)),
                )}
                {#if choose === 'keep'}
                    <p class="q">
                        Last place draws {game.cards?.draw?.cards.length === 2
                            ? 'two'
                            : 'more'}.
                    </p>
                    <p class="line">Keep one.</p>
                    <div class="two" data-two></div>
                {:else if game.timeUp && !game.isAsker && !game.sittingOut && !game.hasAnswered(me.id)}
                    <p class="q">{game.currentQuestion}</p>
                    <p class="line" role="status">
                        Time is up. Waiting for {missing.length
                            ? names(missing)
                            : 'the others'}.
                    </p>
                {:else if asking && cardRules}
                    <p class="q">Change names with {nameOf(asking.target)}?</p>
                    {@render wrote(asking.target, asking.text)}
                    <div class="row">
                        <button
                            class="pill"
                            type="button"
                            onclick={() => asking?.answer(false)}
                            >Not now</button
                        >
                        <button
                            class="pill solid"
                            type="button"
                            onclick={() => asking?.answer(true)}
                            >{cardRules.names.swap} names</button
                        >
                    </div>
                {:else if opened}
                    <p class="line">
                        You played <b>{opened.name}</b>{opened.target
                            ? ` on ${nameOf(opened.target)}`
                            : ''}.
                    </p>
                    <div class="row">
                        <button
                            class="pill"
                            type="button"
                            onclick={opened.close}
                            >{opened.back ? 'Leave it' : 'Back'}</button
                        >
                        {#if opened.back}<button
                                class="pill solid"
                                type="button"
                                onclick={opened.back}>Take it back</button
                            >{/if}
                    </div>
                {:else}
                    <p class="q">{game.currentQuestion}</p>
                    {#if choose === 'drop'}
                        <p class="line" role="status">
                            Your hand is full. Put one card away.
                        </p>
                    {:else}
                        {#if cardRules}
                            {#each game.cards?.news ?? [] as n, i (i)}<p
                                    class="note"
                                >
                                    {n.kind === 'took'
                                        ? `You took ${cardRules.names[n.card]} from ${nameOf(n.player)}.`
                                        : `${nameOf(n.player)} took your ${cardRules.names[n.card]}.`}
                                </p>{/each}
                            {#if boosted.length && !game.hasAnswered(me.id) && cardRules.boost_text && !(game.cards?.disguised && cardRules.disguise_no_guess_point)}<p
                                    class="note"
                                >
                                    {cardRules.boost_text}
                                </p>{/if}
                            {#each game.cards?.played.filter((p) => p.peek) ?? [] as p (p.id)}
                                {@render wrote(p.target, p.peek?.text ?? null)}
                            {/each}
                        {/if}
                        {#if game.isAsker}
                            <p class="line">
                                Everyone answers. So does the AI.
                            </p>
                        {:else if game.sittingOut}
                            <p class="line">
                                You joined during this round: you play from the
                                next one.
                            </p>
                        {:else if game.cards?.disguised && cardRules}
                            {#if game.hasAnswered(me.id)}
                                <p class="quote">
                                    The AI answers for you. You see it at the
                                    vote.
                                </p>
                            {:else}
                                <button
                                    class="pill solid"
                                    type="button"
                                    onclick={() => game.submitDisguise(answer)}
                                    >The AI answers for you</button
                                >
                            {/if}
                        {:else if myAnswer}
                            <p class="quote">{myAnswer.text}</p>
                        {:else}
                            {@const gag = game.cards?.gag}
                            {#if gag}<p class="hint" role="alert">
                                    Somebody gagged you: {gag.text}.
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
                        {#if game.isAsker || game.sittingOut || game.hasAnswered(me.id)}
                            {@render countDots(answerers, game.answeredIds)}
                            <p class="note" role="status">
                                {missing.length
                                    ? `Waiting for ${names(missing)}.`
                                    : 'Waiting for the AI.'}
                            </p>
                        {/if}
                    {/if}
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
                <p class="line">
                    The votes are open: keep yours, or tap another.
                    {secondNow.seconds_left} seconds.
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
                                    : ''}, {counts[a.id] ?? 0} {counts[a.id] ===
                                1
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
                        onclick={() => game.secondGuess(null)}
                        >Keep my vote</button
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
                            : selected !== null
                              ? 'Sure? Press the eye.'
                              : 'Which one is the AI?'}
                    </p>
                    {@render answerPills(true)}
                    {#if game.cardError}<p class="hint" role="alert">
                            {game.cardError}
                        </p>{/if}
                    {#if game.roundRuleset !== 'one' && !onTable}{@render countDots(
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
            {:else if game.phase === 'ROUND_RESULT' && onTable && result?.cards && cardRules && table}
                {#key result.round_id}
                    <CardShow
                        {result}
                        rules={cardRules}
                        {table}
                        {nameOf}
                        {hostName}
                        onstep={(step) => (cardStep = step)}
                        onnext={() =>
                            game.winners.length || game.aiReady
                                ? game.advanceAfterResult()
                                : flashHint('The next round waits for the AI.')}
                    />
                {/key}
                {#if !game.winners.length && !game.aiReady}<AiState
                        me={me.id}
                        {nameOf}
                        {look}
                    />{/if}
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
                            The device writing its answer dropped out. Points
                            only for answers taken for the AI.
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
                <ul
                    class="answers reveal"
                    class:named
                    use:flyVotes={game.resultLive}
                >
                    {#each ordered as a (a.id)}
                        {@const isAi = a.authorId === 'AI'}
                        {@const picked =
                            result.ruleset === 'one' &&
                            a.answerId === askerGuess}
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
                                        label={author?.name ??
                                            'a player who left'}
                                    />{/if}
                            </span>
                            <span class="said">
                                {#if named}<b class="by"
                                        >{isAi
                                            ? 'The AI'
                                            : author
                                              ? nameOf(a.authorId)
                                              : 'A player who left'}</b
                                    >{/if}
                                {a.text}
                            </span>
                            {#if voters.length}
                                <span class="votes">
                                    {#if named}<span class="lead"
                                            >Picked by</span
                                        >{/if}
                                    {#each voters as v (v.voter_id)}<span
                                            class="pick"
                                            ><span class="vote" data-n={v.n}
                                                ><Orb
                                                    colors={look(v.voter_id)
                                                        .colors}
                                                    seed={look(v.voter_id).seed}
                                                    label="{nameOf(
                                                        v.voter_id,
                                                    )} picked this"
                                                /></span
                                            >{#if named}<span
                                                    class="pn"
                                                    aria-hidden="true"
                                                    >{nameOf(v.voter_id)}</span
                                                >{/if}</span
                                        >{/each}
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
                <p class="line">First to {game.target} points wins.</p>
                {#if !game.aiReady}<AiState me={me.id} {nameOf} {look} />{/if}
                {#if me.isHost}
                    <button
                        class="circ l solid"
                        class:wait={!game.aiReady}
                        type="button"
                        aria-label="Next round"
                        title="Next round"
                        aria-disabled={!game.aiReady}
                        onclick={() =>
                            game.aiReady
                                ? game.advanceAfterResult()
                                : flashHint('The next round waits for the AI.')}
                        ><Icon name="play" /></button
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
                <canvas class="cheer" aria-hidden="true" use:cheer></canvas>
                <h2>{winnersLine}</h2>
                <ol class="standings">
                    {#each standings as p (p.id)}
                        <li class:won={winnerIds.includes(p.id)}>
                            <Orb
                                colors={look(p.id).colors}
                                seed={look(p.id).seed}
                            />
                            <b>{nameOf(p.id)}</b>
                            <span class="p">{p.score}</span>
                        </li>
                    {/each}
                </ol>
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
                            title="Waiting for the host"
                            ><Icon name="wait" /></span
                        >
                    {/if}
                    <span style="width:44px" aria-hidden="true"></span>
                </div>
            {/if}
            {#if (game.phase === 'REVEAL' || game.phase === 'GUESSING') && game.answers.length > 0 && !game.hasAnswered('AI')}<p
                    class="note"
                >
                    No AI answer came this round: the device writing it dropped
                    out.
                </p>{/if}
            {#if joined && (game.phase !== 'LOBBY' || game.full)}
                {#if leftName}<p class="note" role="status">
                        {leftName} left. The game goes on.
                    </p>{/if}
                {@render outOfDate()}
                {#if game.lostLetters}{@render renamed()}{/if}
                {#if game.error}<p class="err" role="alert">
                        {game.error}
                    </p>{/if}
                {#if tapHint}<p class="hint" role="alert">{tapHint}</p>{/if}
            {/if}
        </div>
        {#if onTable && cardRules && panel}
            <CardTable
                rules={cardRules}
                players={tablePlayers}
                {panel}
                {matrix}
                bind:table
                bind:hand
                bind:asking
                bind:opened
                bind:up={cardUp}
            />
        {/if}
    
</main>
{#if rules}<HowToPlay onclose={() => (rules = false)} />{/if}
{#if gallery && cardRules}<CardGallery
        rules={cardRules}
        onclose={() => (gallery = false)}
    />{/if}
<div class="sr" aria-live="polite">{status}</div>
