// Loads the AI's big files in parts, several at once, and keeps the parts in the browser's cache. Every part is
// checked against its fixed hash (see modelFiles.ts). A part that is there is never loaded again, so a closed page
// or a dead network only costs the parts that were on their way. The AI engine reads the file from the parts one
// after the other: at no time is there a second whole copy, neither in memory nor on the disk.
import { MODEL_FILES, PART_BYTES, type ModelFile } from './modelFiles';

/** Parts on their way at the same time. */
export const PARTS_AT_ONCE = 6;
/** A request without a single byte for this long is given up and asked again. */
const QUIET_MS = 20_000;
/** So many breaks in a row without getting any further: something is wrong that waiting does not cure. */
const BREAKS = 12;
/** Nothing at all has arrived for this long, however often it was asked: loading has failed. */
const STUCK_MS = 60_000;
const CACHE_PREFIX = 'spy-model-';
/** Where transformers.js kept the whole file until December 2026. It still keeps the small files there. */
const OLD_CACHE = 'transformers-cache';

/** What the browser offers; the tests bring their own. */
export interface Tools {
    fetch: (url: string, init: RequestInit) => Promise<Response>;
    /** Null when the browser has no cache (some private windows). */
    caches: CacheStorage | null;
    locks: LockManager | null;
    sha256: ((bytes: Uint8Array<ArrayBuffer>) => Promise<string>) | null;
    base: string;
    quietMs: number;
    stuckMs: number;
    /** The wait before the first repeat; it doubles up to 8 s. */
    pauseMs: number;
}

export function browserTools(): Tools {
    const subtle = globalThis.crypto?.subtle;
    return {
        fetch: (url, init) => fetch(url, init),
        caches: typeof caches === 'undefined' ? null : caches,
        locks: globalThis.navigator?.locks ?? null,
        sha256: subtle
            ? async (bytes) =>
                  Array.from(
                      new Uint8Array(await subtle.digest('SHA-256', bytes)),
                      (b) => b.toString(16).padStart(2, '0'),
                  ).join('')
            : null,
        base: `${globalThis.location?.origin ?? ''}/models/`,
        quietMs: QUIET_MS,
        stuckMs: STUCK_MS,
        pauseMs: 500,
    };
}

/** The server or a proxy on the way does not send parts of a file. */
class NoRanges extends Error {}
/** Asking again does not help. */
class Final extends Error {}

const aborted = () => new DOMException('stopped', 'AbortError');

/** One big file: gets its parts and hands them out in order. */
export class PartLoader {
    /** Bytes that are here or arriving. */
    private have = 0;
    private most = 0;
    /** When the last byte came, and the breaks since the loading last got further. */
    private lastByte = Date.now();
    private breaks = 0;
    private cache: Cache | null = null;
    private stored = new Set<number>();
    private inOnePiece = false;
    private oldFile: Response | null = null;

    constructor(
        private file: ModelFile,
        private tools: Tools,
        private onBytes: (loaded: number, total: number) => void,
        private signal: AbortSignal,
    ) {}

    private get url() {
        return this.tools.base + this.file.path;
    }
    private key(part: number) {
        return `${this.url}?part=${part}`;
    }
    private size(part: number) {
        return Math.min(PART_BYTES, this.file.bytes - part * PART_BYTES);
    }

    private count(bytes: number) {
        this.have += bytes;
        if (bytes > 0) this.lastByte = Date.now();
        if (this.have <= this.most) return;
        this.most = this.have;
        this.breaks = 0;
        this.onBytes(this.most, this.file.bytes);
    }

    private sleep(ms: number) {
        return new Promise<void>((resolve, reject) => {
            if (this.signal.aborted) return reject(aborted());
            const stop = () => {
                clearTimeout(t);
                reject(aborted());
            };
            const t = setTimeout(() => {
                this.signal.removeEventListener('abort', stop);
                resolve();
            }, ms);
            this.signal.addEventListener('abort', stop, { once: true });
        });
    }

