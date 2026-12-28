import { afterEach, beforeEach, expect, test } from 'bun:test';

// A slow server must not get more and more requests from a page.
type Open = {
    url: string;
    signal?: AbortSignal;
    answer: (body: unknown) => void;
};
let sent: Open[] = [];
const g = globalThis as any;
const kept = {
    fetch: g.fetch,
    document: g.document,
    localStorage: g.localStorage,
};

beforeEach(() => {
    sent = [];
    g.document = { querySelector: () => null };
    g.localStorage = { getItem: () => null };
    g.fetch = (url: string, o: { signal?: AbortSignal }) =>
        new Promise((done, failed) => {
            sent.push({
                url,
                signal: o.signal,
                answer: (body) =>
                    done({ ok: true, status: 200, json: async () => body }),
            });
            o.signal?.addEventListener('abort', () =>
                failed(new Error('aborted')),
            );
        });
});
afterEach(() => Object.assign(g, kept));

const { api } = await import('../../resources/js/services/api');
const report = { page: 'p', can: 'none', state: 'idle', model: 'm' } as any;

test('while a regular request is open, the next one is not sent and gets the same reply', async () => {
    const asks = [
        () => api.seat('KX7Q'),
        () => api.latest('KX7Q'),
        () => api.state(1),
        () => api.ai('KX7Q', report),
    ];

    for (const ask of asks) {
        sent = [];
        const all = [ask(), ask(), ask()];
        expect(sent.length).toBe(1);
        sent[0].answer({ n: 1 });
        expect(await Promise.all(all)).toEqual([
            { n: 1 },
            { n: 1 },
            { n: 1 },
        ] as any);
        const next = ask();
        expect(sent.length).toBe(2);
        sent[1].answer({ n: 2 });
        expect(await next).toEqual({ n: 2 } as any);
    }
});

test('a failed one does not stop the later ones', async () => {
    g.fetch = async () => {
        throw new Error('offline');
    };
    await expect(api.seat('KX7Q')).rejects.toThrow('offline');
    g.fetch = async () => ({
        ok: true,
        status: 200,
        json: async () => ({ ok: true }),
    });
    expect(await api.seat('KX7Q')).toEqual({ ok: true });
});

test('what a player does, and "Try again", is always sent', () => {
    void api.ai('KX7Q', report);
    void api.ai('KX7Q', { ...report, retry: true });
    void api.guess(1, 0);
    void api.guess(1, 0);
    expect(sent.length).toBe(4);
});
