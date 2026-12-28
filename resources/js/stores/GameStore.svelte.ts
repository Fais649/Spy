import {
    ai,
    aiCapability,
    availableModels,
    isPhoneOrTablet,
    type AiCapability,
    type ModelLoadProgress,
} from '@/services/AiEngine';
import {
    api,
    ApiError,
    setGuest,
    type AiLoadReport,
    type RoundProgress,
    type RoundResult,
    type RoundState,
} from '@/services/api';
import { rtc } from '@/services/WebRTCService';
import type { CardRules, CardState } from '@/spy/cards';
import { freePalette } from '@/spy/look';
import { countWords, lengthRule, shapeAnswer } from '@/spy/words';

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
    /** Page version: 2 since 2026-12-26 (no WebRTC, phones without the model), 3 since 2026-12-28 (server order, Nobody asks), 4 with the cards, 5 with the time to choose, 6 asks for a reload itself. */
    ver?: number;
    /** What the device can do with the model (pages from version 2 on). */
    cap?: AiCapability;
    /** Plays without the model on purpose (phone, or a computer without WebGPU while another device has it): ready, no error. */
    noModel?: boolean;
    /** The socket dropped (screen lock, network): still in the game for 20 s. */
    away?: boolean;
}

/** Raise it together with App\Game\PageVersion::NEWEST. */
export const PAGE_VERSION = 6;
/** Where a page leaves the game for itself when its player loads it again (see reloadPage). */
const BACK_KEY = 'spyBack';
const BACK_MS = 120_000;

/** An answer as shown from the reveal on: its slot in the server's order (the same on every device), never its author. */
export interface Answer {
    id: number;
    text: string;
    mine: boolean;
}

