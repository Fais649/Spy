import { ai, aiCapability, availableModels, type AiCapability, type ModelLoadProgress } from '@/services/AiEngine';
import { api, ApiError, setGuest, type RoundResult, type RoundState } from '@/services/api';
import { rtc } from '@/services/WebRTCService';
import { freePalette } from '@/spy/look';

// The game between the browsers. Phases, timers and typing travel peer to peer (WebRTC); what must be trusted
// (answers with their authors, guesses, points) lives on the server per round, see RoundController.

export interface Player {
    id: string;
    name: string;
    isHost: boolean;
    score: number;
    modelReady: boolean;
    /** The model could not load on this device: plays as a human, never writes the AI's answer. */
    modelFailed?: boolean;
    /** Page version: 2 since phones stopped loading the model. Older pages send nothing here. */
    ver?: number;
    /** What the device can do with the model (pages from version 2 on). */
    cap?: AiCapability;
    /** Plays without the model on purpose (phone, or a computer without WebGPU while another device has it): ready, no error. */
    noModel?: boolean;
}

export const PAGE_VERSION = 2;

export interface Answer {
    id: number;
    text: string;
    authorId: string;
}

export type Ruleset = 'one' | 'all';
export type GamePhase = 'LOBBY' | 'QUESTION' | 'ANSWERING' | 'REVEAL' | 'GUESSING' | 'ROUND_RESULT' | 'GAME_OVER';
export type GameEvent = { type: 'joined' | 'typing' | 'answered' | 'guessed' | 'left' | 'timeup' | 'closed' | 'question'; playerId?: string };

