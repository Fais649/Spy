import {
    ai,
    aiCapability,
    availableModels,
    type AiCapability,
    type ModelLoadProgress,
} from '@/services/AiEngine';
import {
    api,
    ApiError,
    setGuest,
    type RoundProgress,
    type RoundResult,
    type RoundState,
} from '@/services/api';
import { rtc } from '@/services/WebRTCService';
import { freePalette } from '@/spy/look';

// The game between the browsers. Phases and typing travel as websocket whispers between the devices (see
// WebRTCService); the host repeats where the game stands every few seconds. What must be trusted and must not
// get lost (question, answers with their authors, guesses, points) lives on the server per round, and every
// device compares with it every few seconds, so a lost message never stops a round.

export interface Player {
    id: string;
    name: string;
    isHost: boolean;
    score: number;
    modelReady: boolean;
    /** The model could not load on this device: plays as a human, never writes the AI's answer. */
    modelFailed?: boolean;
    /** Page version: 2 since 2026-12-26 (no WebRTC, phones without the model). Older pages send nothing here. */
    ver?: number;
    /** What the device can do with the model (pages from version 2 on). */
    cap?: AiCapability;
    /** Plays without the model on purpose (phone, or a computer without WebGPU while another device has it): ready, no error. */
    noModel?: boolean;
    /** The socket dropped (screen lock, network): still in the game for 20 s. */
    away?: boolean;
}

export const PAGE_VERSION = 2;

export interface Answer {
    id: number;
    text: string;
    authorId: string;
}

export type Ruleset = 'one' | 'all';
export type GamePhase =
    | 'LOBBY'
    | 'QUESTION'
    | 'ANSWERING'
    | 'REVEAL'
    | 'GUESSING'
    | 'ROUND_RESULT'
    | 'GAME_OVER';
export type GameEvent = {
    type:
        | 'joined'
        | 'typing'
        | 'answered'
        | 'guessed'
        | 'left'
        | 'timeup'
        | 'closed'
        | 'question';
    playerId?: string;
};

export const ANSWER_SECONDS = 60;
export const WIN_SCORE = 5;
export const MIN_PLAYERS_ALL = 3;
const PHASE_RANK: Record<GamePhase, number> = {
    LOBBY: 0,
    QUESTION: 1,
    ANSWERING: 2,
    REVEAL: 3,
    GUESSING: 4,
    ROUND_RESULT: 5,
    GAME_OVER: 6,
};
/** A page that has not said its version this long after it showed up is an old page (WebRTC): it must reload. */
const OLD_PAGE_MS = 6000;

export class GameEngine {
    players = $state<Player[]>([]);
    phase = $state<GamePhase>('LOBBY');
    roomId = $state<number | string>('');
    roomCode = $state('');
    askerId = $state<string | null>(null);
    currentQuestion = $state<string | null>(null);
    roundTimer = $state<number>(ANSWER_SECONDS);
    roundNumber = $state<number>(0);
    answers = $state<Answer[]>([]);
    shuffledAnswers = $state<Answer[]>([]);
    /** Who has answered this round according to the server (author ids, 'AI' included). */
    serverAnswered = $state<string[]>([]);

    /** Chosen by the host for the whole room. */
    settings = $state<{ model: string; ruleset: Ruleset }>({
        model: ai.currentModelId,
        ruleset: 'one',
    });
    /** Player id → palette index, given out by the host so no two orbs look alike. */
    palettes = $state<Record<string, number>>({});

    roundId = $state<number | null>(null);
    roundRuleset = $state<Ruleset>('one');
    fellBack = $state(false);
    voted = $state<string[]>([]);
    /** Who the server still expects a guess from (everyone guesses). */
    voters = $state<string[]>([]);
    myGuess = $state<number | null>(null);
    result = $state<RoundResult | null>(null);
    voteSecondsLeft = $state<number | null>(null);
    voteSecondsTotal = $state<number>(45);
    typing = $state<Record<string, number>>({});
    departed = $state<Player[]>([]);
    error = $state<string | null>(null);
    /** Players whose page is older than this one (they cannot hear it): they must reload. */
    oldPages = $state<string[]>([]);
    now = $state(Date.now());
    /** Just joined a room with others in it: the room's state is on its way (at most a few seconds). */
    catchingUp = $state(false);

    localPlayer = $state<Player>({
        id: '',
        name: localStorage.getItem('displayName') || '',
        isHost: false,
        score: 0,
        modelReady: false,
        ver: PAGE_VERSION,
    });

    modelLoadProgress = $state<number>(0);
    modelLoadMessage = $state<string>('');
    modelError = $state<string | null>(null);

    private timerInterval: ReturnType<typeof setInterval> | null = null;
    private timerEnd = 0;
    private voteInterval: ReturnType<typeof setInterval> | null = null;
    private syncInterval: ReturnType<typeof setInterval> | null = null;
    private revealTimer: ReturnType<typeof setTimeout> | null = null;
    private lastTypingSent = 0;
    private listeners = new Set<(e: GameEvent) => void>();
    private settingsHeard = false;
    private loadRequested = false;
    /** Host: points of players who dropped out, given back when the same guest comes back. */
    private pastScores: Record<string, number> = {};
    private aiGrace = false;
    private aiWritingRound: number | null = null;
    private capCheck: Promise<AiCapability> | null = null;
    private wasmWatch: ReturnType<typeof setInterval> | null = null;
    /** The last round whose points are in the scores (so a result is never counted twice). */
    private scoredRound = 0;
    private seenAt: Record<string, number> = {};
    private syncing = false;
    /** Who was in the room when the question came: a player who joins later does not hold the round up. */
    private roundPlayers: string[] = [];
    private lastSync = 0;

