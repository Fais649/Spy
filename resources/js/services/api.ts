import type { AiStatus } from '@/spy/aiText';
import type { CardResult, CardState } from '@/spy/cards';

// The few calls the game makes to the server: rounds, answers and guesses (see RoundController).
const guest = { id: '', sig: '' };

export function setGuest(id: string, sig: string) {
    guest.id = id;
    guest.sig = sig;
}

export const getGuest = () => ({ ...guest });

function testMark(): Record<string, string> {
    try {
        const t = localStorage.getItem('spyTestToken');
        return t ? { 'X-Spy-Test': t } : {};
    } catch {
        return {};
    }
}

export class ApiError extends Error {
    constructor(
        public status: number,
        public body: any,
    ) {
        super(body?.message || `HTTP ${status}`);
    }
}

/** The server refused a seat because somebody else in the room has these three letters. */
export const lettersTaken = (e: unknown) =>
    e instanceof ApiError &&
    e.status === 409 &&
    e.body?.message === 'letters_taken';

async function call<T = any>(
    method: 'GET' | 'POST' | 'DELETE',
    url: string,
    body?: unknown,
    keepalive = false,
    signal?: AbortSignal,
): Promise<T> {
    const res = await fetch(url, {
        method,
        keepalive,
        signal,
        credentials: 'same-origin',
        headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
            'X-Guest-ID': guest.id,
            'X-Guest-Sig': guest.sig,
            // Agents' test browsers carry a token: the server marks their rounds as tests (not in the analytics).
            ...testMark(),
            'X-CSRF-TOKEN':
                document.querySelector<HTMLMetaElement>(
                    'meta[name="csrf-token"]',
                )?.content || '',
        },
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new ApiError(res.status, data);
    return data as T;
}

/** A regular request is given up after this long, or one that never ends would stop all later ones. */
const REGULAR_MS = 40_000;
const open = new Map<string, Promise<unknown>>();

/**
 * For what a page asks again and again: while one request is open (the server may wait for its database), the next one
 * is not sent but gets the same reply. So a slow server never has more than one of each kind from a page.
 */
function regular<T>(
    method: 'GET' | 'POST',
    url: string,
    body?: unknown,
): Promise<T> {
    const key = `${method} ${url}`;
    const now = open.get(key) as Promise<T> | undefined;
    if (now) return now;
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), REGULAR_MS);
    const next = call<T>(method, url, body, false, stop.signal).finally(() => {
        clearTimeout(timer);
        open.delete(key);
    });
    open.set(key, next);
    return next;
}

type Ruleset = 'one' | 'all' | 'auto';

/** The open round as I may see it (RoundController::view): never who wrote which answer. */
export interface RoundProgress {
    closed: false;
    round_id: number;
    voted: string[];
    voters: string[];
    vote_ends_at: string | null;
    seconds_left: number | null;
    question: string;
    /** null when nobody asks ('auto'). */
    asker_id: string | null;
    ruleset: Ruleset;
    fell_back: boolean;
    game: number;
    /** Who has answered (author ids, 'AI' included), sorted: never which answer is whose. */
    answered: string[];
    /** Everybody and the AI have answered. `answered` leaves out others in Disguise until the answers close. */
    all_answered?: boolean;
    /** The answers are closed and their order is fixed (from the reveal on). */
    locked: boolean;
    /** From the reveal on: the answers in the server's order, as slots with texts. Empty before. */
    answers: { slot: number; text: string }[];
    /** My answer's slot (from the reveal on). */
    mine: number | null;
    /** My own answer's text, if I answered. */
    mine_text: string | null;
    answer_seconds_left: number;
    /** With cards: seconds my clock still stands because I choose a card. */
    answer_hold?: number;
    /** With cards: seconds until the answers close for everybody (somebody chose a card and may write longer). */
    reveal_seconds_left?: number;
    voting: boolean;
    /** Whose device writes the AI's answer (older servers do not say). */
    ai_device?: string | null;
    /** My cards this round (never anybody else's); null in a round without cards. */
    cards?: CardState | null;
}

export type RoundState = { closed: true; result: RoundResult } | RoundProgress;

export interface RoundResult {
    round_id: number;
    ruleset: Ruleset;
    ai_answer_id: number | null;
    /** In the round's order (slot = place). */
    answers: { id: number; slot: number; author_id: string; text: string }[];
    guesses: { voter_id: string; answer_id: number; slot: number | null }[];
    points: Record<string, number>;
    found: number;
    voters: string[];
    game?: number;
    /** Points to win of this game. */
    target?: number;
    /** The game's totals after this round, counted on the server. */
    totals?: Record<string, number>;
    /** Who has won (several on a shared win); empty while nobody reached the target. */
    winners?: string[];
    /** What the cards did; null in a round without cards. */
    cards?: CardResult | null;
}