    /** Brings every part into the browser's cache, as far as the browser lets us. */
    async prepare(): Promise<void> {
        this.lastByte = Date.now();
        await this.openCache();
        if (this.oldFile) return this.count(this.file.bytes);
        if (!this.cache) return this.onBytes(0, this.file.bytes);
        await this.alone(async () => {
            await this.lookAtStored();
            this.onBytes(this.most, this.file.bytes);
            await this.fillCache();
        });
        if (this.stored.size === this.file.parts.length) await this.dropOld();
    }

    private async openCache() {
        const { caches } = this.tools;
        if (!caches) return;
        try {
            this.cache = await caches.open(this.cacheName);
            // Parts of a version of the AI that no page asks for any more.
            const wanted = MODEL_FILES.map(cacheName);
            for (const name of await caches.keys())
                if (
                    name.startsWith(CACHE_PREFIX) &&
                    name !== this.cacheName &&
                    !wanted.includes(name)
                )
                    await caches.delete(name);
            await this.lookAtStored();
            if (this.stored.size === this.file.parts.length) return;
            // A whole file from before this version: used as it is, not loaded again.
            const old = await (
                await caches.open(OLD_CACHE)
            ).match(this.url);
            if (
                old?.body &&
                Number(old.headers.get('content-length')) === this.file.bytes
            )
                this.oldFile = old;
        } catch {
            this.cache = null;
            this.stored.clear();
        }
    }
    private get cacheName() {
        return cacheName(this.file);
    }

    private async dropOld() {
        try {
            const old = await this.tools.caches?.open(OLD_CACHE);
            await old?.delete(this.url);
        } catch {
            /* it stays */
        }
    }

    private async lookAtStored() {
        if (!this.cache) return;
        const before = this.stored.size;
        for (const request of await this.cache.keys()) {
            const part = Number(new URL(request.url).searchParams.get('part'));
            if (part < this.file.parts.length) this.stored.add(part);
        }
        if (this.stored.size === before) return;
        let bytes = 0;
        for (const part of this.stored) bytes += this.size(part);
        this.count(bytes - this.have);
    }

    /** Only one page of this browser loads the file; the others watch the parts arrive and then use them. */
    private async alone(work: () => Promise<void>) {
        const { locks } = this.tools;
        if (!locks) return work();
        const waiting = new AbortController();
        const stop = () => waiting.abort();
        this.signal.addEventListener('abort', stop, { once: true });
        let mine = false;
        const watch = setInterval(() => {
            if (mine) return;
            void this.lookAtStored().catch(() => {});
            // The other page has the lock but does nothing with it (frozen): go on without it.
            if (Date.now() - this.lastByte > this.tools.stuckMs) stop();
        }, 1500);
        try {
            await locks.request(
                this.cacheName,
                { signal: waiting.signal },
                () => {
                    mine = true;
                    clearInterval(watch);
                    return work();
                },
            );
        } catch (e) {
            if (mine || this.signal.aborted) throw e;
            this.lastByte = Date.now();
            await work();
        } finally {
            clearInterval(watch);
            this.signal.removeEventListener('abort', stop);
        }
    }

    private async fillCache() {
        const missing = this.file.parts
            .map((_, i) => i)
            .filter((i) => !this.stored.has(i));
        const line = async () => {
            while (missing.length && this.cache && !this.inOnePiece) {
                const part = missing.shift()!;
                try {
                    await this.keep(part, await this.loadPart(part));
                } catch (e) {
                    if (!(e instanceof NoRanges)) throw e;
                    this.inOnePiece = true;
                }
            }
        };
        // All lines end before an error goes on: none may work on in the background.
        const ends = await Promise.allSettled(
            Array.from({ length: PARTS_AT_ONCE }, line),
        );
        for (const end of ends) if (end.status === 'rejected') throw end.reason;
        if (this.inOnePiece && this.cache)
            for await (const [part, bytes] of this.wholeFile(0)) {
                await this.keep(part, bytes);
                if (!this.cache) break;
            }
    }

    /** Stores a part. A full disk ends the storing, not the loading: the rest then goes straight to the engine. */
    private async keep(part: number, bytes: Uint8Array<ArrayBuffer>) {
        if (!this.cache || this.stored.has(part)) return;
        try {
            await this.cache.put(
                this.key(part),
                new Response(bytes, {
                    headers: { 'content-length': String(bytes.length) },
                }),
            );
            this.stored.add(part);
        } catch {
            this.have -= bytes.length;
            this.cache = null;
        }
    }