    on(fn: (e: GameEvent) => void) {
        this.listeners.add(fn);
        return () => this.listeners.delete(fn);
    }
    private emit(e: GameEvent) {
        this.listeners.forEach((fn) => fn(e));
    }

    get gameRunning() {
        return this.roundNumber > 0 && this.phase !== 'GAME_OVER';
    }
    /** Every device has finished trying to load the model (ready or failed). */
    get allPlayersReady(): boolean {
        return (
            this.players.length > 0 &&
            this.players.every((p) => p.modelReady || p.modelFailed)
        );
    }
    /** At least one device (with this page version) can write the AI's answer. */
    get someoneHasModel(): boolean {
        return this.players.some(
            (p) => p.modelReady && p.ver !== undefined && !p.away,
        );
    }
    /** Every device in the room plays without the model on purpose (phones only): a computer has to join. */
    get needsComputer(): boolean {
        const current = this.players.filter((p) => p.ver !== undefined);
        return (
            current.length > 0 &&
            current.every((p) => p.noModel) &&
            !current.some((p) => p.cap === 'wasm')
        );
    }
    /** Players still downloading the AI (for the lobby: who it waits for, in words). */
    get loadingPlayers(): Player[] {
        return this.players.filter(
            (p) => p.ver !== undefined && !p.modelReady && !p.modelFailed,
        );
    }
    /** Players who must reload: their page is older and cannot hear this one. */
    get reloadPlayers(): Player[] {
        return this.players.filter(
            (p) =>
                p.id !== this.localPlayer.id &&
                p.ver === undefined &&
                (this.oldPages.includes(p.id) ||
                    this.now - (this.seenAt[p.id] ?? this.now) > OLD_PAGE_MS),
        );
    }
    get isAsker() {
        return this.localPlayer.id === this.askerId;
    }
    /** Whether I pick an answer this round. */
    get iGuess() {
        // A player who dropped out of an Everyone-guesses vote and came back is no longer counted.
        if (this.roundRuleset === 'all')
            return (
                this.voters.length === 0 ||
                this.voters.includes(this.localPlayer.id)
            );
        return this.isAsker;
    }
    hasAnswered(id: string) {
        return (
            this.answers.some((a) => a.authorId === id) ||
            this.serverAnswered.includes(id)
        );
    }

    initRoom(
        room: { id: number; code: string },
        guest: { id: string; sig: string },
    ) {
        this.roomId = room.id;
        this.roomCode = room.code;
        this.localPlayer.id = guest.id;
        setGuest(guest.id, guest.sig);
        if (!this.players.some((p) => p.id === this.localPlayer.id))
            this.players.push(this.localPlayer);
        this.catchingUp = true; // until the presence channel says who is here
        setTimeout(() => (this.catchingUp = false), 8000);
        this.capability();
        if (!this.syncInterval) {
            let tick = 0;
            this.syncInterval = setInterval(() => {
                tick++;
                this.now = Date.now();
                if (this.localPlayer.isHost && tick % 4 === 0)
                    rtc.broadcast('SYNC_STATE', this.getSnapshot());
                // The server's round, every 2.5 s while a game runs: fills in whatever a lost message missed.
                if (this.gameRunning && tick % 2 === 0) this.syncFromServer();
                if (tick === 10 && !rtc.stateHeard) this.claimHostIfNone();
            }, 1250);
        }
    }

    /** Nobody hosts (the host's page is old or gone): the lowest id with this page version takes over, the same on every device. */
    private claimHostIfNone() {
        const current = this.players.filter(
            (p) => p.ver !== undefined && !p.away,
        );
        if (current.some((p) => p.isHost)) return;
        const next = [...current].sort((a, b) => a.id.localeCompare(b.id))[0];
        if (!next) return;
        next.isHost = true;
        if (next.id === this.localPlayer.id) {
            this.localPlayer.isHost = true;
            rtc.broadcast('SYNC_STATE', this.getSnapshot());
        }
    }

    // ---------- the AI model ----------
    private capability(): Promise<AiCapability> {
        this.capCheck ??= aiCapability().then(
            (c) => (this.localPlayer.cap = c),
        );
        return this.capCheck;
    }
    /** Another device has (or is about to have) the model, so a computer without WebGPU need not run it on the CPU. */
    private someoneElseCanRun(): boolean {
        return this.players.some(
            (p) =>
                p.id !== this.localPlayer.id &&
                !p.away &&
                (p.modelReady || (p.cap === 'webgpu' && !p.modelFailed)),
        );
    }
    private markNoModel() {
        this.modelError = null;
        this.modelLoadProgress = 0;
        const changed =
            !this.localPlayer.noModel ||
            !this.localPlayer.modelFailed ||
            this.localPlayer.modelReady;
        this.localPlayer.noModel = true;
        // "Failed" with noModel: plays as a human, ready, no error look.
        this.localPlayer.modelFailed = true;
        this.localPlayer.modelReady = false;
        if (changed)
            rtc.broadcast('MODEL_FAILED', {
                noModel: true,
                cap: this.localPlayer.cap,
            });
    }
    /** A computer without WebGPU waits while another device has the model, and steps in when none does. */
    private watchForWasm() {
        if (this.wasmWatch) return;
        this.wasmWatch = setInterval(() => {
            if (
                this.localPlayer.cap !== 'wasm' ||
                this.localPlayer.modelReady ||
                !this.localPlayer.noModel
            )
                return;
            if (!this.someoneElseCanRun()) this.startModelLoad();
        }, 3000);
    }
    /** The state of my model, for a device that may have missed the broadcast. */
    modelStateMessage(): { type: string; data: any } | null {
        if (this.localPlayer.modelReady)
            return { type: 'MODEL_READY', data: { cap: this.localPlayer.cap } };
        if (this.localPlayer.modelFailed)
            return {
                type: 'MODEL_FAILED',
                data: {
                    noModel: !!this.localPlayer.noModel,
                    cap: this.localPlayer.cap,
                },
            };
        return null;
    }

