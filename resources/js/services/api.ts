// The few calls the game makes to the server: rounds, answers and guesses (see RoundController).
const guest = { id: '', sig: '' };

export function setGuest(id: string, sig: string) {
    guest.id = id;
    guest.sig = sig;
}

export const getGuest = () => ({ ...guest });

export class ApiError extends Error {
    constructor(
        public status: number,
        public body: any,
    ) {
        super(body?.message || `HTTP ${status}`);
    }
}

async function call<T = any>(
    method: 'GET' | 'POST',
    url: string,
    body?: unknown,
): Promise<T> {
    const res = await fetch(url, {
        method,
        credentials: 'same-origin',
        headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
            'X-Guest-ID': guest.id,
            'X-Guest-Sig': guest.sig,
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

export interface RoundProgress {
    closed: false;
    round_id: number;
    voted: string[];
    voters: string[];
    vote_ends_at: string | null;
    seconds_left: number | null;
    question: string;
    asker_id: string;
    ruleset: 'one' | 'all';
    fell_back: boolean;
    /** Who has answered (author ids, 'AI' included), never which answer is whose. */
    answered: string[];
    /** The answers without authors, sorted by text. */
    answers: { id: number; text: string }[];
    answer_seconds_left: number;
    voting: boolean;
    /** The id of my own answer, if I answered (only the asking player's). */
    mine?: number | null;
}

export type RoundState = { closed: true; result: RoundResult } | RoundProgress;

export interface RoundResult {
    round_id: number;
    ruleset: 'one' | 'all';
    ai_answer_id: number | null;
    answers: { id: number; author_id: string; text: string }[];
    guesses: { voter_id: string; answer_id: number }[];
    points: Record<string, number>;
    found: number;
    voters: string[];
}

export const api = {
    createRound: (
        code: string,
        question: string,
        ruleset: string,
        players: string[],
    ) =>
        call<{ round_id: number; ruleset: 'one' | 'all'; fell_back: boolean }>(
            'POST',
            `/rooms/${code}/rounds`,
            { question, ruleset, players },
        ),
    answer: (round: number, text: string, isAi = false) =>
        call<{ answer_id: number }>('POST', `/rounds/${round}/answers`, {
            text,
            ai: isAi,
        }),
    voting: (round: number) =>
        call<RoundState>('POST', `/rounds/${round}/voting`),
    guess: (round: number, answerId: number) =>
        call<RoundState>('POST', `/rounds/${round}/guesses`, {
            answer_id: answerId,
        }),
    absent: (round: number, playerId: string) =>
        call<RoundState>('POST', `/rounds/${round}/absent`, {
            player_id: playerId,
        }),
    state: (round: number) => call<RoundState>('GET', `/rounds/${round}`),
    latest: (code: string) =>
        call<{ round: RoundState | null }>('GET', `/rooms/${code}/round`),
};