    private async isRight(part: number, bytes: Uint8Array<ArrayBuffer>) {
        return (
            bytes.length === this.size(part) &&
            (!this.tools.sha256 ||
                (await this.tools.sha256(bytes)) === this.file.parts[part])
        );
    }

    /** Runs a request again until it works, fails for good, or nothing has arrived for too long. */
    private async persist<T>(work: () => Promise<T>): Promise<T> {
        for (let pause = this.tools.pauseMs; ; pause = Math.min(8000, pause * 2)) {
            const before = this.most;
            try {
                return await work();
            } catch (e) {
                if (this.signal.aborted) throw aborted();
                if (e instanceof Final || e instanceof NoRanges) throw e;
                if (
                    Date.now() - this.lastByte > this.tools.stuckMs ||
                    ++this.breaks > BREAKS * PARTS_AT_ONCE
                )
                    throw new Final(
                        `the download does not get on (${e instanceof Error ? e.message : e})`,
                    );
            }
            if (this.most > before) pause = this.tools.pauseMs;
            await this.sleep(pause);
        }
    }

    /** One request whose body is read to the end; a line that has gone quiet counts as broken. */
    private async read(
        range: string | null,
        take: (response: Response) => (bytes: Uint8Array) => void | Promise<void>,
        stop = new AbortController(),
    ) {
        const end = () => stop.abort();
        this.signal.addEventListener('abort', end, { once: true });
        let quiet = setTimeout(end, this.tools.quietMs);
        try {
            const response = await this.tools.fetch(this.url, {
                headers: range ? { Range: range } : {},
                // The parts go to our own cache: a second copy in the browser's page cache helps nobody.
                cache: 'no-store',
                signal: stop.signal,
            });
            if (response.status >= 400) {
                const text = `the server answered ${response.status}`;
                throw [408, 425, 429].includes(response.status) ||
                    response.status >= 500
                    ? new Error(text)
                    : new Final(text);
            }
            if (!response.body) throw new Error('empty reply');
            const use = take(response);
            const reader = response.body.getReader();
            for (;;) {
                const { done, value } = await reader.read();
                if (done) return;
                clearTimeout(quiet);
                await use(value);
                quiet = setTimeout(end, this.tools.quietMs);
            }
        } finally {
            clearTimeout(quiet);
            this.signal.removeEventListener('abort', end);
            stop.abort(); // ends a body that nobody reads any more
        }
    }

    private async loadPart(part: number): Promise<Uint8Array<ArrayBuffer>> {
        const from = part * PART_BYTES;
        const size = this.size(part);
        const bytes = new Uint8Array(size);
        for (let wrong = 0; wrong < 3; wrong++) {
            let got = 0;
            try {
                await this.persist(async () => {
                    // After a break only the rest of the part is asked for.
                    if (got < size)
                        await this.read(
                            `bytes=${from + got}-${from + size - 1}`,
                            (response) => {
                                const range =
                                    response.headers.get('content-range');
                                if (
                                    response.status !== 206 ||
                                    (range &&
                                        !range.startsWith(
                                            `bytes ${from + got}-`,
                                        ))
                                )
                                    throw new NoRanges();
                                return (chunk) => {
                                    if (got + chunk.length > size)
                                        throw new NoRanges();
                                    bytes.set(chunk, got);
                                    got += chunk.length;
                                    this.count(chunk.length);
                                };
                            },
                        );
                    if (got < size) throw new Error('the part ended early');
                });
            } catch (e) {
                this.count(-got);
                throw e;
            }
            if (await this.isRight(part, bytes)) return bytes;
            this.count(-got);
        }
        throw new Final('the file is damaged (wrong hash)');
    }