    async startModelLoad(): Promise<void> {
        this.loadRequested = true;
        const cap = await this.capability();
        if (cap === 'none') return this.markNoModel();
        if (cap === 'wasm') {
            this.watchForWasm();
            if (this.someoneElseCanRun()) return this.markNoModel();
        }
        if (
            ai.status === 'ready' &&
            ai.currentModelId === this.settings.model
        ) {
            this.markModelReady();
            return;
        }
        ai.setProgressCallback((p: ModelLoadProgress) => {
            this.modelLoadProgress = p.progress;
            this.modelLoadMessage = p.message;
            if (p.status === 'ready') this.markModelReady();
            else if (p.status === 'error') this.markModelFailed(p.message);
        });
        this.modelError = null;
        if (this.localPlayer.modelFailed || this.localPlayer.noModel) {
            this.localPlayer.modelFailed = false;
            this.localPlayer.noModel = false;
            rtc.broadcast('MODEL_LOADING', {});
        }
        try {
            if (
                ai.currentModelId !== this.settings.model ||
                ai.status === 'error'
            )
                await ai.switchModel(this.settings.model);
            else await ai.initModel();
        } catch (e) {
            console.error('[GameStore] model load failed', e);
            this.markModelFailed(e instanceof Error ? e.message : String(e));
        }
    }
    private markModelFailed(message: string) {
        this.modelError = message || 'failed';
        if (this.localPlayer.modelFailed) return;
        this.localPlayer.noModel = false;
        this.localPlayer.modelReady = false;
        this.localPlayer.modelFailed = true;
        rtc.broadcast('MODEL_FAILED', {});
    }
    private markModelReady() {
        this.localPlayer.modelReady = true;
        this.localPlayer.modelFailed = false;
        this.localPlayer.noModel = false;
        this.modelLoadProgress = 1;
        this.modelError = null;
        rtc.sendModelReady();
        // Ready in the middle of a round (after a reload): write the AI's answer if it is still missing and it is mine to write.
        if (
            this.phase === 'ANSWERING' &&
            this.currentQuestion &&
            !this.hasAnswered('AI')
        )
            this.generateAiAnswer(this.currentQuestion);
    }
    /** Non-hosts wait for the host's model choice before they download (or 4 s, whichever first). */
    waitForSettingsThenLoad() {
        if (this.localPlayer.isHost) return void this.startModelLoad();
        setTimeout(() => {
            if (!this.loadRequested) this.startModelLoad();
        }, 4000);
    }
    private applySettings(s: { model: string; ruleset: Ruleset }) {
        this.settingsHeard = true;
        const modelChanged = s.model !== this.settings.model;
        this.settings = { ...s };
        if (!availableModels.some((m) => m.id === s.model)) return;
        if (modelChanged || !this.loadRequested) {
            if (
                modelChanged &&
                this.localPlayer.modelReady &&
                ai.currentModelId !== s.model &&
                !this.localPlayer.noModel
            ) {
                this.localPlayer.modelReady = false;
                rtc.broadcast('MODEL_LOADING', {});
            }
            this.startModelLoad();
        }
    }
    setModel(id: string) {
        if (!this.localPlayer.isHost || this.gameRunning) return;
        this.applySettings({ ...this.settings, model: id });
        rtc.broadcast('SETTINGS', this.settings);
    }
    setRuleset(r: Ruleset) {
        if (!this.localPlayer.isHost || this.gameRunning) return;
        this.settings = { ...this.settings, ruleset: r };
        rtc.broadcast('SETTINGS', this.settings);
    }

    // ---------- players ----------
    addPlayer(player: Player) {
        if (player.id === this.localPlayer.id) return;
        const known = this.players.find((p) => p.id === player.id);
        if (!known) {
            const back = this.pastScores[player.id];
            this.seenAt[player.id] = Date.now();
            this.players.push({
                ...player,
                score: back ?? player.score,
                away: false,
            });
            this.departed = this.departed.filter((p) => p.id !== player.id);
            this.emit({ type: 'joined', playerId: player.id });
        } else {
            known.away = false;
            if (player.ver !== undefined) {
                // A device tells its card: the presence list only knew the name.
                Object.assign(known, {
                    name: player.name || known.name,
                    ver: player.ver,
                    cap: player.cap,
                    noModel: player.noModel,
                    modelReady: player.modelReady,
                    modelFailed: player.modelFailed,
                });
            }
        }
        if (player.ver !== undefined)
            this.oldPages = this.oldPages.filter((id) => id !== player.id);
        if (this.localPlayer.isHost) this.assignPalettes();
    }
    markOldPage(id: string) {
        const p = this.players.find((x) => x.id === id);
        if (p && p.ver === undefined && !this.oldPages.includes(id))
            this.oldPages = [...this.oldPages, id];
    }
    playerAway(id: string, away: boolean) {
        const p = this.players.find((x) => x.id === id);
        if (p) p.away = away;
    }
    playerBack(id: string) {
        this.playerAway(id, false);
        if (this.localPlayer.isHost)
            rtc.sendToPeer(id, 'SYNC_STATE', this.getSnapshot());
    }
    private assignPalettes() {
        let changed = false;
        for (const p of this.players) {
            if (this.palettes[p.id] === undefined) {
                this.palettes[p.id] = freePalette(
                    this.players
                        .map((q) => this.palettes[q.id])
                        .filter((x) => x !== undefined),
                );
                changed = true;
            }
        }
        if (changed) rtc.broadcast('PALETTES', $state.snapshot(this.palettes));
    }

