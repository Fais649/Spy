// The AI's file in parts: put together right, checked, kept, continued. Run: bun test tests/js
import { describe, expect, test } from 'bun:test';
import { MODEL_FILES, PART_BYTES, type ModelFile } from '../../resources/js/services/modelFiles';
import { browserTools, modelCache, type Tools } from '../../resources/js/services/modelStore';

const hash = browserTools().sha256!;
const BYTES = PART_BYTES * 9 + 12345;
const data = new Uint8Array(BYTES);
for (let i = 0; i < BYTES; i += 97) data[i] = (i * 31) % 251;
const parts: string[] = [];
for (let at = 0; at < BYTES; at += PART_BYTES)
    parts.push(await hash(data.slice(at, at + PART_BYTES)));
const file: ModelFile = { path: 'm/onnx/big.onnx', bytes: BYTES, sha256: await hash(data), parts };
const URL_ = 'http://x/models/m/onnx/big.onnx';

/** Cache Storage in memory; `room` is how many entries fit. */
class FakeCaches {
    all = new Map<string, Map<string, Uint8Array>>();
    room = Infinity;
    async open(name: string) {
        if (!this.all.has(name)) this.all.set(name, new Map());
        const m = this.all.get(name)!;
        const key = (r: any) => (typeof r === 'string' ? r : r.url);
        return {
            match: async (r: any) => {
                const v = m.get(key(r));
                return v && new Response(v.slice(), { headers: { 'content-length': String(v.length) } });
            },
            put: async (r: any, res: Response) => {
                if (m.size >= this.room) throw new DOMException('full', 'QuotaExceededError');
                m.set(key(r), new Uint8Array(await res.arrayBuffer()));
            },
            delete: async (r: any) => m.delete(key(r)),
            keys: async () => [...m.keys()].map((url) => ({ url })),
        };
    }
    keys = async () => [...this.all.keys()];
    delete = async (name: string) => this.all.delete(name);
    get stored() {
        return this.all.get('spy-model-' + file.sha256.slice(0, 16))?.size ?? 0;
    }
}
/** Locks as in the browser: one holder, the others wait. */
class FakeLocks {
    tail = Promise.resolve();
    request(_: string, o: { signal: AbortSignal }, work: () => Promise<void>) {
        const before = this.tail;
        const run = before.then(() => {
            if (o.signal.aborted) throw new DOMException('x', 'AbortError');
            return work();
        });
        this.tail = run.catch(() => {});
        return run;
    }
}
interface Line {
    ranges?: boolean;
    asked: string[];
    open: number;
    most: number;
    /** Changes a reply: null for a broken line. */
    bend?: (from: number, body: Uint8Array, nth: number) => Uint8Array | null | number;
}
function server(line: Line) {
    return async (_: string, init: RequestInit) => {
        const range = new Headers(init.headers).get('range');
        line.asked.push(range ?? 'all');
        line.most = Math.max(line.most, ++line.open);
        await new Promise((r) => setTimeout(r, 3));
        line.open--;
        if (init.signal?.aborted) throw new DOMException('x', 'AbortError');
        const [a, b] = range ? range.slice(6).split('-').map(Number) : [0, BYTES - 1];
        const ranged = line.ranges !== false && !!range;
        const from = ranged ? a : 0;
        const body = ranged ? data.subarray(a, b + 1) : data;
        const bent = line.bend ? line.bend(from, body, line.asked.length) : body;
        if (bent === null) throw new TypeError('network');
        if (typeof bent === 'number') return new Response('no', { status: bent });
        const cut = bent.length < body.length;
        const stream = new ReadableStream({
            start(c) {
                for (let i = 0; i < bent.length; i += 1 << 20) c.enqueue(bent.slice(i, i + (1 << 20)));
                if (cut) c.error(new TypeError('the line broke'));
                else c.close();
            },
        });
        return new Response(stream, ranged ? { status: 206, headers: { 'content-range': `bytes ${a}-${b}/${BYTES}` } } : { status: 200 });
    };
}
function setup(over: Partial<Line> = {}, tools: Partial<Tools> = {}, caches: any = new FakeCaches()) {
    const line: Line = { asked: [], open: 0, most: 0, ...over };
    const stop = new AbortController();
    const seen: number[] = [];
    const start = () =>
        modelCache('m', (n) => seen.push(n), stop.signal, [file], {
            fetch: server(line),
            caches,
            locks: null,
            sha256: hash,
            base: 'http://x/models/',
            quietMs: 2000,
            stuckMs: 400,
            pauseMs: 5,
            ...tools,
        });
    return { line, caches: caches as FakeCaches, stop, seen, start };
}
async function load(c: ReturnType<typeof modelCache>) {
    await c.prepare();
    const r = (await c.match(URL_))!;
    expect(Number(r.headers.get('content-length'))).toBe(BYTES);
    return hash(new Uint8Array(await r.arrayBuffer()));
}