    /** Without ranges: the whole file over one connection, cut into the same parts, from this part on. */
    private async *wholeFile(
        first: number,
    ): AsyncGenerator<[number, Uint8Array<ArrayBuffer>]> {
        let next = first;
        let wrong = 0;
        let left = false; // nobody reads the parts any more
        let request: AbortController | null = null;
        let room = () => {};
        try {
        // A small pipe between the request, which pushes, and the reader of the parts, who pulls.
        while (next < this.file.parts.length) {
            const ready: [number, Uint8Array<ArrayBuffer>][] = [];
            let wake = () => {};
            let ended = false;
            let failed: unknown = null;
            const run = this.persist(async () => {
                let at = 0;
                let part = next;
                let bytes = new Uint8Array(this.size(part));
                let got = 0;
                if (left) throw new Final('stopped');
                request = new AbortController();
                try {
                    await this.read(null, () => async (chunk) => {
                        let i = 0;
                        const start = part * PART_BYTES;
                        // After a break it begins at the start again: skip what is there already.
                        if (at < start) i = Math.min(chunk.length, start - at);
                        at += chunk.length;
                        while (i < chunk.length) {
                            if (part >= this.file.parts.length)
                                throw new Final('the file is too long');
                            const n = Math.min(
                                chunk.length - i,
                                bytes.length - got,
                            );
                            bytes.set(chunk.subarray(i, i + n), got);
                            i += n;
                            got += n;
                            if (!this.stored.has(part)) this.count(n);
                            if (got < bytes.length) continue;
                            if (!(await this.isRight(part, bytes))) {
                                throw ++wrong < 3
                                    ? new Error('a part is damaged')
                                    : new Final(
                                          'the file is damaged (wrong hash)',
                                      );
                            }
                            ready.push([part, bytes]);
                            next = ++part;
                            got = 0;
                            wake();
                            if (part < this.file.parts.length)
                                bytes = new Uint8Array(this.size(part));
                            // The reader is slower than the line: hold the line, not the file in memory.
                            while (ready.length > 1 && !left && !this.signal.aborted)
                                await new Promise<void>((r) => (room = r));
                            if (left) throw new Final('stopped');
                        }
                    }, request);
                    if (next < this.file.parts.length)
                        throw new Error('the file ended early');
                } catch (e) {
                    if (!this.stored.has(part)) this.count(-got);
                    throw e;
                }
            }).then(
                () => (ended = true),
                (e) => {
                    failed = e;
                    ended = true;
                },
            );
            void run.then(() => wake());
            while (!ended || ready.length) {
                if (!ready.length) {
                    await new Promise<void>((r) => {
                        wake = r;
                        if (ended || ready.length) r();
                    });
                    continue;
                }
                const item = ready.shift()!;
                room();
                yield item;
            }
            if (failed) throw failed;
        }
        } finally {
            left = true;
            room();
            (request as AbortController | null)?.abort();
        }
    }

    /** The file from its first byte to its last, part by part: from the cache, and what is not there from the server. */
    private async *inOrder(): AsyncGenerator<Uint8Array<ArrayBuffer>> {
        this.lastByte = Date.now();
        const total = this.file.parts.length;
        const coming = new Map<number, Promise<Uint8Array<ArrayBuffer>>>();
        const old = this.oldFile ? oldParts(this.oldFile, this.file) : null;
        let oldIsWrong = false;
        let whole: ReturnType<PartLoader['wholeFile']> | null = null;
        for (let part = 0; part < total; part++) {
            if (this.signal.aborted) throw aborted();
            const kept = old
                ? ((await old.next().catch(() => null))?.value ?? null)
                : await this.fromCache(part);
            if (kept && (await this.isRight(part, kept))) {
                yield kept;
                continue;
            }
            if (old) oldIsWrong = true;
            if (this.stored.delete(part) || old) {
                // Damaged on this device: load this part again.
                await this.cache?.delete(this.key(part)).catch(() => {});
                this.count(-this.size(part));
            }
            let bytes: Uint8Array<ArrayBuffer> | null = null;
            if (!this.inOnePiece) {
                for (
                    let ahead = part;
                    ahead < Math.min(total, part + (old ? 1 : PARTS_AT_ONCE));
                    ahead++
                )
                    if (!this.stored.has(ahead) && !coming.has(ahead)) {
                        const p = this.loadPart(ahead);
                        p.catch(() => {});
                        coming.set(ahead, p);
                    }
                try {
                    bytes = await coming.get(part)!;
                } catch (e) {
                    if (!(e instanceof NoRanges)) throw e;
                    this.inOnePiece = true;
                    await Promise.allSettled(coming.values());
                }
                coming.delete(part);
            }
            if (!bytes) {
                whole ??= this.wholeFile(part);
                for (;;) {
                    const { value } = await whole.next();
                    if (!value) throw new Error('the file ended early');
                    if (value[0] < part) continue;
                    bytes = value[1];
                    break;
                }
            }
            if (!old) await this.keep(part, bytes);
            yield bytes;
        }
        if (oldIsWrong) await this.dropOld();
    }