    removePlayer(playerId: string) {
        const leaving = this.players.find((p) => p.id === playerId);
        if (!leaving || playerId === this.localPlayer.id) return;
        const wasWriter = this.getAiGeneratorId() === playerId;
        this.pastScores[playerId] = leaving.score;
        this.players = this.players.filter((p) => p.id !== playerId);
        if (this.roundNumber > 0)
            this.departed = [...this.departed, { ...leaving }];
        if (leaving.isHost && this.players.length > 0) {
            // The same choice on every device: a device with the model first, then the lowest id.
            const next = [...this.players].sort(
                (a, b) =>
                    Number(b.modelReady) - Number(a.modelReady) ||
                    a.id.localeCompare(b.id),
            )[0];
            next.isHost = true;
            if (next.id === this.localPlayer.id) this.localPlayer.isHost = true;
        }
        if (
            this.roundId &&
            !this.result &&
            ['ANSWERING', 'REVEAL', 'GUESSING'].includes(this.phase)
        ) {
            api.absent(this.roundId, playerId)
                .then((s) => this.applyState(s))
                .catch(() => {});
        }
        this.emit({ type: 'left', playerId });
        // The device writing the AI's answer is gone: the next device with the model writes it.
        if (
            (wasWriter || leaving.isHost) &&
            this.phase === 'ANSWERING' &&
            this.currentQuestion &&
            !this.hasAnswered('AI')
        ) {
            this.generateAiAnswer(this.currentQuestion);
        }
        if (this.phase === 'ANSWERING') this.checkAnswerCompletion();
        // The asker left before asking: the host starts the next round with someone else.
        if (
            this.phase === 'QUESTION' &&
            this.askerId === playerId &&
            this.localPlayer.isHost
        )
            this.nextRoundNow();
    }

    // ---------- rounds ----------
    private pickAsker(): string | null {
        const present = this.players.filter(
            (p) => !p.away && p.ver !== undefined,
        );
        const pool = present.length ? present : this.players;
        if (pool.length === 0) return null;
        const sorted = [...pool].sort((a, b) => a.id.localeCompare(b.id));
        const all = [...this.players].sort((a, b) => a.id.localeCompare(b.id));
        // The next one after the last asker in id order, skipping who is away.
        const start = all.findIndex((p) => p.id === this.askerId);
        for (let i = 1; i <= all.length; i++) {
            const cand = all[(start + i + all.length) % all.length];
            if (sorted.some((p) => p.id === cand.id)) return cand.id;
        }
        return sorted[0].id;
    }

    /**
     * Who writes the AI's answer: the host if its device has the model (also when the host asks), else a computer
     * with the model (WebGPU first, lowest id). Every device computes the same from the same player list.
     */
    private getAiGeneratorId(): string | null {
        const ready = this.players.filter(
            (p) => p.modelReady && p.ver !== undefined && !p.away,
        );
        if (ready.length === 0) return null;
        const host = ready.find((p) => p.isHost);
        if (host) return host.id;
        const rank = (p: Player) =>
            p.cap === 'webgpu' ? 0 : p.cap === 'wasm' ? 1 : 2;
        return [...ready].sort(
            (a, b) => rank(a) - rank(b) || a.id.localeCompare(b.id),
        )[0].id;
    }

    private resetRound() {
        this.answers = [];
        this.shuffledAnswers = [];
        this.serverAnswered = [];
        this.currentQuestion = null;
        this.roundId = null;
        this.fellBack = false;
        this.voted = [];
        this.voters = [];
        this.myGuess = null;
        this.result = null;
        this.voteSecondsLeft = null;
        this.typing = {};
        this.departed = [];
        this.error = null;
        this.aiGrace = false;
        this.stopTimer();
        this.stopVoteClock();
        if (this.revealTimer) clearTimeout(this.revealTimer);
        this.revealTimer = null;
    }

    startGame() {
        if (!this.localPlayer.isHost) return;
        this.nextRoundNow();
    }
    /** Host: the next round, with the asker chosen here and sent along, so every device agrees. */
    private nextRoundNow() {
        const askerId = this.pickAsker();
        this.startNewRound(this.roundNumber + 1, askerId);
        rtc.broadcast('NEXT_ROUND', { roundNumber: this.roundNumber, askerId });
    }

    startNewRound(roundNumber: number, askerId: string | null) {
        this.roundNumber = roundNumber;
        this.resetRound();
        this.askerId = askerId;
        this.roundRuleset = this.settings.ruleset;
        this.phase = 'QUESTION';
    }

    async submitQuestion(text: string) {
        if (!text.trim() || !this.isAsker || this.phase !== 'QUESTION') return;
        this.error = null;
        try {
            const r = await api.createRound(
                this.roomCode,
                text,
                this.settings.ruleset,
                this.players.map((p) => p.id),
            );
            this.roundId = r.round_id;
            this.roundRuleset = r.ruleset;
            this.fellBack = r.fell_back;
        } catch (e) {
            this.error = 'The round could not start. Try again.';
            console.error(e);
            return;
        }
        this.currentQuestion = text;
        this.answers = [];
        this.roundPlayers = this.players.map((p) => p.id);
        this.phase = 'ANSWERING';
        this.startWithEndTime(Date.now() + ANSWER_SECONDS * 1000);
        rtc.broadcast('PREPARE_QUESTION', {
            question: text,
            roundId: this.roundId,
            ruleset: this.roundRuleset,
            fellBack: this.fellBack,
            roundNumber: this.roundNumber,
        });
        this.emit({ type: 'question', playerId: this.localPlayer.id });
        this.generateAiAnswer(text);
    }