/** What a page tells the server about the AI on its device (see AiDeviceController). */
export interface AiReport {
    page: string;
    can: 'webgpu' | 'wasm' | 'none';
    state: 'idle' | 'loading' | 'starting' | 'ready' | 'failed';
    model: string;
    try: number;
    percent: number | null;
    seconds_left: number | null;
    bytes: number;
    retry?: boolean;
}

/** One line for the server's log: how loading the AI goes on this device. No names (see AiLoadController). */
export interface AiLoadReport {
    event: 'started' | 'ready' | 'failed' | 'start_waiting';
    device: 'computer' | 'phone';
    webgpu: boolean;
    model: string;
    seconds: number | null;
    reason?: string;
}

export type Seat = { ok: true; page?: number; letters?: string | null };

export const api = {
    /** How far the AI is on this device; the answer says which device of the room has the job, and how far that is. */
    ai: (code: string, report: AiReport) =>
        report.retry
            ? call<AiStatus>('POST', `/rooms/${code}/ai`, report)
            : regular<AiStatus>('POST', `/rooms/${code}/ai`, report),
    /** This page closes; still sent while it does. */
    aiClosing: (code: string, page: string) =>
        call('POST', `/rooms/${code}/ai`, { page, closing: true }, true),
    /**
     * Keeps my seat in the room, or asks for one (409 when the room is full or somebody has my letters). `page`: the
     * number of the newest page, `letters`: the ones I have.
     */
    seat: (code: string, letters: string) =>
        regular<Seat>('POST', `/rooms/${code}/seat`, { letters }),
    /** Before joining: a seat with these letters. `typed`: just now, by hand; else saved ones, and those of my seat win. */
    join: (code: string, letters: string, typed: boolean) =>
        call<Seat>(
            'POST',
            `/rooms/${code}/seat`,
            { letters, typed },
            false,
            AbortSignal.timeout(8000),
        ),
    /** Gives my seat back; still sent while the page is closing. */
    leaveSeat: (code: string) =>
        call<{ ok: true }>('DELETE', `/rooms/${code}/seat`, undefined, true),
    aiLoad: (code: string, report: AiLoadReport) =>
        call('POST', `/rooms/${code}/ai-load`, report),
    newGame: (code: string, target: number, cards: boolean) =>
        call<{ game: number; target: number; cards: boolean }>(
            'POST',
            `/rooms/${code}/games`,
            { target, cards },
        ),
    /** Plays a card from my hand (or, with `look`, only looks at the answer a Swap would take). */
    playCard: (round: number, card: number, target?: string, look = false) =>
        call<RoundState>('POST', `/rounds/${round}/cards`, {
            card,
            target,
            look,
        }),
    takeBackCard: (round: number, play: number) =>
        call<RoundState>('POST', `/rounds/${round}/cards/back`, { play }),
    /** The draw: which of the two cards stays, or which one leaves a full hand. */
    chooseCard: (round: number, card: number) =>
        call<RoundState>('POST', `/rounds/${round}/cards/choose`, { card }),
    /** Second guess: another slot, or null to keep my vote. */
    secondGuess: (round: number, slot: number | null) =>
        call<RoundState>('POST', `/rounds/${round}/second`, { slot }),
    createRound: (
        code: string,
        question: string | null,
        ruleset: string,
        players: string[],
    ) =>
        call<{
            round_id: number;
            ruleset: Ruleset;
            fell_back: boolean;
            question: string;
            voters: string[];
            ai_device?: string | null;
        }>('POST', `/rooms/${code}/rounds`, {
            question,
            ruleset,
            players,
        }),
    claimAi: (round: number) =>
        call<{ yours: boolean }>('POST', `/rounds/${round}/ai`),
    answer: (
        round: number,
        text: string,
        isAi = false,
        about?: { model: string; source: 'model' | 'cut' | 'stored' },
    ) =>
        call<{ ok: true }>('POST', `/rounds/${round}/answers`, {
            text,
            ai: isAi,
            ...(about ?? {}),
        }),
    reveal: (round: number) =>
        call<RoundState>('POST', `/rounds/${round}/reveal`),
    voting: (round: number) =>
        call<RoundState>('POST', `/rounds/${round}/voting`),
    guess: (round: number, slot: number) =>
        call<RoundState>('POST', `/rounds/${round}/guesses`, { slot }),
    absent: (round: number, playerId: string) =>
        call<RoundState>('POST', `/rounds/${round}/absent`, {
            player_id: playerId,
        }),
    state: (round: number) => regular<RoundState>('GET', `/rounds/${round}`),
    latest: (code: string) =>
        regular<{ round: RoundState | null }>('GET', `/rooms/${code}/round`),
};