describe('the file in parts', () => {
    test('the fixed list fits the files', () => {
        for (const f of MODEL_FILES) expect(f.parts.length).toBe(Math.ceil(f.bytes / PART_BYTES));
        expect(new Set(MODEL_FILES.map((f) => f.path)).size).toBe(MODEL_FILES.length);
    });
    test('six at once, whole and right, and nothing is loaded the second time', async () => {
        const s = setup();
        expect(await load(s.start())).toBe(file.sha256);
        expect(s.line.most).toBe(6);
        expect(s.line.asked).toHaveLength(parts.length);
        expect(s.seen.at(-1)).toBe(BYTES);
        expect(s.seen).toEqual([...s.seen].sort((a, b) => a - b));
        expect(await load(s.start())).toBe(file.sha256);
        expect(s.line.asked).toHaveLength(parts.length);
    });
    test('a missing part is loaded alone', async () => {
        const s = setup();
        await load(s.start());
        const kept = [...s.caches.all.values()].find((m) => m.size === parts.length)!;
        kept.delete(`${URL_}?part=4`);
        s.line.asked = [];
        expect(await load(s.start())).toBe(file.sha256);
        expect(s.line.asked).toEqual([`bytes=${PART_BYTES * 4}-${PART_BYTES * 5 - 1}`]);
    });
    test('a part that was damaged on the device is loaded again', async () => {
        const s = setup();
        await load(s.start());
        const kept = [...s.caches.all.values()].find((m) => m.size === parts.length)!;
        kept.get(`${URL_}?part=2`)![100] ^= 1;
        s.line.asked = [];
        expect(await load(s.start())).toBe(file.sha256);
        expect(s.line.asked).toEqual([`bytes=${PART_BYTES * 2}-${PART_BYTES * 3 - 1}`]);
        expect(await load(s.start())).toBe(file.sha256);
        expect(s.line.asked).toHaveLength(1);
    });
    test('a wrong part on the way is asked for again; always wrong is an error, not a wrong AI', async () => {
        const wrong = (b: Uint8Array) => { const c = b.slice(); c[5] ^= 1; return c; };
        let once = true;
        const s = setup({ bend: (from, b) => (from === PART_BYTES * 3 && once ? ((once = false), wrong(b)) : b) });
        expect(await load(s.start())).toBe(file.sha256);
        expect(s.line.asked).toHaveLength(parts.length + 1);
        const bad = setup({ bend: (from, b) => (from === PART_BYTES * 3 ? wrong(b) : b) });
        expect(load(bad.start())).rejects.toThrow('wrong hash');
    });
    test('after a break only the rest of the part is asked for', async () => {
        let broken = false;
        const s = setup({ bend: (from, b) => (from === PART_BYTES && !broken ? ((broken = true), b.subarray(0, 3 << 20)) : b) });
        expect(await load(s.start())).toBe(file.sha256);
        const again = s.line.asked.filter((r) => r.endsWith(`-${PART_BYTES * 2 - 1}`));
        expect(again).toHaveLength(2);
        expect(Number(again[1].slice(6).split('-')[0])).toBeGreaterThan(PART_BYTES);
    });
    test('a closed page goes on where it stopped', async () => {
        const s = setup();
        const first = s.start();
        const stopAt = setInterval(() => s.caches.stored >= 3 && s.stop.abort(), 1);
        await expect(first.prepare()).rejects.toThrow();
        clearInterval(stopAt);
        const had = s.caches.stored;
        expect(had).toBeGreaterThanOrEqual(3);
        const next = setup({}, {}, s.caches);
        expect(await load(next.start())).toBe(file.sha256);
        expect(next.line.asked.length).toBe(parts.length - had);
        expect(next.seen[0]).toBeGreaterThan(0);
    });
    test('a dead network ends in an error, a missing file at once', async () => {
        const dead = setup({ bend: () => null });
        await expect(dead.start().prepare()).rejects.toThrow('does not get on');
        const gone = setup({ bend: () => 404 });
        await expect(gone.start().prepare()).rejects.toThrow('404');
        expect(gone.line.asked.length).toBeLessThanOrEqual(6);
    });
    test('a server error in between is waited out', async () => {
        const s = setup({ bend: (_, b, n) => (n < 5 ? 503 : b) });
        expect(await load(s.start())).toBe(file.sha256);
    });
});