    /** Enter an open round (from the asker's message or from the server). */
    private enterRound(r: {
        roundId: number;
        question: string;
        askerId: string;
        ruleset: Ruleset;
        fellBack: boolean;
        secondsLeft: number;
        roundNumber?: number;
    }) {
        this.resetRound();
        if (r.roundNumber) this.roundNumber = r.roundNumber;
        else if (this.roundNumber === 0) this.roundNumber = 1;
        this.currentQuestion = r.question;
        this.roundId = r.roundId;
        this.roundRuleset = r.ruleset;
        this.fellBack = r.fellBack;
        this.askerId = r.askerId;
        this.roundPlayers = this.players.map((p) => p.id);
        this.phase = 'ANSWERING';
        this.startWithEndTime(Date.now() + r.secondsLeft * 1000);
        this.emit({ type: 'question', playerId: r.askerId });
        this.generateAiAnswer(r.question);
    }

    private async generateAiAnswer(question: string) {
        if (
            !this.localPlayer.modelReady ||
            this.getAiGeneratorId() !== this.localPlayer.id
        )
            return;
        if (this.roundId === null || this.aiWritingRound === this.roundId)
            return;
        const round = this.roundId;
        this.aiWritingRound = round;
        let text: string;
        try {
            text =
                (await ai.generateAnswer(question)).trim().slice(0, 190) ||
                '...';
        } catch (err) {
            console.error('[GameStore] generateAiAnswer failed:', err);
            text = 'honestly no idea';
        }
        try {
            const { answer_id } = await api.answer(round, text, true);
            if (round !== this.roundId) return;
            this.pushAnswer({ id: answer_id, text, authorId: 'AI' });
            rtc.broadcast('AI_ANSWER', { id: answer_id, text });
        } catch (e) {
            console.error('[GameStore] AI answer refused', e);
        }
    }

    async submitAnswer(text: string) {
        if (!text.trim() || this.roundId === null) return;
        this.error = null;
        try {
            const { answer_id } = await api.answer(this.roundId, text);
            this.pushAnswer({
                id: answer_id,
                text,
                authorId: this.localPlayer.id,
            });
            rtc.broadcast('SUBMIT_ANSWER', { id: answer_id, text });
            this.emit({ type: 'answered', playerId: this.localPlayer.id });
        } catch (e) {
            if (
                e instanceof ApiError &&
                e.status === 409 &&
                e.body?.message === 'already answered'
            ) {
                this.syncFromServer();
                return;
            }
            this.error =
                e instanceof ApiError && e.status === 409
                    ? 'Too late: the answers are closed.'
                    : 'Your answer did not arrive. Try again.';
            this.syncFromServer();
        }
    }

    private pushAnswer(a: Answer) {
        const same = this.answers.find((x) => x.id === a.id);
        if (same) {
            // Known from the server without its author: now the author is known too.
            if (!same.authorId) same.authorId = a.authorId;
            return this.checkAnswerCompletion();
        }
        if (a.authorId && this.answers.some((x) => x.authorId === a.authorId))
            return;
        this.answers.push(a);
        this.checkAnswerCompletion();
    }

    sendTyping() {
        this.typing[this.localPlayer.id] = Date.now();
        if (Date.now() - this.lastTypingSent < 1200) return;
        this.lastTypingSent = Date.now();
        rtc.broadcast('TYPING', {});
    }

    private startWithEndTime(endTime: number) {
        this.stopTimer();
        this.timerEnd = endTime;
        this.roundTimer = Math.max(0, Math.ceil((endTime - Date.now()) / 1000));
        this.timerInterval = setInterval(() => {
            const remaining = Math.max(
                0,
                Math.ceil((this.timerEnd - Date.now()) / 1000),
            );
            this.roundTimer = remaining;
            if (
                remaining <= 0 &&
                !this.aiGrace &&
                this.phase === 'ANSWERING' &&
                this.getAiGeneratorId() &&
                !this.hasAnswered('AI')
            ) {
                // The AI is still writing (slow device, or it took over from a player who left): wait up to 30 s more.
                this.aiGrace = true;
                this.timerEnd = Date.now() + 30_000;
                return;
            }
            if (remaining <= 0) {
                this.stopTimer();
                this.emit({ type: 'timeup' });
                this.endAnsweringPhase();
            }
        }, 250);
    }
    private stopTimer() {
        if (this.timerInterval) clearInterval(this.timerInterval);
        this.timerInterval = null;
    }

    private checkAnswerCompletion() {
        if (this.phase !== 'ANSWERING') return;
        const humans = this.players.filter(
            (p) =>
                p.id !== this.askerId &&
                !p.away &&
                (this.roundPlayers.length === 0 ||
                    this.roundPlayers.includes(p.id)),
        );
        const done = humans.every((p) => this.hasAnswered(p.id));
        const aiDone = this.hasAnswered('AI') || !this.getAiGeneratorId();
        if (humans.length > 0 && done && aiDone) this.endAnsweringPhase();
    }

    private shuffle(list: Answer[]) {
        return [...list].sort(() => Math.random() - 0.5);
    }

    private toReveal() {
        if (this.phase !== 'ANSWERING') return;
        this.stopTimer();
        this.shuffledAnswers = this.shuffle(this.answers);
        this.phase = 'REVEAL';
        if (this.revealTimer) clearTimeout(this.revealTimer);
        this.revealTimer = setTimeout(() => this.beginGuessing(), 5000);
        // The full list of answers, with texts, comes from the server.
        this.syncFromServer();
    }

    private endAnsweringPhase() {
        if (this.phase !== 'ANSWERING') return;
        this.toReveal();
        rtc.broadcast('END_ANSWERING', { roundId: this.roundId });
    }