    private async fromCache(part: number) {
        if (!this.stored.has(part)) return null;
        try {
            const cache =
                this.cache ?? (await this.tools.caches?.open(this.cacheName));
            const kept = await cache?.match(this.key(part));
            return kept ? new Uint8Array(await kept.arrayBuffer()) : null;
        } catch {
            return null;
        }
    }

    /** The file as the AI engine reads it. Nothing is read before the engine asks for it. */
    response(): Response {
        const parts = this.inOrder();
        return new Response(
            new ReadableStream<Uint8Array>(
                {
                    pull: async (out) => {
                        const { done, value } = await parts.next();
                        if (done) out.close();
                        else out.enqueue(value);
                    },
                    cancel: async () => void (await parts.return(undefined)),
                },
                { highWaterMark: 0 },
            ),
            { headers: { 'content-length': String(this.file.bytes) } },
        );
    }
}

const cacheName = (file: ModelFile) => CACHE_PREFIX + file.sha256.slice(0, 16);

/** The whole file of the old cache, cut into the same parts. */
async function* oldParts(
    response: Response,
    file: ModelFile,
): AsyncGenerator<Uint8Array<ArrayBuffer>> {
    const reader = response.body!.getReader();
    let rest: Uint8Array = new Uint8Array(0);
    for (let part = 0; part < file.parts.length; part++) {
        const bytes = new Uint8Array(
            Math.min(PART_BYTES, file.bytes - part * PART_BYTES),
        );
        let got = 0;
        while (got < bytes.length) {
            if (!rest.length) {
                const { done, value } = await reader.read();
                if (done) return;
                rest = value;
                continue;
            }
            const n = Math.min(rest.length, bytes.length - got);
            bytes.set(rest.subarray(0, n), got);
            rest = rest.subarray(n);
            got += n;
        }
        yield bytes;
    }
}

/**
 * The cache transformers.js reads and writes. The big files of this model come from their parts; `prepare` brings
 * them here first. Everything else (settings, word list, the engine) stays where transformers.js kept it.
 */
export function modelCache(
    model: string,
    onBytes: (loaded: number, total: number) => void,
    signal: AbortSignal,
    files: ModelFile[] = MODEL_FILES,
    tools: Tools = browserTools(),
) {
    const mine = files.filter((f) => f.path.startsWith(`${model}/`));
    const total = mine.reduce((sum, f) => sum + f.bytes, 0);
    const loaded = mine.map(() => 0);
    const loaders = mine.map(
        (file, i) =>
            new PartLoader(
                file,
                tools,
                (bytes) => {
                    loaded[i] = bytes;
                    onBytes(
                        loaded.reduce((a, b) => a + b, 0),
                        total,
                    );
                },
                signal,
            ),
    );
    const small = async () => {
        try {
            return (await tools.caches?.open(OLD_CACHE)) ?? null;
        } catch {
            return null;
        }
    };
    const find = (request: string) => {
        const path = String(request).split('/models/')[1];
        return mine.findIndex((f) => f.path === path);
    };
    return {
        total,
        async prepare() {
            // One file after the other: each already uses all lines.
            for (const loader of loaders) await loader.prepare();
        },
        async match(request: string): Promise<Response | undefined> {
            const i = find(request);
            if (i >= 0) return loaders[i].response();
            return (await small())?.match(request);
        },
        async put(request: string, response: Response): Promise<void> {
            if (find(request) >= 0) return;
            await (await small())?.put(request, response);
        },
    };
}