/** 'one': the asker guesses; 'all': the asker asks, everyone guesses; 'auto': nobody asks (drawn question), everyone answers and guesses. */
export type Ruleset = 'one' | 'all' | 'auto';
export interface Settings {
    model: string;
    ruleset: Ruleset;
    /** Points to win, for all rulesets. */
    target: number;
    /** Play with cards (rulesets that allow them; off by default). */
    cards: boolean;
}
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
/** Points to win the host can pick (the server accepts the same); 5 is the default, as before. */
export const TARGETS = [3, 5, 7, 10, 15];
export const DEFAULT_TARGET = 5;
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
    /** The answers in the server's order, from the reveal on (empty before: nobody sees the others' answers early). */
    answers = $state<Answer[]>([]);
    /** Who has answered this round (author ids, 'AI' included): from the devices' messages and from the server. */
    answeredIds = $state<string[]>([]);
    /** The text of my own answer this round. */
    myAnswerText = $state<string | null>(null);
    /** The server's word limit (5 to 10 words for people and the AI); off by default. */
    wordLimit = $state(false);
    /** Word counts of the answers people gave in this game (from the results): the AI keeps to that range. */
    humanLengths = $state<number[]>([]);
    /** The winners the server named with the last result (more than one on a shared win). */
    winners = $state<string[]>([]);

    /** Chosen by the host for the whole room. */
    settings = $state<Settings>({
        model: ai.currentModelId,
        ruleset: 'one',
        target: DEFAULT_TARGET,
        cards: false,
    });
    /** The server's rules for the cards (costs, modes, limits); null on a page without them. */
    cardRules = $state<CardRules | null>(null);
    /** My cards this round, as the server says; null in a round without cards, undefined until it has said. */
    cards = $state<CardState | null | undefined>(undefined);
    /** Why the last card did not go through. */
    cardError = $state<string | null>(null);
    cardBusy = $state(false);
    /** The round whose drawn card I have looked at. */
    drawSeen = $state<number | null>(null);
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
    /** The result came in while this device watched the vote (not after a reload or a late join): the reveal may animate. */
    resultLive = $state(false);
    voteSecondsLeft = $state<number | null>(null);
    voteSecondsTotal = $state<number>(45);
    typing = $state<Record<string, number>>({});
    departed = $state<Player[]>([]);
    error = $state<string | null>(null);
    /** Players whose page is older than this one (they cannot hear it): they must reload. */
    oldPages = $state<string[]>([]);
    now = $state(Date.now());
    /** Players a room takes (the server's limit). */
    maxPlayers = $state(8);
    /** The server refused me: the room is full. 'lost': I played here and was away too long. */
    full = $state<false | 'new' | 'lost'>(false);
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

    /** I hosted before my page was loaded again (see comeBack). */
    private hostedBefore = false;
    /** The number of the newest page, as the server says. */
    private newestPage = $state(0);
    private timerInterval: ReturnType<typeof setInterval> | null = null;
    private timerEnd = 0;
    /** My clock stands until then: I am choosing one of two cards. */
    private holdUntil = 0;
    /** Up to when a standing clock has been held. */
    private heldTo = 0;
    /** The answers close for everybody then (the last place may write longer than I). */
    private revealEnd = 0;
    /** My time to write is over; the reveal still waits for the last place. The clock shows how long. */
    timeUp = $state(false);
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
    /** Whose device writes the AI's answer this round, and whether another may take over (both as the server says). */
    private aiDevice: string | null = null;
    private aiFree = true;
    private capCheck: Promise<AiCapability> | null = null;
    private wasmWatch: ReturnType<typeof setInterval> | null = null;
    /** The last round whose answers are in humanLengths. */
    private lengthsRound = 0;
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
                (p.id !== this.localPlayer.id &&
                    p.ver === undefined &&
                    (this.oldPages.includes(p.id) ||
                        this.now - (this.seenAt[p.id] ?? this.now) >
                            OLD_PAGE_MS)) ||
                (p.ver !== undefined && p.ver < PAGE_VERSION),
        );
    }
    get isAsker() {
        return this.localPlayer.id === this.askerId;
    }
    /** Nobody asks this round: everyone answers and guesses. */
    get noAsker() {
        return this.roundRuleset === 'auto';
    }
    /** Joined (or came back) after a Nobody-asks round opened: plays from the next round. */
    get sittingOut() {
        return (
            this.noAsker &&
            this.voters.length > 0 &&
            !this.voters.includes(this.localPlayer.id)
        );
    }
    /** Whether I pick an answer this round. */
    get iGuess() {
        // A player who dropped out of an Everyone-guesses vote and came back is no longer counted.
        if (this.roundRuleset === 'all' || this.roundRuleset === 'auto')
            return (
                this.voters.length === 0 ||
                this.voters.includes(this.localPlayer.id)
            );
        return this.isAsker;
    }
    hasAnswered(id: string) {
        return this.answeredIds.includes(id);
    }
    private markAnswered(id: string) {
        if (!this.answeredIds.includes(id))
            this.answeredIds = [...this.answeredIds, id];
        // Who has answered decides which cards can be played on whom.
        if (this.cards && this.phase === 'ANSWERING') this.syncFromServer();
        this.checkAnswerCompletion();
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
        this.comeBack();
        this.catchingUp = true; // until the presence channel says who is here
        setTimeout(() => (this.catchingUp = false), 8000);
        this.capability();
        if (!this.syncInterval) {
            let tick = 0;
            this.syncInterval = setInterval(() => {
                tick++;
                this.now = Date.now();
                if (this.full) return;
                // My seat, every 10 s: the server gives on only seats that are quiet and not connected.
                if (tick % 8 === 0)
                    api.seat(this.roomCode)
                        .then((r) => (this.newestPage = r.page ?? 0))
                        .catch(() => {});
                if (this.localPlayer.isHost && tick % 4 === 0)
                    rtc.broadcast('SYNC_STATE', this.getSnapshot());
                // The server's round, every 2.5 s while a game runs: fills in whatever a lost message missed.
                if (this.gameRunning && tick % 2 === 0) this.syncFromServer();
                if (tick === 10 && !rtc.stateHeard) this.claimHostIfNone();
                // Everybody loaded the page again at once: all answer each other, but nobody hosts. Who hosted before goes on.
                if (
                    tick >= (this.hostedBefore ? 3 : 10) &&
                    !this.players.some((p) => p.isHost)
                )
                    this.claimHostIfNone(this.hostedBefore);
            }, 1250);
        }
    }

    /** My page is older than the server's: time to ask for a reload, in the lobby and after a round, never in one. */
    get askReload() {
        return (
            this.newestPage > PAGE_VERSION &&
            ['LOBBY', 'ROUND_RESULT', 'GAME_OVER'].includes(this.phase)
        );
    }

    /** Loads the page again and comes back to the same place, also when everybody does so at once and nobody is left to ask. */
    reloadPage() {
        try {
            sessionStorage.setItem(
                BACK_KEY,
                JSON.stringify({
                    room: this.roomCode,
                    at: Date.now(),
                    game: this.getSnapshot(),
                    result: $state.snapshot(this.result),
                }),
            );
        } catch {
            /* no storage: the others or the lobby */
        }
        location.reload();
    }
    private comeBack() {
        let kept: any = null;
        try {
            kept = JSON.parse(sessionStorage.getItem(BACK_KEY) || 'null');
            sessionStorage.removeItem(BACK_KEY);
        } catch {
            return;
        }
        if (
            kept?.room !== this.roomCode ||
            !kept.game ||
            Date.now() - kept.at > BACK_MS
        )
            return;
        const d = kept.game;
        this.hostedBefore = (d.players as Player[]).some(
            (p) => p.id === this.localPlayer.id && p.isHost,
        );
        this.settings = d.settings;
        this.palettes = d.palettes;
        for (const p of d.players as Player[]) {
            this.pastScores[p.id] = p.score;
            if (p.id === this.localPlayer.id) this.localPlayer.score = p.score;
        }
        if (!d.roundNumber || (d.phase !== 'GAME_OVER' && !kept.result)) return;
        this.roundNumber = d.roundNumber;
        this.roundId = d.roundId;
        this.askerId = d.askerId;
        this.currentQuestion = d.currentQuestion;
        this.roundRuleset = d.roundRuleset;
        this.scoredRound = d.scoredRound;
        this.winners = d.winners;
        this.result = kept.result;
        this.phase = d.phase;
    }

    /** The server refused the room's channel: no seat. Asks again every few seconds and comes in when one is free. */
    shutOut() {
        if (this.full) return;
        this.full = rtc.members.size > 0 ? 'lost' : 'new';
        this.catchingUp = false;
        const again = setInterval(() => {
            // A forgotten tab in the background does not take a seat.
            if (document.hidden) return;
            api.seat(this.roomCode)
                .then(() => {
                    clearInterval(again);
                    location.reload();
                })
                .catch(() => {});
        }, 4000);
    }

    /** Nobody hosts (the host's page is old or gone): the lowest id with this page version takes over, the same on every device. */
    private claimHostIfNone(me = false) {
        const current = this.players.filter(
            (p) => p.ver !== undefined && !p.away,
        );
        if (current.some((p) => p.isHost)) return;
        const next = me
            ? this.players.find((p) => p.id === this.localPlayer.id)
            : [...current].sort((a, b) => a.id.localeCompare(b.id))[0];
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

    /** When this device began to load the model (ms), for the server's log. */
    private loadStarted: number | null = null;
    private waitReported: { reason: string; at: number } | null = null;
    /** Tells the server's log how loading goes; the game never waits for it. */
    private reportLoad(event: AiLoadReport['event'], reason?: string) {
        const code = this.roomCode;
        if (!code) return;
        api.aiLoad(code, {
            event,
            device: isPhoneOrTablet() ? 'phone' : 'computer',
            webgpu: this.localPlayer.cap === 'webgpu',
            model: ai.isFake ? 'stand-in' : this.settings.model,
            seconds:
                this.loadStarted === null
                    ? null
                    : Math.round((Date.now() - this.loadStarted) / 1000),
            ...(reason
                ? {
                      reason: reason
                          .replace(/^Failed to load model: /, '')
                          .slice(0, 500),
                  }
                : {}),
        }).catch(() => {});
    }
    /** The host pressed start while the button only waits: which of the waits the page shows, never the names in it. */
    reportStartWaiting() {
        const reason =
            this.players.length < 2
                ? 'alone'
                : this.someoneHasModel
                  ? 'starting'
                  : this.needsComputer
                    ? 'needs_computer'
                    : this.loadingPlayers.length
                      ? 'ai_loading'
                      : 'no_ai';
        const last = this.waitReported;
        if (last?.reason === reason && Date.now() - last.at < 10_000) return;
        this.waitReported = { reason, at: Date.now() };
        this.reportLoad('start_waiting', reason);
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
            if (p.status === 'ready') {
                this.reportLoad('ready');
                this.markModelReady();
            } else if (p.status === 'error') this.markModelFailed(p.message);
        });
        this.modelError = null;
        if (
            ai.status !== 'loading' ||
            ai.currentModelId !== this.settings.model
        ) {
            this.loadStarted = Date.now();
            this.reportLoad('started');
        }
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
        this.reportLoad('failed', message || 'failed');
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
    private applySettings(s: Partial<Settings> & { model: string }) {
        this.settingsHeard = true;
        const modelChanged = s.model !== this.settings.model;
        this.settings = {
            model: s.model,
            ruleset: s.ruleset ?? this.settings.ruleset,
            // Pages from before 2026-12-28 send no target: the default.
            target: TARGETS.includes(s.target ?? 0)
                ? (s.target as number)
                : DEFAULT_TARGET,
            cards: !!s.cards,
        };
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
    setTarget(t: number) {
        if (
            !this.localPlayer.isHost ||
            this.gameRunning ||
            !TARGETS.includes(t)
        )
            return;
        this.settings = { ...this.settings, target: t };
        rtc.broadcast('SETTINGS', this.settings);
    }

    /** Whether the chosen ruleset can be played with cards. */
    get cardsAllowed() {
        return !!this.cardRules?.modes.includes(this.settings.ruleset);
    }
    /** Cards on or off. The points to win follow, unless the host has picked other ones. */
    setCards(on: boolean) {
        if (!this.localPlayer.isHost || this.gameRunning || !this.cardRules)
            return;
        const [from, to] = on
            ? [DEFAULT_TARGET, this.cardRules.target]
            : [this.cardRules.target, DEFAULT_TARGET];
        this.settings = {
            ...this.settings,
            cards: on,
            target:
                this.settings.target === from && TARGETS.includes(to)
                    ? to
                    : this.settings.target,
        };
        rtc.broadcast('SETTINGS', this.settings);
    }

    // ---------- cards ----------
    /** One card call at a time; the reply is the round as I may see it. A refusal says why, and nothing was played. */
    private async cardCall(
        run: (round: number) => Promise<RoundState>,
    ): Promise<boolean> {
        if (this.roundId === null || this.cardBusy) return false;
        const round = this.roundId;
        this.cardBusy = true;
        this.cardError = null;
        try {
            const s = await run(round);
            if (round === this.roundId) this.applyState(s);
            return true;
        } catch (e) {
            this.cardError =
                e instanceof ApiError &&
                e.status < 500 &&
                typeof e.body?.message === 'string'
                    ? e.body.message
                    : 'That did not arrive. Try again.';
            this.lastSync = 0;
            this.syncFromServer();
            return false;
        } finally {
            this.cardBusy = false;
        }
    }
    playCard(card: number, target?: string) {
        return this.cardCall((r) => api.playCard(r, card, target));
    }
    lookForSwap(card: number, target: string) {
        return this.cardCall((r) => api.playCard(r, card, target, true));
    }
    takeBackCard(play: number) {
        return this.cardCall((r) => api.takeBackCard(r, play));
    }
    chooseCard(card: number) {
        return this.cardCall((r) => api.chooseCard(r, card));
    }
    async secondGuess(slot: number | null) {
        const ok = await this.cardCall((r) => api.secondGuess(r, slot));
        if (ok && slot !== null) this.myGuess = slot;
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
        const taken: number[] = [];
        for (const p of this.players) {
            const mine = this.palettes[p.id];
            if (mine !== undefined && !taken.includes(mine)) taken.push(mine);
        }
        const given = new Set<number>();
        for (const p of this.players) {
            // New here, or back after somebody else got the same colours.
            if (
                this.palettes[p.id] === undefined ||
                given.has(this.palettes[p.id])
            ) {
                this.palettes[p.id] = freePalette(taken);
                taken.push(this.palettes[p.id]);
                changed = true;
            }
            given.add(this.palettes[p.id]);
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
        // Nobody asks and the host left before the round opened: the new host opens it (after a look at the
        // server, in case the old host's round is already there).
        if (
            this.phase === 'QUESTION' &&
            this.settings.ruleset === 'auto' &&
            leaving.isHost &&
            this.localPlayer.isHost
        ) {
            this.lastSync = 0;
            this.syncFromServer();
            setTimeout(() => {
                if (
                    this.phase === 'QUESTION' &&
                    this.roundId === null &&
                    this.localPlayer.isHost
                )
                    this.openDrawnRound();
            }, 3000);
        }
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
     * with the model (WebGPU first, lowest id). Every device computes the same from the same player list. The server
     * gives the job to one device; once it says that one is gone or too slow, the choice falls on the next.
     */
    private getAiGeneratorId(): string | null {
        const all = this.players.filter(
            (p) => p.modelReady && p.ver !== undefined && !p.away,
        );
        if (all.length === 0) return null;
        const next = all.filter((p) => !this.aiFree || p.id !== this.aiDevice);
        const ready = next.length ? next : all;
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
        this.answeredIds = [];
        this.myAnswerText = null;
        this.currentQuestion = null;
        this.roundId = null;
        this.fellBack = false;
        this.voted = [];
        this.voters = [];
        this.myGuess = null;
        this.result = null;
        this.resultLive = false;
        this.voteSecondsLeft = null;
        this.typing = {};
        this.departed = [];
        this.error = null;
        this.aiGrace = false;
        this.aiDevice = null;
        this.aiFree = true;
        this.cards = undefined;
        this.cardError = null;
        this.stopTimer();
        this.stopVoteClock();
        if (this.revealTimer) clearTimeout(this.revealTimer);
        this.revealTimer = null;
    }

    starting = $state(false);
    /** Host: a new game on the server (its rounds add up to the points to win), then the first round. */
    async startGame() {
        if (!this.localPlayer.isHost || this.starting) return;
        this.starting = true;
        this.error = null;
        try {
            await api.newGame(
                this.roomCode,
                this.settings.target,
                this.settings.cards && this.cardsAllowed,
            );
        } catch (e) {
            console.error(e);
            this.error = 'The game could not start. Try again.';
            return;
        } finally {
            this.starting = false;
        }
        this.winners = [];
        this.nextRoundNow();
    }
    /** Host: the next round, with the asker chosen here and sent along, so every device agrees. Nobody asks: no asker. */
    private nextRoundNow() {
        const auto = this.settings.ruleset === 'auto';
        const askerId = auto ? null : this.pickAsker();
        this.startNewRound(this.roundNumber + 1, askerId);
        rtc.broadcast('NEXT_ROUND', { roundNumber: this.roundNumber, askerId });
        if (auto) this.openDrawnRound();
    }

    startNewRound(roundNumber: number, askerId: string | null) {
        this.roundNumber = roundNumber;
        this.resetRound();
        this.askerId = askerId;
        this.roundRuleset = this.settings.ruleset;
        this.phase = 'QUESTION';
    }

    /** Host, Nobody asks: the server draws the question and opens the round. */
    async openDrawnRound() {
        if (!this.localPlayer.isHost || this.phase !== 'QUESTION') return;
        await this.openRound(null);
    }

    async submitQuestion(text: string) {
        if (!text.trim() || !this.isAsker || this.phase !== 'QUESTION') return;
        await this.openRound(text);
    }

    /** The players of a new round. Somebody who dropped out can still be listed next to who got their seat: the away ones go first. */
    private playersToSend(): string[] {
        return [...this.players]
            .sort((a, b) => Number(!!a.away) - Number(!!b.away))
            .slice(0, this.maxPlayers)
            .map((p) => p.id);
    }

    /** Opens a round on the server (with my question, or with a drawn one) and tells the other devices. */
    private async openRound(text: string | null) {
        this.error = null;
        let question = text ?? '';
        try {
            const r = await api.createRound(
                this.roomCode,
                text,
                text === null ? 'auto' : this.settings.ruleset,
                this.playersToSend(),
                this.getAiGeneratorId(),
            );
            if (this.phase !== 'QUESTION') return;
            this.roundId = r.round_id;
            this.roundRuleset = r.ruleset;
            this.fellBack = r.fell_back;
            this.voters = r.voters ?? [];
            question = r.question ?? question;
        } catch (e) {
            this.error = 'The round could not start. Try again.';
            console.error(e);
            return;
        }
        this.currentQuestion = question;
        this.answers = [];
        this.askerId = text === null ? null : this.localPlayer.id;
        this.roundPlayers = this.players.map((p) => p.id);
        this.phase = 'ANSWERING';
        this.startWithEndTime(Date.now() + ANSWER_SECONDS * 1000);
        rtc.broadcast('PREPARE_QUESTION', {
            question,
            roundId: this.roundId,
            ruleset: this.roundRuleset,
            fellBack: this.fellBack,
            roundNumber: this.roundNumber,
            askerId: this.askerId,
            voters: this.voters,
        });
        this.emit({ type: 'question', playerId: this.localPlayer.id });
        if (this.settings.cards) this.syncSoon();
        this.generateAiAnswer(question);
    }

    /** Enter an open round (from the asker's message or from the server). */
    private enterRound(r: {
        roundId: number;
        question: string;
        askerId: string | null;
        ruleset: Ruleset;
        fellBack: boolean;
        secondsLeft: number;
        roundNumber?: number;
        voters?: string[];
    }) {
        this.resetRound();
        if (r.roundNumber) this.roundNumber = r.roundNumber;
        else if (this.roundNumber === 0) this.roundNumber = 1;
        this.currentQuestion = r.question;
        this.roundId = r.roundId;
        this.roundRuleset = r.ruleset;
        this.fellBack = r.fellBack;
        this.askerId = r.askerId;
        this.voters = r.voters ?? [];
        this.roundPlayers = this.players.map((p) => p.id);
        this.phase = 'ANSWERING';
        this.holdUntil = this.revealEnd = 0;
        this.startWithEndTime(Date.now() + r.secondsLeft * 1000);
        this.emit({ type: 'question', playerId: r.askerId ?? undefined });
        if (this.settings.cards) this.syncSoon();
        this.generateAiAnswer(r.question);
    }

    private async generateAiAnswer(question: string) {
        const me = this.localPlayer.id;
        if (!this.localPlayer.modelReady) return;
        // The job is mine by the server's word, or it is free and the choice falls on this device.
        if (
            this.aiDevice !== me &&
            !(this.aiFree && this.getAiGeneratorId() === me)
        )
            return;
        if (this.roundId === null || this.aiWritingRound === this.roundId)
            return;
        const round = this.roundId;
        this.aiWritingRound = round;
        try {
            if (!(await api.claimAi(round)).yours) {
                // Another device has it. The next look at the server says when it becomes free.
                this.aiWritingRound = null;
                return;
            }
        } catch {
            this.aiWritingRound = null;
            return;
        }
        // The text stays in this function: never in the game's state, the page or the console (this device's
        // player guesses too). Every device gets it from the server at the reveal.
        // The same length rule as people (limit on), or the lengths people used in this game (limit off): counted
        // here after each try, asked again up to twice, then cut or replaced by a stored answer.
        const rule = lengthRule(this.wordLimit, this.humanLengths);
        const shaped = await shapeAnswer(
            (r) => ai.generateAnswer(question, r),
            rule,
        );
        const text = shaped.text.slice(0, 190);
        try {
            await api.answer(round, text, true, {
                model: ai.isFake ? 'stand-in' : ai.currentModelId,
                source: shaped.source,
            });
            if (round !== this.roundId) return;
            // Only that the AI has answered travels: its text and place come from the server at the reveal.
            rtc.broadcast('AI_ANSWER', { roundId: round });
            this.markAnswered('AI');
        } catch (e) {
            console.error('[GameStore] AI answer refused', e);
            // A lost request, or the job went to another device: the next look at the server decides.
            this.aiWritingRound = null;
        }
    }

    async submitAnswer(text: string) {
        if (!text.trim() || this.roundId === null) return;
        this.error = null;
        try {
            const round = this.roundId;
            await api.answer(round, text);
            this.myAnswerText = text.trim();
            // Only that I answered travels, never the text: nobody can match answers to players before the result.
            rtc.broadcast('SUBMIT_ANSWER', { roundId: round });
            this.emit({ type: 'answered', playerId: this.localPlayer.id });
            this.markAnswered(this.localPlayer.id);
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
                e instanceof ApiError && e.body?.error === 'gag'
                    ? e.body.message
                    : e instanceof ApiError && e.status === 409
                      ? 'Too late: the answers are closed.'
                      : e instanceof ApiError && e.status === 403
                        ? 'You joined during this round: you play from the next one.'
                        : 'Your answer did not arrive. Try again.';
            this.syncFromServer();
        }
    }

    /** Disguise: my answer will be the AI's. What I had typed goes along, for the case that no AI answer comes. */
    async submitDisguise(draft: string) {
        const round = this.roundId;
        if (round === null) return;
        this.error = null;
        try {
            // No message to the others: they see a player in Disguise as still writing (see Round::overview).
            await api.answer(round, draft.trim());
            this.emit({ type: 'answered', playerId: this.localPlayer.id });
            this.markAnswered(this.localPlayer.id);
        } catch {
            this.error = 'That did not arrive. Try again.';
        }
        this.lastSync = 0;
        this.syncFromServer();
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
        this.heldTo = Date.now();
        this.timerInterval = setInterval(() => {
            const now = Date.now();
            if (now < this.holdUntil) this.timerEnd += now - this.heldTo;
            this.heldTo = now;
            const mine = Math.ceil((this.timerEnd - now) / 1000);
            const all = Math.ceil((this.revealEnd - now) / 1000);
            this.timeUp = mine <= 0 && all > 0;
            const remaining = Math.max(0, this.timeUp ? all : mine);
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
                // Counted from the end of my own time, so a wait for the last place does not come on top.
                this.timerEnd = Math.max(now, this.timerEnd + 30_000);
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
        this.timeUp = false;
    }

    /** Choosing a card (last place) does not cost time to write: the server says how long. */
    private takeTimes(p: RoundProgress) {
        if (this.phase !== 'ANSWERING' || p.reveal_seconds_left === undefined)
            return;
        const now = Date.now();
        const held = now < this.holdUntil;
        this.holdUntil = p.answer_hold ? now + p.answer_hold * 1000 : 0;
        this.revealEnd = now + p.reveal_seconds_left * 1000;
        if ((held || p.answer_hold) && !this.aiGrace) {
            this.timerEnd = now + p.answer_seconds_left * 1000;
            this.heldTo = now;
        }
    }

    private checkAnswerCompletion() {
        // The server waits for the last place: it says when that is over.
        if (this.phase !== 'ANSWERING' || this.timeUp) return;
        // Nobody asks: the server's players of the round answer (a late joiner sits this round out).
        const pool =
            this.noAsker && this.voters.length
                ? this.voters
                : this.roundPlayers;
        const humans = this.players.filter(
            (p) =>
                p.id !== this.askerId &&
                !p.away &&
                (pool.length === 0 || pool.includes(p.id)),
        );
        const done = humans.every((p) => this.hasAnswered(p.id));
        const aiDone = this.hasAnswered('AI') || !this.getAiGeneratorId();
        if (humans.length > 0 && done && aiDone) this.endAnsweringPhase();
    }

    /**
     * The answers close. The server fixes their order once (a fair shuffle) and every device shows that list:
     * no device sorts or shuffles on its own.
     */
    private toReveal() {
        if (this.phase !== 'ANSWERING') return;
        this.stopTimer();
        this.phase = 'REVEAL';
        if (this.revealTimer) clearTimeout(this.revealTimer);
        this.revealTimer = setTimeout(() => this.beginGuessing(), 5000);
        const round = this.roundId;
        if (round === null) return;
        api.reveal(round)
            .then((s) => {
                if (!s.closed && s.locked === false && s.reveal_seconds_left)
                    return this.backToAnswers(s);
                this.applyState(s);
            })
            .catch(() => {
                this.lastSync = 0;
                this.syncFromServer();
            });
    }

    /** The server still waits for the last place, who chose a card: the reveal came too early. */
    private backToAnswers(s: RoundProgress) {
        if (this.phase !== 'REVEAL' || s.round_id !== this.roundId) return;
        if (this.revealTimer) clearTimeout(this.revealTimer);
        this.revealTimer = null;
        this.phase = 'ANSWERING';
        this.startWithEndTime(Date.now() + s.answer_seconds_left * 1000);
        this.takeAnswers(s);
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
        if (this.phase === 'ANSWERING') this.stopTimer();
        if (this.revealTimer) clearTimeout(this.revealTimer);
        this.revealTimer = null;
        this.phase = 'GUESSING';
        this.voteSecondsTotal = this.roundRuleset === 'one' ? 600 : 45;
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
        this.takeAnswers(s);
        if (this.myGuess === null && s.voted.includes(this.localPlayer.id))
            this.myGuess = -1; // voted before a reload; the pick stays secret
        if (
            this.phase === 'GUESSING' &&
            s.seconds_left !== null &&
            s.seconds_left !== undefined
        )
            this.voteSecondsLeft = s.seconds_left;
    }

    /** The server's view of the answers: who has answered, my own text, and from the reveal on the list in its order. */
    private takeAnswers(p: RoundProgress) {
        if (p.answered)
            this.answeredIds = Array.from(
                new Set([...this.answeredIds, ...p.answered]),
            );
        if (p.ai_device !== undefined) {
            this.aiDevice = p.ai_device;
            this.aiFree = !!p.ai_free;
        }
        this.takeTimes(p);
        if (p.mine_text) this.myAnswerText = p.mine_text;
        if (p.cards !== undefined) this.cards = p.cards;
        if (p.locked && p.answers)
            this.answers = p.answers.map((a) => ({
                id: a.slot,
                text: a.text,
                mine: a.slot === p.mine,
            }));
    }

    /** Joined a room with others in it: ask the server at once, and stop waiting for the host after 4 s. */
    arrived(alone: boolean) {
        if (alone) return void (this.catchingUp = false);
        if (!rtc.stateHeard) this.catchingUp = true;
        this.lastSync = 0;
        this.syncFromServer();
        setTimeout(() => (this.catchingUp = false), 4000);
    }

    /** Now rather than at the next look (my cards of the new round). */
    private syncSoon() {
        this.lastSync = 0;
        setTimeout(() => this.syncFromServer(), 0);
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
                voters: p.voters,
            });
            this.catchingUp = false;
        }
        if (p.round_id !== this.roundId) return;
        this.voters = p.voters;
        this.takeAnswers(p);
        if (p.all_answered && this.phase === 'ANSWERING')
            return this.endAnsweringPhase();
        this.checkAnswerCompletion();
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
                !this.timeUp &&
                !this.aiGrace
            )
                this.startWithEndTime(
                    Date.now() + p.answer_seconds_left * 1000,
                );
            if (p.voting) this.beginGuessing();
            // Another device closed the answers (its message got lost): reveal here too.
            else if (p.locked) this.toReveal();
            else this.checkAnswerCompletion();
        } else if (this.phase === 'REVEAL') {
            if (p.voting) this.beginGuessing();
        } else if (this.phase === 'GUESSING') {
            this.applyState(p);
        }
    }

    /** May I pick this answer? Not my own, and only when I guess this round. */
    canPick(a: Answer) {
        return (
            this.phase === 'GUESSING' &&
            this.iGuess &&
            this.myGuess === null &&
            !a.mine
        );
    }

    /** Picks the answer in this slot of the server's order. */
    async guess(slot: number) {
        const a = this.answers.find((x) => x.id === slot);
        if (!a || !this.canPick(a) || this.roundId === null) return;
        this.myGuess = slot;
        this.error = null;
        try {
            this.applyState(await api.guess(this.roundId, slot));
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

    applyResult(result: RoundResult) {
        if (this.roundId !== null && result.round_id !== this.roundId) return;
        if (this.result?.round_id === result.round_id) return;
        this.resultLive = this.phase === 'GUESSING' || this.phase === 'REVEAL';
        this.stopVoteClock();
        this.stopTimer();
        if (this.revealTimer) clearTimeout(this.revealTimer);
        this.result = result;
        this.roundId = result.round_id;
        if (result.round_id >= this.scoredRound) {
            // The game's totals come from the server (older servers sent only the round's points).
            if (result.totals) {
                for (const p of [...this.players, this.localPlayer])
                    p.score = result.totals[p.id] ?? 0;
            } else if (result.round_id > this.scoredRound) {
                for (const [id, pts] of Object.entries(result.points)) {
                    const p = this.players.find((x) => x.id === id);
                    if (p) p.score += pts;
                    if (id === this.localPlayer.id && p !== this.localPlayer)
                        this.localPlayer.score += pts;
                }
            }
            this.scoredRound = result.round_id;
        }
        this.winners = result.winners ?? [];
        if (result.round_id > this.lengthsRound) {
            this.lengthsRound = result.round_id;
            // A gagged answer and one in Disguise do not show how long this player writes.
            const forced = [
                ...(result.cards?.gagged ?? []),
                ...(result.cards?.disguised ?? []),
            ];
            this.humanLengths = [
                ...this.humanLengths,
                ...result.answers
                    .filter(
                        (a) =>
                            a.author_id !== 'AI' &&
                            !forced.includes(a.author_id),
                    )
                    .map((a) => countWords(a.text)),
            ];
        }
        this.voted = result.guesses.map((g) => g.voter_id);
        this.phase = 'ROUND_RESULT';
        this.emit({ type: 'closed' });
    }

    /** Points to win of the game being played (the server's, once a round closed), else the lobby setting. */
    get target() {
        return this.result?.target ?? this.settings.target;
    }

    advanceAfterResult() {
        if (!this.localPlayer.isHost) return;
        // The server decides the win: it names the winners with the result.
        if (this.winners.length) {
            this.phase = 'GAME_OVER';
            rtc.broadcast('GAME_OVER', { winners: this.winners });
        } else {
            this.nextRoundNow();
        }
    }

    private resetGame() {
        this.players.forEach((p) => (p.score = 0));
        this.localPlayer.score = 0;
        this.roundNumber = 0;
        this.winners = [];
        this.humanLengths = [];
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
                d.settings.target !== this.settings.target ||
                !!d.settings.cards !== this.settings.cards ||
                !this.loadRequested)
        )
            this.applySettings(d.settings);
        if (Array.isArray(d.winners) && d.phase === 'GAME_OVER')
            this.winners = d.winners;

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
                    // Nobody asks: the host opened the round, nobody is the asker.
                    askerId:
                        d.askerId === undefined ? payload.senderId : d.askerId,
                    ruleset: d.ruleset ?? 'one',
                    fellBack: !!d.fellBack,
                    secondsLeft: ANSWER_SECONDS,
                    roundNumber: d.roundNumber,
                    voters: d.voters,
                });
                break;
            case 'TYPING':
                this.typing[payload.senderId] = Date.now();
                this.emit({ type: 'typing', playerId: payload.senderId });
                break;
            case 'SUBMIT_ANSWER':
                if (d.roundId !== undefined && d.roundId !== this.roundId)
                    break;
                this.emit({ type: 'answered', playerId: payload.senderId });
                this.markAnswered(payload.senderId);
                break;
            case 'AI_ANSWER':
                if (d.roundId !== undefined && d.roundId !== this.roundId)
                    break;
                this.markAnswered('AI');
                break;
            case 'END_ANSWERING':
                if (
                    this.phase === 'ANSWERING' &&
                    (d.roundId === undefined || d.roundId === this.roundId)
                )
                    this.toReveal();
                break;
            case 'GAME_OVER':
                if (Array.isArray(d.winners)) this.winners = d.winners;
                this.phase = 'GAME_OVER';
                break;
            case 'NEW_GAME':
                this.resetGame();
                break;
            case 'LEFT':
                rtc.members.delete(payload.senderId);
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
            winners: $state.snapshot(this.winners),
        };
    }
}

export const game = new GameEngine();