    private async beginGuessing() {
        if (
            (this.phase !== 'REVEAL' && this.phase !== 'ANSWERING') ||
            this.roundId === null
        )
            return;
        if (this.phase === 'ANSWERING') {
            this.stopTimer();
            this.shuffledAnswers = this.shuffle(this.answers);
        }
        if (this.revealTimer) clearTimeout(this.revealTimer);
        this.revealTimer = null;
        this.phase = 'GUESSING';
        this.voteSecondsTotal = this.roundRuleset === 'all' ? 45 : 600;
        try {
            this.applyState(await api.voting(this.roundId));
        } catch (e) {
            console.error(e);
        }
        this.startVoteClock();
        this.syncFromServer();
    }

    private startVoteClock() {
        this.stopVoteClock();
        this.voteInterval = setInterval(() => {
            if (this.voteSecondsLeft !== null)
                this.voteSecondsLeft = Math.max(0, this.voteSecondsLeft - 1);
            if (this.roundId !== null && this.voteSecondsLeft === 0) {
                api.state(this.roundId)
                    .then((s) => this.applyState(s))
                    .catch(() => {});
            }
        }, 1000);
    }
    private stopVoteClock() {
        if (this.voteInterval) clearInterval(this.voteInterval);
        this.voteInterval = null;
    }

    private applyState(s: RoundState) {
        if (s.closed) return this.applyResult(s.result);
        if (s.round_id !== this.roundId) return;
        this.voted = Array.from(new Set([...this.voted, ...s.voted]));
        this.voters = s.voters;
        if (this.myGuess === null && s.voted.includes(this.localPlayer.id))
            this.myGuess = -1; // voted before a reload; the pick stays secret
        if (s.seconds_left !== null && s.seconds_left !== undefined)
            this.voteSecondsLeft = s.seconds_left;
    }

    /** Joined a room with others in it: ask the server at once, and stop waiting for the host after 4 s. */
    arrived(alone: boolean) {
        if (alone) return void (this.catchingUp = false);
        if (!rtc.stateHeard) this.catchingUp = true;
        this.lastSync = 0;
        this.syncFromServer();
        setTimeout(() => (this.catchingUp = false), 4000);
    }

    /** Compare with the server's latest round of this room and fill in whatever a lost message missed. */
    async syncFromServer() {
        if (!this.roomCode || this.syncing) return;
        if (Date.now() - this.lastSync < 600) return;
        this.syncing = true;
        this.lastSync = Date.now();
        try {
            const { round } = await api.latest(this.roomCode);
            if (round) this.applyServerRound(round);
        } catch {
            /* offline: next time */
        } finally {
            this.syncing = false;
        }
    }

    private applyServerRound(round: RoundState) {
        if (round.closed) {
            // The round I am in has closed: show the result.
            if (round.result.round_id === this.roundId && !this.result)
                this.applyResult(round.result);
            return;
        }
        const p = round as RoundProgress;
        if (p.round_id !== this.roundId) {
            const newer = this.roundId === null || p.round_id > this.roundId;
            // An open round from an earlier, abandoned game does not pull a lobby back in.
            const live =
                p.answer_seconds_left > 0 ||
                (p.voting && (p.seconds_left ?? 0) > 0);
            if (!newer || !(live || this.gameRunning)) return;
            this.enterRound({
                roundId: p.round_id,
                question: p.question,
                askerId: p.asker_id,
                ruleset: p.ruleset,
                fellBack: p.fell_back,
                secondsLeft: p.answer_seconds_left,
            });
            this.catchingUp = false;
        }
        if (p.round_id !== this.roundId) return;
        this.serverAnswered = p.answered;
        for (const a of p.answers) {
            const mine = a.id === p.mine;
            const known = this.answers.find((x) => x.id === a.id);
            if (!known)
                this.answers.push({
                    id: a.id,
                    text: a.text,
                    authorId: mine ? this.localPlayer.id : '',
                });
            else if (mine) known.authorId = this.localPlayer.id;
        }
        // The device that writes the AI's answer changed (reload, screen lock): write it if it is missing.
        if (
            this.phase === 'ANSWERING' &&
            !p.answered.includes('AI') &&
            this.currentQuestion
        )
            this.generateAiAnswer(this.currentQuestion);
        if (this.phase === 'ANSWERING') {
            if (
                Math.abs(
                    this.timerEnd - (Date.now() + p.answer_seconds_left * 1000),
                ) > 3000 &&
                !this.aiGrace
            )
                this.startWithEndTime(
                    Date.now() + p.answer_seconds_left * 1000,
                );
            if (p.voting) this.beginGuessing();
            else this.checkAnswerCompletion();
        } else if (this.phase === 'REVEAL') {
            if (p.voting) this.beginGuessing();
            for (const a of this.answers)
                if (!this.shuffledAnswers.some((x) => x.id === a.id))
                    this.shuffledAnswers.push(a);
        } else if (this.phase === 'GUESSING') {
            for (const a of this.answers)
                if (!this.shuffledAnswers.some((x) => x.id === a.id))
                    this.shuffledAnswers.push(a);
            this.applyState(p);
        }
    }

    /** May I pick this answer? Not my own, and only when I guess this round. */
    canPick(a: Answer) {
        return (
            this.phase === 'GUESSING' &&
            this.iGuess &&
            this.myGuess === null &&
            a.authorId !== this.localPlayer.id
        );
    }