describe('a server without ranges', () => {
    test('the file comes in one piece, checked and kept', async () => {
        const s = setup({ ranges: false });
        expect(await load(s.start())).toBe(file.sha256);
        const asked = s.line.asked.length;
        expect(s.line.asked.filter((r) => r === 'all')).toHaveLength(1);
        expect(await load(s.start())).toBe(file.sha256);
        expect(s.line.asked).toHaveLength(asked);
    });
    test('a break in one piece starts over but keeps what is there', async () => {
        let n = 0;
        const s = setup({ ranges: false, bend: (_, b) => (++n === 7 ? b.subarray(0, PART_BYTES * 4 + 99) : b) });
        expect(await load(s.start())).toBe(file.sha256);
        expect(s.line.asked.filter((r) => r === 'all')).toHaveLength(2);
    });
    test('also without a cache', async () => {
        const s = setup({ ranges: false }, { caches: null });
        expect(await load(s.start())).toBe(file.sha256);
        expect(s.line.asked.filter((r) => r === 'all')).toHaveLength(1);
    });
});

describe('storage', () => {
    test('a private window without a cache still loads, a few parts at a time', async () => {
        const s = setup({}, { caches: null });
        expect(await load(s.start())).toBe(file.sha256);
        expect(s.line.asked).toHaveLength(parts.length);
        const locked = setup({}, {}, { open: async () => { throw new DOMException('x', 'SecurityError'); }, keys: async () => [] });
        expect(await load(locked.start())).toBe(file.sha256);
    });
    test('a full disk does not stop the loading', async () => {
        const s = setup();
        s.caches.room = 4;
        expect(await load(s.start())).toBe(file.sha256);
        expect(s.caches.stored).toBe(4);
    });
    test('a whole file from before is used, not loaded again, and a damaged one is replaced', async () => {
        const s = setup();
        const old = await s.caches.open('transformers-cache');
        await old.put(URL_, new Response(data));
        expect(await load(s.start())).toBe(file.sha256);
        expect(s.line.asked).toHaveLength(0);
        s.caches.all.get('transformers-cache')!.get(URL_)![9] ^= 1;
        expect(await load(s.start())).toBe(file.sha256);
        expect(s.line.asked).toHaveLength(1);
        expect(s.caches.all.get('transformers-cache')!.size).toBe(0);
    });
    test('old leftovers go away: a cut-off old file and parts of another version; small files stay', async () => {
        const s = setup();
        const old = await s.caches.open('transformers-cache');
        await old.put(URL_, new Response(data.slice(0, 100)));
        await old.put('http://x/models/m/config.json', new Response('{}'));
        await s.caches.open('spy-model-0000000000000000');
        const c = s.start();
        expect(await load(c)).toBe(file.sha256);
        expect([...s.caches.all.keys()]).not.toContain('spy-model-0000000000000000');
        expect([...s.caches.all.get('transformers-cache')!.keys()]).toEqual(['http://x/models/m/config.json']);
        expect(await (await c.match('http://x/models/m/config.json'))!.text()).toBe('{}');
    });
    test('two pages of one browser load the file once', async () => {
        const locks = new FakeLocks() as any;
        const s = setup({}, { locks });
        const [a, b] = await Promise.all([load(s.start()), load(s.start())]);
        expect([a, b]).toEqual([file.sha256, file.sha256]);
        expect(s.line.asked).toHaveLength(parts.length);
    });
});
