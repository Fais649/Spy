// Fetches the files of the AI for transformers.js and counts them while they come. The library's own progress report
// asks for the big model file twice: Chrome holds the second request back for 20 seconds, no percent shows in that time
// and the first download runs on for nothing. So the library gets no progress callback; its requests go through here.

/** A big file (the model's folder onnx/, or the engine) and how many of its bytes are here. */
export type FileProgress = (loaded: number, file: string) => void;

/** The engine that runs the model, in the progress. */
export const ENGINE_FILE = 'engine';
/** What the engine weighs on the line (packed). The browser only tells the unpacked size, so it counts when it is here. */
export const ENGINE_BYTES = 3_420_000;

/** The files of one load added up: never goes back, and starts the engine only when everything is here. */
export class LoadSum {
    private files = new Map<string, number>();

    constructor(private modelBytes: number) {}

    get total(): number {
        return this.modelBytes > 0 ? this.modelBytes + ENGINE_BYTES : 0;
    }

    add(loaded: number, file: string): { loaded: number; starting: boolean } {
        this.files.set(file, Math.max(loaded, this.files.get(file) ?? 0));
        const engine = this.files.get(ENGINE_FILE) ?? 0;
        const all = [...this.files.values()].reduce((a, b) => a + b, 0);
        const model = Math.min(all - engine, this.modelBytes);
        const sum = model + Math.min(engine, ENGINE_BYTES);

        return { loaded: sum, starting: this.total > 0 && sum >= this.total };
    }
}

/** The response counts its bytes when the library reads it, and needs the memory for the file only once. */
export function counted(
    response: Response,
    onBytes: (loaded: number) => void,
): Response {
    const read = async (): Promise<ArrayBuffer> => {
        const packed = response.headers.get('content-encoding');
        const size = packed
            ? 0
            : Number(response.headers.get('content-length')) || 0;
        let bytes = new Uint8Array(size);
        let loaded = 0;
        const reader = response.body!.getReader();

        for (;;) {
            const { done, value } = await reader.read();

            if (done) {
                break;
            }

            if (loaded + value.length > bytes.length) {
                const bigger = new Uint8Array(
                    Math.max(loaded + value.length, bytes.length * 2),
                );
                bigger.set(bytes.subarray(0, loaded));
                bytes = bigger;
            }

            bytes.set(value, loaded);
            loaded += value.length;
            onBytes(loaded);
        }

        return loaded === bytes.length
            ? bytes.buffer
            : bytes.buffer.slice(0, loaded);
    };

    if (response.body) {
        Object.defineProperty(response, 'arrayBuffer', { value: read });
    }

    return response;
}

const bigFile = (url: string) => url.match(/\/(onnx\/[^?#]+)/)?.[1] ?? null;

interface Store {
    match: (key: string) => Promise<Response | undefined>;
    put: (key: string, response: Response) => Promise<void>;
}

/** The requests and the browser's cache for one load. */
export class AiFiles {
    private engine: Promise<Response | null> | null = null;

    constructor(
        private progress: FileProgress,
        private engineUrl: string | null,
        private open: (() => Promise<Store>) | null,
        private get = globalThis.fetch.bind(globalThis),
    ) {}

    /** Gets the engine at the same time as the model; the library would only ask for it afterwards. */
    startEngine(): void {
        const url = this.engineUrl;

        if (!url) {
            return this.progress(ENGINE_BYTES, ENGINE_FILE);
        }

        this.engine = (async () => {
            try {
                if (await this.match(url)) {
                    return null;
                }

                const r = await this.get(url);

                // Only a whole engine is handed on. Without one the library asks again and says what is wrong.
                return r.ok
                    ? new Response(await r.arrayBuffer(), {
                          headers: { 'content-type': 'application/wasm' },
                      })
                    : null;
            } catch {
                return null;
            } finally {
                this.progress(ENGINE_BYTES, ENGINE_FILE);
            }
        })();
    }

    fetch = async (
        input: string | URL,
        init?: RequestInit,
    ): Promise<Response> => {
        const url = String(input);

        if (this.engine && url === this.engineUrl) {
            const early = await this.engine;
            this.engine = null;

            if (early) {
                return early;
            }
        }

        const response = await this.get(input, init);

        return response.ok ? this.count(url, response) : response;
    };

    match = async (key: string): Promise<Response | undefined> => {
        const found = await (await this.open?.())?.match(key);

        return found && this.count(key, found);
    };

    put = async (key: string, response: Response): Promise<void> => {
        await (await this.open?.())?.put(key, response);
    };

    private count(url: string, response: Response): Response {
        const file = bigFile(url);

        return file
            ? counted(response, (n) => this.progress(n, file))
            : response;
    }
}