    async guess(answerId: number) {
        const a = this.shuffledAnswers.find((x) => x.id === answerId);
        if (!a || !this.canPick(a) || this.roundId === null) return;
        this.myGuess = answerId;
        this.error = null;
        try {
            this.applyState(await api.guess(this.roundId, answerId));
            this.emit({ type: 'guessed', playerId: this.localPlayer.id });
        } catch (e) {
            this.myGuess = null;
            const err = e instanceof ApiError ? e.body?.error : null;
            if (e instanceof ApiError && e.status === 403) {
                this.error =
                    'You left during this vote, so it goes on without you. You play again next round.';
                return;
            }
            if (e instanceof ApiError && e.status === 409) {
                api.state(this.roundId)
                    .then((s) => this.applyState(s))
                    .catch(() => {});
                if (e.body?.message === 'already guessed')
                    return void (this.myGuess = -1);
            }
            this.error =
                err === 'own_answer'
                    ? 'You cannot pick your own answer.'
                    : 'Your guess did not arrive. Try again.';
        }
    }

    onGuessMade(e: { round_id: number; voter_id: string }) {
        if (e.round_id !== this.roundId || this.voted.includes(e.voter_id))
            return;
        this.voted = [...this.voted, e.voter_id];
        this.emit({ type: 'guessed', playerId: e.voter_id });
    }

    applyResult(result: RoundResult, addPoints = true) {
        if (this.roundId !== null && result.round_id !== this.roundId) return;
        if (this.result?.round_id === result.round_id) return;
        this.stopVoteClock();
        this.stopTimer();
        if (this.revealTimer) clearTimeout(this.revealTimer);
        this.result = result;
        this.roundId = result.round_id;
        if (addPoints && result.round_id > this.scoredRound) {
            for (const [id, pts] of Object.entries(result.points)) {
                const p = this.players.find((x) => x.id === id);
                if (p) p.score += pts;
                if (id === this.localPlayer.id && p !== this.localPlayer)
                    this.localPlayer.score += pts;
            }
            this.scoredRound = result.round_id;
        }
        this.voted = result.guesses.map((g) => g.voter_id);
        this.phase = 'ROUND_RESULT';
        this.emit({ type: 'closed' });
    }

    advanceAfterResult() {
        if (!this.localPlayer.isHost) return;
        if (this.players.some((p) => p.score >= WIN_SCORE)) {
            this.phase = 'GAME_OVER';
            rtc.broadcast('GAME_OVER', {});
        } else {
            this.nextRoundNow();
        }
    }

    private resetGame() {
        this.players.forEach((p) => (p.score = 0));
        this.localPlayer.score = 0;
        this.roundNumber = 0;
        this.phase = 'LOBBY';
        this.resetRound();
    }
    newGame() {
        if (!this.localPlayer.isHost) return;
        this.resetGame();
        rtc.broadcast('NEW_GAME', {});
    }

    /** The device that answers a newcomer's STATE_PLEASE: the host, or (when the host is the one asking) the lowest id. */
    private iAnswerStateFor(requester: string) {
        const host = this.players.find((p) => p.isHost && !p.away);
        if (host && host.id !== requester)
            return host.id === this.localPlayer.id;
        const others = this.players
            .filter((p) => p.id !== requester && p.ver !== undefined)
            .sort((a, b) => a.id.localeCompare(b.id));
        return others[0]?.id === this.localPlayer.id;
    }

    /** The host's view of the game, repeated every few seconds: take what is newer than mine. */
    private applySnapshot(d: any, senderId: string) {
        rtc.stateHeard = true;
        this.catchingUp = false;
        const senderHosts = (d.players || []).some(
            (p: Player) => p.id === senderId && p.isHost,
        );
        // Two devices think they host (after a reconnect): the lower id keeps it.
        if (
            this.localPlayer.isHost &&
            senderHosts &&
            senderId.localeCompare(this.localPlayer.id) > 0
        )
            return;
        if (this.localPlayer.isHost && !senderHosts) return;
        this.palettes = d.palettes || this.palettes;
        // Players: the host's cards and scores; nobody is removed here (presence decides that).
        for (const hp of (d.players || []) as Player[]) {
            if (hp.id === this.localPlayer.id) {
                this.localPlayer.isHost = !!hp.isHost;
                continue;
            }
            const p = this.players.find((x) => x.id === hp.id);
            if (!p) {
                // Only players the presence channel knows: the host's list can still hold someone who just left.
                if (!rtc.members.has(hp.id)) continue;
                this.seenAt[hp.id] = Date.now();
                this.players.push({ ...hp, away: hp.away ?? false });
            } else {
                p.isHost = !!hp.isHost;
                if (hp.name) p.name = hp.name;
                if (hp.ver !== undefined && p.ver === undefined)
                    Object.assign(p, {
                        ver: hp.ver,
                        cap: hp.cap,
                        noModel: hp.noModel,
                        modelReady: hp.modelReady,
                        modelFailed: hp.modelFailed,
                    });
            }
        }
        if (
            !(d.players || []).some((p: Player) => p.id === this.localPlayer.id)
        )
            this.localPlayer.isHost = false;
        const sender = this.players.find((x) => x.id === senderId);
        if (
            sender &&
            (d.players || []).some((p: Player) => p.id === senderId && p.isHost)
        )
            sender.isHost = true;
        if ((d.scoredRound ?? 0) >= this.scoredRound) {
            for (const hp of (d.players || []) as Player[]) {
                const p =
                    hp.id === this.localPlayer.id
                        ? this.localPlayer
                        : this.players.find((x) => x.id === hp.id);
                if (p) p.score = hp.score;
            }
            this.scoredRound = d.scoredRound ?? 0;
        }
        if (
            d.settings &&
            (d.settings.model !== this.settings.model ||
                d.settings.ruleset !== this.settings.ruleset ||
                !this.loadRequested)
        )
            this.applySettings(d.settings);

        // Where the game stands: a new game, a newer round, or a later phase of the same round.
        const newGame =
            (d.roundNumber ?? 0) < this.roundNumber &&
            (d.phase === 'LOBBY' || d.roundNumber === 0);
        const newerRound = (d.roundNumber ?? 0) > this.roundNumber;
        const sameRoundAhead =
            d.roundNumber === this.roundNumber &&
            PHASE_RANK[d.phase as GamePhase] > PHASE_RANK[this.phase];
        if (newGame) return void this.resetGame();
        if (!newerRound && !sameRoundAhead) return;
        if (d.phase === 'LOBBY') return;
        if (d.phase === 'GAME_OVER') return void (this.phase = 'GAME_OVER');
        if (
            d.phase === 'QUESTION' ||
            d.roundId === null ||
            d.roundId === undefined
        ) {
            this.startNewRound(d.roundNumber, d.askerId ?? null);
            return;
        }
        if (d.roundId !== this.roundId) {
            this.resetRound();
            this.roundNumber = d.roundNumber;
            this.roundId = d.roundId;
            this.askerId = d.askerId;
            this.currentQuestion = d.currentQuestion;
            this.roundRuleset = d.roundRuleset ?? 'one';
            this.phase = 'ANSWERING';
            for (const a of (d.answers || []) as Answer[])
                if (!this.answers.some((x) => x.id === a.id))
                    this.answers.push(a);
            this.startWithEndTime(Date.now() + ANSWER_SECONDS * 1000);
        } else {
            this.roundNumber = d.roundNumber;
        }
        // The server says the rest (time left, answers, votes, result).
        this.lastSync = 0;
        this.syncFromServer();
    }