export const ANSWER_SECONDS = 60;
export const WIN_SCORE = 5;
export const MIN_PLAYERS_ALL = 3;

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

    /** Chosen by the host for the whole room. */
    settings = $state<{ model: string; ruleset: Ruleset }>({ model: ai.currentModelId, ruleset: 'one' });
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

    localPlayer = $state<Player>({ id: '', name: localStorage.getItem('displayName') || '', isHost: false, score: 0, modelReady: false, ver: PAGE_VERSION });

    modelLoadProgress = $state<number>(0);
    modelLoadMessage = $state<string>('');
    modelError = $state<string | null>(null);

    private receivedAcks = new Set<string>();
    private timerInterval: ReturnType<typeof setInterval> | null = null;
    private voteInterval: ReturnType<typeof setInterval> | null = null;
    private lastTypingSent = 0;
    private listeners = new Set<(e: GameEvent) => void>();
    private settingsHeard = false;
    /** Host: points of players who dropped out, given back when the same guest comes back. */
    private pastScores: Record<string, number> = {};
    private aiGrace = false;
    private aiWritingRound: number | null = null;
    private capCheck: Promise<AiCapability> | null = null;
    private wasmWatch: ReturnType<typeof setInterval> | null = null;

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
        return this.players.length > 0 && this.players.every((p) => p.modelReady || p.modelFailed);
    }
    /** At least one device can write the AI's answer. */
    get someoneHasModel(): boolean {
        return this.players.some((p) => p.modelReady);
    }
    /** Every device in the room plays without the model on purpose (phones only): a computer has to join. */
    get needsComputer(): boolean {
        return this.players.length > 0 && this.players.every((p) => p.noModel) && !this.players.some((p) => p.cap === 'wasm');
    }
    get isAsker() {
        return this.localPlayer.id === this.askerId;
    }
    /** Whether I pick an answer this round. */
    get iGuess() {
        // A player who dropped out of an Everyone-guesses vote and came back is no longer counted.
        if (this.roundRuleset === 'all') return this.voters.length === 0 || this.voters.includes(this.localPlayer.id);
        return this.isAsker;
    }

    initRoom(room: { id: number; code: string }, guest: { id: string; sig: string }) {
        this.roomId = room.id;
        this.roomCode = room.code;
        this.localPlayer.id = guest.id;
        setGuest(guest.id, guest.sig);
        if (!this.players.some((p) => p.id === this.localPlayer.id)) this.players.push(this.localPlayer);
    }

    // ---------- the AI model ----------
    private capability(): Promise<AiCapability> {
        this.capCheck ??= aiCapability().then((c) => (this.localPlayer.cap = c));
        return this.capCheck;
    }
    /** Another device has (or is about to have) the model, so a computer without WebGPU need not run it on the CPU. */
    private someoneElseCanRun(): boolean {
        return this.players.some(
            (p) => p.id !== this.localPlayer.id && (p.modelReady || (p.cap === 'webgpu' && !p.modelFailed) || (p.ver === undefined && !p.modelFailed)),
        );
    }
    private markNoModel() {
        this.modelError = null;
        this.modelLoadProgress = 0;
        const changed = !this.localPlayer.noModel || !this.localPlayer.modelFailed || this.localPlayer.modelReady;
        this.localPlayer.noModel = true;
        // Older pages know only "failed": for them that means plays as a human, ready.
        this.localPlayer.modelFailed = true;
        this.localPlayer.modelReady = false;
        if (changed) rtc.broadcast('MODEL_FAILED', { noModel: true, cap: this.localPlayer.cap });
    }
    /** A computer without WebGPU waits while another device has the model, and steps in when none does. */
    private watchForWasm() {
        if (this.wasmWatch) return;
        this.wasmWatch = setInterval(() => {
            if (this.localPlayer.cap !== 'wasm' || this.localPlayer.modelReady || !this.localPlayer.noModel) return;
            if (!this.someoneElseCanRun()) this.startModelLoad();
        }, 3000);
    }
    /** The state of my model, for a peer whose link just opened (it may have missed the broadcast). */
    modelStateMessage(): { type: string; data: any } | null {
        if (this.localPlayer.modelReady) return { type: 'MODEL_READY', data: { cap: this.localPlayer.cap } };
        if (this.localPlayer.modelFailed) return { type: 'MODEL_FAILED', data: { noModel: !!this.localPlayer.noModel, cap: this.localPlayer.cap } };
        return null;
    }

    async startModelLoad(): Promise<void> {
        const cap = await this.capability();
        if (cap === 'none') return this.markNoModel();
        if (cap === 'wasm') {
            this.watchForWasm();
            if (this.someoneElseCanRun()) return this.markNoModel();
        }
        if (ai.status === 'ready' && ai.currentModelId === this.settings.model) {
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
        if (this.localPlayer.modelFailed) {
            this.localPlayer.modelFailed = false;
            this.localPlayer.noModel = false;
            rtc.broadcast('MODEL_LOADING', {});
        }
        try {
            if (ai.currentModelId !== this.settings.model || ai.status === 'error') await ai.switchModel(this.settings.model);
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
    }
    /** Non-hosts wait for the host's model choice before they download (or 4 s, whichever first). */
    waitForSettingsThenLoad() {
        if (this.localPlayer.isHost) return void this.startModelLoad();
        setTimeout(() => {
            if (!this.settingsHeard) this.startModelLoad();
        }, 4000);
    }
    private applySettings(s: { model: string; ruleset: Ruleset }) {
        this.settingsHeard = true;
        const modelChanged = s.model !== this.settings.model || !this.localPlayer.modelReady;
        this.settings = { ...s };
        if (modelChanged && availableModels.some((m) => m.id === s.model)) {
            if ((ai.currentModelId !== s.model || ai.status !== 'ready') && !this.localPlayer.noModel) {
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
        if (!this.players.some((p) => p.id === player.id)) {
            const back = this.pastScores[player.id];
            this.players.push({ ...player, score: back ?? player.score });
            this.departed = this.departed.filter((p) => p.id !== player.id);
            if (back !== undefined && this.localPlayer.isHost) setTimeout(() => rtc.sendToPeer(player.id, 'SYNC_STATE', this.getSnapshot()), 300);
            this.emit({ type: 'joined', playerId: player.id });
        } else if (player.ver !== undefined && player.id !== this.localPlayer.id) {
            // A newer page tells its model state with its details; the presence list only knew the name.
            const p = this.players.find((x) => x.id === player.id)!;
            Object.assign(p, { ver: player.ver, cap: player.cap, noModel: player.noModel, modelReady: player.modelReady, modelFailed: player.modelFailed });
        }
        if (this.localPlayer.isHost) this.assignPalettes();
    }
    private assignPalettes() {
        let changed = false;
        for (const p of this.players) {
            if (this.palettes[p.id] === undefined) {
                this.palettes[p.id] = freePalette(this.players.map((q) => this.palettes[q.id]).filter((x) => x !== undefined));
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
        if (this.roundNumber > 0) this.departed = [...this.departed, { ...leaving }];
        if (leaving.isHost && this.players.length > 0) {
            // The same choice on every device: a device with the model first, then the lowest id.
            const next = [...this.players].sort((a, b) => Number(b.modelReady) - Number(a.modelReady) || a.id.localeCompare(b.id))[0];
            next.isHost = true;
            if (next.id === this.localPlayer.id) this.localPlayer.isHost = true;
        }
        if (this.roundId && !this.result && ['ANSWERING', 'REVEAL', 'GUESSING'].includes(this.phase)) {
            api.absent(this.roundId, playerId).then((s) => this.applyState(s)).catch(() => {});
        }
        this.emit({ type: 'left', playerId });
        // The device writing the AI's answer is gone: the next device with the model writes it.
        if ((wasWriter || leaving.isHost) && this.phase === 'ANSWERING' && this.currentQuestion && !this.answers.some((a) => a.authorId === 'AI')) {
            this.generateAiAnswer(this.currentQuestion);
        }
        if (this.phase === 'ANSWERING') this.checkAnswerCompletion();
    }

    // ---------- rounds ----------
    private selectAsker() {
        if (this.players.length === 0) return void (this.askerId = null);
        const sorted = [...this.players].sort((a, b) => a.id.localeCompare(b.id));
        const i = sorted.findIndex((p) => p.id === this.askerId);
        this.askerId = sorted[i === -1 ? 0 : (i + 1) % sorted.length].id;
    }

    /**
     * Who writes the AI's answer: the host if its device has the model (also when the host asks), else a computer
     * with the model (WebGPU first, lowest id). Every device computes the same from the same player list.
     */
    private getAiGeneratorId(): string | null {
        const ready = this.players.filter((p) => p.modelReady);
        if (ready.length === 0) return null;
        const host = ready.find((p) => p.isHost);
        if (host) return host.id;
        const rank = (p: Player) => (p.cap === 'webgpu' ? 0 : p.cap === 'wasm' ? 1 : p.cap === undefined ? 2 : 3);
        return [...ready].sort((a, b) => rank(a) - rank(b) || a.id.localeCompare(b.id))[0].id;
    }
    /** The choice pages before version 2 make: the lowest id with the model that does not ask. */
    private legacyAiGeneratorId(): string | null {
        const ready = this.players.filter((p) => p.modelReady);
        const others = ready.filter((p) => p.id !== this.askerId).sort((a, b) => a.id.localeCompare(b.id));
        return others[0]?.id ?? ready[0]?.id ?? null;
    }
    /** Whether this device writes the AI's answer. With older pages in the room it also writes when they would expect it to: the server keeps the first AI answer only. */
    private iWriteAi(): boolean {
        if (!this.localPlayer.modelReady) return false;
        const me = this.localPlayer.id;
        if (this.getAiGeneratorId() === me) return true;
        return this.players.some((p) => p.ver === undefined) && this.legacyAiGeneratorId() === me;
    }

    private resetRound() {
        this.answers = [];
        this.shuffledAnswers = [];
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
        this.stopVoteClock();
    }

    startGame() {
        if (!this.localPlayer.isHost) return;
        this.startNewRound();
        rtc.broadcast('START_GAME', {});
    }

    startNewRound() {
        this.roundNumber++;
        this.resetRound();
        this.selectAsker();
        this.roundRuleset = this.settings.ruleset;
        this.phase = 'QUESTION';
    }

    async submitQuestion(text: string) {
        if (!text.trim() || !this.isAsker) return;
        this.error = null;
        try {
            const r = await api.createRound(this.roomCode, text, this.settings.ruleset, this.players.map((p) => p.id));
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
        this.phase = 'ANSWERING';
        rtc.broadcast('PREPARE_QUESTION', { question: text, roundId: this.roundId, ruleset: this.roundRuleset, fellBack: this.fellBack });
        this.emit({ type: 'question', playerId: this.localPlayer.id });
        this.generateAiAnswer(text);
        if (this.players.length <= 1) this.startWithEndTime(Date.now() + ANSWER_SECONDS * 1000);
    }

    private async generateAiAnswer(question: string) {
        if (!this.iWriteAi() || this.roundId === null || this.aiWritingRound === this.roundId) return;
        const round = this.roundId;
        this.aiWritingRound = round;
        let text: string;
        try {
            text = (await ai.generateAnswer(question)).trim().slice(0, 190) || '...';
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
            this.pushAnswer({ id: answer_id, text, authorId: this.localPlayer.id });
            rtc.broadcast('SUBMIT_ANSWER', { id: answer_id, text });
            this.emit({ type: 'answered', playerId: this.localPlayer.id });
        } catch (e) {
            this.error = e instanceof ApiError && e.status === 409 ? 'Too late: the answers are closed.' : 'Your answer did not arrive. Try again.';
        }
    }

    private pushAnswer(a: Answer) {
        if (this.answers.some((x) => x.authorId === a.authorId)) return;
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
        this.timerInterval = setInterval(() => {
            const remaining = Math.max(0, Math.ceil((endTime - Date.now()) / 1000));
            this.roundTimer = remaining;
            if (remaining <= 0 && !this.aiGrace && this.phase === 'ANSWERING' && this.getAiGeneratorId() && !this.answers.some((a) => a.authorId === 'AI')) {
                // The AI is still writing (slow device, or it took over from a player who left): wait up to 30 s more.
                this.aiGrace = true;
                endTime = Date.now() + 30_000;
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

    private trackPeerReadyForTimer(senderId: string) {
        this.receivedAcks.add(senderId);
        if (this.receivedAcks.size >= this.players.length - 1) {
            this.receivedAcks.clear();
            const endTime = Date.now() + ANSWER_SECONDS * 1000;
            this.startWithEndTime(endTime);
            rtc.broadcast('START_TIMER', { endTime });
        }
    }

    private checkAnswerCompletion() {
        const expected = this.players.filter((p) => p.id !== this.askerId).length + 1;
        if (this.phase === 'ANSWERING' && this.answers.length >= expected) this.endAnsweringPhase();
    }

    private shuffle(list: Answer[]) {
        return [...list].sort(() => Math.random() - 0.5);
    }

    private endAnsweringPhase() {
        if (this.phase !== 'ANSWERING') return;
        this.stopTimer();
        this.shuffledAnswers = this.shuffle(this.answers);
        this.phase = 'REVEAL';
        rtc.broadcast('END_ANSWERING', { answers: $state.snapshot(this.answers) });
        setTimeout(() => {
            if (this.phase === 'REVEAL') {
                rtc.broadcast('START_GUESSING', {});
                this.beginGuessing();
            }
        }, 5000);
    }

    private async beginGuessing() {
        if (this.phase !== 'REVEAL' || this.roundId === null) return;
        this.phase = 'GUESSING';
        this.voteSecondsTotal = this.roundRuleset === 'all' ? 45 : 600;
        try {
            this.applyState(await api.voting(this.roundId));
        } catch (e) {
            console.error(e);
        }
        this.startVoteClock();
    }

    private startVoteClock() {
        this.stopVoteClock();
        let polls = 0;
        this.voteInterval = setInterval(() => {
            if (this.voteSecondsLeft !== null) this.voteSecondsLeft = Math.max(0, this.voteSecondsLeft - 1);
            polls++;
            // Ask the server now and then (and once time is up), in case a broadcast got lost.
            if (this.roundId !== null && (polls % 4 === 0 || this.voteSecondsLeft === 0)) {
                api.state(this.roundId).then((s) => this.applyState(s)).catch(() => {});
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
        if (this.myGuess === null && s.voted.includes(this.localPlayer.id)) this.myGuess = -1; // voted before a reload; the pick stays secret
        if (s.seconds_left !== null && s.seconds_left !== undefined) this.voteSecondsLeft = s.seconds_left;
    }

    /** May I pick this answer? Not my own, and only when I guess this round. */
    canPick(a: Answer) {
        return this.phase === 'GUESSING' && this.iGuess && this.myGuess === null && a.authorId !== this.localPlayer.id;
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
                this.error = 'You left during this vote, so it goes on without you. You play again next round.';
                return;
            }
            this.error = err === 'own_answer' ? 'You cannot pick your own answer.' : 'Your guess did not arrive.';
            if (e instanceof ApiError && e.status === 409) api.state(this.roundId).then((s) => this.applyState(s)).catch(() => {});
        }
    }

    onGuessMade(e: { round_id: number; voter_id: string }) {
        if (e.round_id !== this.roundId || this.voted.includes(e.voter_id)) return;
        this.voted = [...this.voted, e.voter_id];
        this.emit({ type: 'guessed', playerId: e.voter_id });
    }

    applyResult(result: RoundResult, addPoints = true) {
        if (this.roundId !== null && result.round_id !== this.roundId) return;
        if (this.result?.round_id === result.round_id) return;
        this.stopVoteClock();
        this.result = result;
        this.roundId = result.round_id;
        for (const [id, pts] of addPoints ? Object.entries(result.points) : []) {
            const p = this.players.find((x) => x.id === id);
            if (p) p.score += pts;
            if (id === this.localPlayer.id && p !== this.localPlayer) this.localPlayer.score += pts;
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
            this.startNewRound();
            rtc.broadcast('NEXT_ROUND', {});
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

    // ---------- peer messages ----------
    handlePeerMessage(payload: { type: string; data: any; senderId: string }) {
        const d = payload.data ?? {};
        switch (payload.type) {
            case 'SYNC_PLAYER':
                this.addPlayer(d);
                break;
            case 'SYNC_STATE': {
                this.phase = d.phase;
                this.askerId = d.askerId;
                this.currentQuestion = d.currentQuestion;
                this.roundNumber = d.roundNumber ?? this.roundNumber;
                this.roundId = d.roundId ?? null;
                this.roundRuleset = d.roundRuleset ?? 'one';
                this.answers = d.answers || [];
                this.shuffledAnswers = d.shuffledAnswers || [];
                this.palettes = d.palettes || {};
                const others = (d.players || []).filter((p: Player) => p.id !== this.localPlayer.id);
                this.players = [this.localPlayer, ...others];
                const mine = (d.players || []).find((p: Player) => p.id === this.localPlayer.id);
                if (mine) {
                    this.localPlayer.score = mine.score;
                    this.localPlayer.isHost = !!mine.isHost;
                } else this.localPlayer.isHost = false;
                if (d.settings) this.applySettings(d.settings);
                // Came back in the middle of a round (reload, tab restart): ask the server where it stands.
                if (this.roundId !== null && ['REVEAL', 'GUESSING', 'ROUND_RESULT'].includes(this.phase)) {
                    if (this.phase === 'GUESSING') this.startVoteClock();
                    const showOnly = this.phase === 'ROUND_RESULT'; // the host's scores already include this round
                    api.state(this.roundId).then((s) => (s.closed && showOnly ? this.applyResult(s.result, false) : this.applyState(s))).catch(() => {});
                }
                break;
            }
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
                this.startNewRound();
                break;
            case 'PREPARE_QUESTION':
                this.resetRound();
                this.currentQuestion = d.question;
                this.roundId = d.roundId;
                this.roundRuleset = d.ruleset ?? 'one';
                this.fellBack = !!d.fellBack;
                this.askerId = payload.senderId;
                this.phase = 'ANSWERING';
                this.emit({ type: 'question', playerId: payload.senderId });
                this.generateAiAnswer(d.question);
                rtc.sendToPeer(payload.senderId, 'QUESTION_RECEIVED', {});
                break;
            case 'QUESTION_RECEIVED':
                this.trackPeerReadyForTimer(payload.senderId);
                break;
            case 'START_TIMER':
                this.startWithEndTime(d.endTime);
                break;
            case 'TYPING':
                this.typing[payload.senderId] = Date.now();
                this.emit({ type: 'typing', playerId: payload.senderId });
                break;
            case 'SUBMIT_ANSWER':
                this.pushAnswer({ id: d.id, text: d.text, authorId: payload.senderId });
                this.emit({ type: 'answered', playerId: payload.senderId });
                break;
            case 'AI_ANSWER':
                this.pushAnswer({ id: d.id, text: d.text, authorId: 'AI' });
                break;
            case 'END_ANSWERING':
                if (this.phase === 'ANSWERING') {
                    this.stopTimer();
                    this.answers = d.answers || this.answers;
                    this.shuffledAnswers = this.shuffle(this.answers);
                    this.phase = 'REVEAL';
                    setTimeout(() => this.beginGuessing(), 5000);
                }
                break;
            case 'START_GUESSING':
                this.beginGuessing();
                break;
            case 'GAME_OVER':
                this.phase = 'GAME_OVER';
                break;
            case 'NEW_GAME':
                this.resetGame();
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
            answers: $state.snapshot(this.answers),
            shuffledAnswers: $state.snapshot(this.shuffledAnswers),
            players: $state.snapshot(this.players),
            settings: $state.snapshot(this.settings),
            palettes: $state.snapshot(this.palettes),
        };
    }
}

export const game = new GameEngine();