    // ---------- messages from the other devices ----------
    handlePeerMessage(payload: { type: string; data: any; senderId: string }) {
        const d = payload.data ?? {};
        if (!payload.senderId) return;
        const sender = this.players.find((p) => p.id === payload.senderId);
        if (sender) sender.away = false;
        switch (payload.type) {
            case 'SYNC_PLAYER':
                this.addPlayer({ ...d, id: payload.senderId });
                break;
            case 'STATE_PLEASE':
                if (this.iAnswerStateFor(payload.senderId))
                    rtc.sendToPeer(
                        payload.senderId,
                        'SYNC_STATE',
                        this.getSnapshot(),
                    );
                rtc.introduce(payload.senderId);
                break;
            case 'SYNC_STATE':
                this.applySnapshot(d, payload.senderId);
                break;
            case 'SETTINGS':
                this.applySettings(d);
                break;
            case 'PALETTES':
                this.palettes = d;
                break;
            case 'MODEL_READY': {
                const p = this.players.find((pl) => pl.id === payload.senderId);
                if (p) {
                    p.modelReady = true;
                    p.modelFailed = false;
                    p.noModel = false;
                    if (d.cap) p.cap = d.cap;
                }
                break;
            }
            case 'MODEL_LOADING': {
                const p = this.players.find((pl) => pl.id === payload.senderId);
                if (p) {
                    p.modelReady = false;
                    p.modelFailed = false;
                    p.noModel = false;
                }
                break;
            }
            case 'MODEL_FAILED': {
                const p = this.players.find((pl) => pl.id === payload.senderId);
                if (p) {
                    p.modelReady = false;
                    p.modelFailed = true;
                    p.noModel = !!d.noModel;
                    if (d.cap) p.cap = d.cap;
                }
                break;
            }
            case 'START_GAME':
            case 'NEXT_ROUND':
                if (
                    (d.roundNumber ?? this.roundNumber + 1) <=
                        this.roundNumber &&
                    this.phase === 'QUESTION'
                )
                    break;
                this.startNewRound(
                    d.roundNumber ?? this.roundNumber + 1,
                    d.askerId ?? null,
                );
                break;
            case 'PREPARE_QUESTION':
                if (d.roundId === this.roundId) break;
                this.enterRound({
                    roundId: d.roundId,
                    question: d.question,
                    askerId: payload.senderId,
                    ruleset: d.ruleset ?? 'one',
                    fellBack: !!d.fellBack,
                    secondsLeft: ANSWER_SECONDS,
                    roundNumber: d.roundNumber,
                });
                break;
            case 'TYPING':
                this.typing[payload.senderId] = Date.now();
                this.emit({ type: 'typing', playerId: payload.senderId });
                break;
            case 'SUBMIT_ANSWER':
                this.pushAnswer({
                    id: d.id,
                    text: d.text,
                    authorId: payload.senderId,
                });
                this.emit({ type: 'answered', playerId: payload.senderId });
                break;
            case 'AI_ANSWER':
                this.pushAnswer({ id: d.id, text: d.text, authorId: 'AI' });
                break;
            case 'END_ANSWERING':
                if (
                    this.phase === 'ANSWERING' &&
                    (d.roundId === undefined || d.roundId === this.roundId)
                )
                    this.toReveal();
                break;
            case 'GAME_OVER':
                this.phase = 'GAME_OVER';
                break;
            case 'NEW_GAME':
                this.resetGame();
                break;
            case 'LEFT':
                this.removePlayer(payload.senderId);
                break;
        }
    }

    getSnapshot() {
        return {
            phase: this.phase,
            askerId: this.askerId,
            currentQuestion: this.currentQuestion,
            roundNumber: this.roundNumber,
            roundId: this.roundId,
            roundRuleset: this.roundRuleset,
            // Answers with their authors stay off the wire before the result: the server sends the texts.
            answers: [],
            players: $state.snapshot(this.players),
            settings: $state.snapshot(this.settings),
            palettes: $state.snapshot(this.palettes),
            scoredRound: this.scoredRound,
        };
    }
}

export const game = new GameEngine();
