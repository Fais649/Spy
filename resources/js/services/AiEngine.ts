import {
    env,
    pipeline,
    TextGenerationChatOutput,
    TextGenerationOutput,
    TextGenerationPipeline,
} from '@huggingface/transformers';

env.allowRemoteModels = false;
env.allowLocalModels = true;
env.localModelPath = '/models/';
// Without Cache Storage (some private modes) transformers.js refuses to load at all: load without caching instead.
env.useBrowserCache = typeof caches !== 'undefined';

export type ModelLoadStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface ModelLoadProgress {
    status: ModelLoadStatus;
    /** Bytes of the big files that are here, and how many there are in all. */
    loaded: number;
    total: number;
    /** Everything is here: the engine starts. */
    starting: boolean;
}

export type ProgressCallback = (progress: ModelLoadProgress) => void;

interface ChatMessage {
    role: 'system' | 'user' | 'assistant';
    content: string;
}

export interface ModelInfo {
    id: string;
    name: string;
    size: string;
    /** All its big files together (the folder onnx/). */
    bytes: number;
}

/** Phones and tablets never load a model: too big for their memory, and it froze the page while its player typed. */
export function isPhoneOrTablet(): boolean {
    if (typeof navigator === 'undefined') return false;
    const ua = navigator.userAgent || '';
    if (
        /iPhone|iPad|iPod|Android|Mobile|Silk|Kindle|BlackBerry|Opera Mini|IEMobile/i.test(
            ua,
        )
    )
        return true;
    // iPadOS reports itself as a Mac; a Mac with a touch screen is an iPad.
    return /Macintosh/i.test(ua) && (navigator.maxTouchPoints ?? 0) > 1;
}

let gpuCheck: Promise<boolean> | null = null;
/** Whether this browser offers WebGPU with a usable adapter. */
export function hasWebGPU(): Promise<boolean> {
    gpuCheck ??= (async () => {
        if (typeof navigator === 'undefined' || !('gpu' in navigator))
            return false;
        try {
            return !!(await (navigator as any).gpu.requestAdapter());
        } catch {
            return false;
        }
    })();
    return gpuCheck;
}

/** What this device can do with the model: webgpu, wasm (a computer without WebGPU: only when nobody has WebGPU), none (phones). */
export type AiCapability = 'webgpu' | 'wasm' | 'none';
export async function aiCapability(): Promise<AiCapability> {
    try {
        if (localStorage.getItem('spyFakeAi') === '1')
            return (
                (localStorage.getItem('spyFakeCap') as AiCapability) ||
                (isPhoneOrTablet() ? 'none' : 'webgpu')
            );
    } catch {
        /* no storage */
    }
    if (isPhoneOrTablet()) return 'none';
    // Chromium says how much memory there is (0.25 to 8 GB): with 2 GB or less the tab would only crash.
    if (((navigator as any).deviceMemory ?? 8) <= 2) return 'none';
    return (await hasWebGPU()) ? 'webgpu' : 'wasm';
}

export const availableModels: ModelInfo[] = [
    {
        id: 'smollm2-360m-instruct',
        name: 'SmolLM2 360M',
        size: '369 MB',
        bytes: 387_943_246,
    },
    {
        id: 'gemma-3-1b-it',
        name: 'Gemma 3 1B (Google)',
        size: '859 MB',
        bytes: 859_454_179,
    },
];

/** The model's own thread (see ai.worker.ts); null when the browser cannot start it (then the page's thread runs it). */
class ModelWorker {
    private worker: Worker;
    private nextId = 1;
    private waiting = new Map<
        number,
        {
            resolve: (v: any) => void;
            reject: (e: Error) => void;
            progress?: (loaded: number, file: string) => void;
        }
    >();
    ready: Promise<void>;

    constructor(onTick: () => void) {
        this.worker = new Worker(new URL('./ai.worker.ts', import.meta.url), {
            type: 'module',
        });
        this.ready = new Promise((resolve, reject) => {
            const t = setTimeout(
                () => reject(new Error('the model thread did not start')),
                10_000,
            );
            this.worker.onerror = (e) => {
                clearTimeout(t);
                reject(new Error(e.message || 'the model thread failed'));
                this.waiting.forEach((w) =>
                    w.reject(new Error('the model thread failed')),
                );
                this.waiting.clear();
            };
            this.worker.onmessage = (e: MessageEvent<any>) => {
                const m = e.data;
                if (m.type === 'hello') {
                    clearTimeout(t);
                    return resolve();
                }
                if (m.type === 'tick') return onTick();
                const w = this.waiting.get(m.id);
                if (!w) return;
                if (m.type === 'progress')
                    return w.progress?.(m.loaded, m.file);
                this.waiting.delete(m.id);
                if (m.type === 'error') w.reject(new Error(m.message));
                else w.resolve(m);
            };
        });
    }
    private call(
        msg: Record<string, unknown>,
        progress?: (loaded: number, file: string) => void,
    ): Promise<any> {
        const id = this.nextId++;
        return new Promise((resolve, reject) => {
            this.waiting.set(id, { resolve, reject, progress });
            this.worker.postMessage({ ...msg, id });
        });
    }
    load(
        model: string,
        device: 'webgpu' | 'wasm',
        progress: (loaded: number, file: string) => void,
    ) {
        return this.call({ type: 'load', model, device }, progress);
    }
    async generate(
        messages: ChatMessage[],
        options: Record<string, unknown>,
    ): Promise<string> {
        return (await this.call({ type: 'generate', messages, options })).text;
    }
    stop() {
        this.worker.terminate();
    }
}

class AIEngine {
    private generator: TextGenerationPipeline | null = null;
    private thread: ModelWorker | null = null;
    /** The thread of a load that is not finished. */
    private loading: ModelWorker | null = null;
    private progressCallback: ProgressCallback | null = null;
    private loadToken = 0;
    private _status: ModelLoadStatus = 'idle';
    // The smaller model is the default: less to download on phones; Gemma stays selectable in the lobby.
    currentModelId: string = 'smollm2-360m-instruct';

    // Base system instructions and few-shot examples to seed every session
    private readonly baseMessages: ChatMessage[] = [
        {
            role: 'system',
            content:
                'You are a millennial texting friends. Lowercase. Self-deprecating observational humor tied to the question. No emojis. Never mention AI.',
        },
        { role: 'user', content: 'whats worse than trump' },
        {
            role: 'assistant',
            content: 'my wifi cutting out during a work call',
        },
        { role: 'user', content: 'why was 6 afraid of 7' },
        { role: 'assistant', content: 'because 7 is a known gossip' },
        { role: 'user', content: 'whats the worst thing to say at a wedding' },
        { role: 'assistant', content: 'i do but like not forever right' },
        { role: 'user', content: 'how do you know youre getting old' },
        {
            role: 'assistant',
            content: 'when you get excited about a new sponge',
        },
    ];

    private history: ChatMessage[] = [];

    get status(): ModelLoadStatus {
        return this._status;
    }

    setProgressCallback(cb: ProgressCallback): void {
        this.progressCallback = cb;
    }

    public startNewSession(): void {
        this.history = [...this.baseMessages];
    }

    /** Called every few seconds by the AI's own thread, also while the page is in the background. */
    onTick: () => void = () => {};

    /** Loads this model; the promise fails when it cannot. Calling it again after a failure starts afresh. */
    async load(modelId: string): Promise<void> {
        if (modelId === this.currentModelId && this._status === 'ready') return;
        this.cancel();
        this.currentModelId = modelId;
        await this.initModel();
    }

    /** Stops a load or drops a loaded model. */
    cancel(): void {
        this.loadToken++;
        this.generator = null;
        this.thread?.stop();
        this.loading?.stop();
        this.thread = this.loading = null;
        this._status = 'idle';
    }

    /** The stand-in AI of the tests is on (for the analytics: 'stand-in' instead of a model name). */
    get isFake(): boolean {
        return this.fake;
    }

    /** Tests set localStorage.spyFakeAi = '1': no download, a stand-in answer. */
    private get fake(): boolean {
        try {
            return localStorage.getItem('spyFakeAi') === '1';
        } catch {
            return false;
        }
    }

    private async initModel(): Promise<void> {
        this._status = 'loading';
        const token = ++this.loadToken; // a load that was stopped must not touch what came after it
        const total =
            availableModels.find((m) => m.id === this.currentModelId)?.bytes ??
            0;
        const files = new Map<string, number>();
        let starting = false;
        const progress = (loaded: number, file: string) => {
            if (token !== this.loadToken || !file.includes('onnx/')) return;
            files.set(file, loaded);
            const sum = [...files.values()].reduce((a, b) => a + b, 0);
            starting = total > 0 && sum >= total;
            this.emitProgress('loading', Math.min(sum, total), total, starting);
        };
        try {
            if (this.fake) await this.fakeLoad(token, total, progress);
            else await this.realLoad(token, progress);
        } catch (err) {
            if (token !== this.loadToken) return;
            this._status = 'error';
            throw err;
        }
        if (token !== this.loadToken) return;
        this._status = 'ready';
        this.startNewSession();
        this.emitProgress('ready', total, total, false);
    }

    /**
     * No download. localStorage.spyFakeLoad: seconds it takes (default 1), 'fail' (breaks at 40 %) or 'stuck' (nothing
     * comes any more after 40 %). It is read while it runs, so a test can change it and press "Try again".
     */
    private async fakeLoad(
        token: number,
        total: number,
        progress: (loaded: number, file: string) => void,
    ): Promise<void> {
        const plan = localStorage.getItem('spyFakeLoad') ?? '1';
        const seconds = Number(plan) || 4;
        for (let t = 0.25; t <= seconds; t += 0.25) {
            await new Promise((r) => setTimeout(r, 250));
            if (token !== this.loadToken) return;
            if (!Number(plan) && t / seconds > 0.4) {
                if (plan === 'fail') throw new Error('stand-in failure');
                continue;
            }
            progress((total * t) / seconds, 'onnx/stand-in');
        }
        if (plan === 'stuck') await new Promise(() => {});
    }

    private async realLoad(
        token: number,
        progress: (loaded: number, file: string) => void,
    ): Promise<void> {
        const device = await this.detectDevice();
        // First choice: the model's own thread, so this page never freezes.
        let thread: ModelWorker | null = null;
        try {
            thread = this.loading = new ModelWorker(() => this.onTick());
            await thread.ready;
        } catch (err) {
            console.warn(
                '[AiEngine] no model thread, running the model on the page',
                err,
            );
            thread?.stop();
            this.loading = thread = null;
        }
        if (token !== this.loadToken) return void thread?.stop();
        if (thread) {
            try {
                await thread.load(this.currentModelId, device, progress);
            } catch (err) {
                thread.stop();
                if (this.loading === thread) this.loading = null;
                throw err;
            }
            if (token !== this.loadToken) return void thread.stop();
            this.loading = null;
            this.thread = thread;
            return;
        }
        const generator = (await pipeline(
            'text-generation',
            this.currentModelId,
            {
                device,
                dtype: 'q4',
                progress_callback: (p: any) => {
                    if (p.status === 'progress')
                        progress(Number(p.loaded ?? 0), p.file ?? '');
                },
            },
        )) as TextGenerationPipeline;
        if (token === this.loadToken) this.generator = generator;
    }

    private async detectDevice(): Promise<'webgpu' | 'wasm'> {
        return (await hasWebGPU()) ? 'webgpu' : 'wasm';
    }

    private fakeCalls = 0;

    /** The chat for one answer: the base prompt with the length to keep to, the examples, the question. */
    static messagesFor(
        base: ChatMessage[],
        question: string,
        words?: { min: number; max: number; target: number },
    ): ChatMessage[] {
        const length = words
            ? ` Answer in about ${words.target} words, never fewer than ${words.min} or more than ${words.max}.`
            : '';
        return [
            { ...base[0], content: base[0].content + length },
            ...base.slice(1),
            { role: 'user', content: question },
        ];
    }

    /** Room for the longest allowed answer and a little more (the caller counts and cuts). */
    static maxTokens(words?: { max: number }): number {
        return Math.min(60, (words?.max ?? 10) * 3 + 6);
    }

    async generateAnswer(
        question: string,
        words?: { min: number; max: number; target: number },
        /** Another try: let the wording vary. Without it the model writes the same text every time. */
        again = false,
    ): Promise<string> {
        if (this.fake) {
            await new Promise((r) => setTimeout(r, 1200));
            // Stand-in answers of different lengths, so the length rules get exercised in tests.
            const lines = [
                'owning eleven plants and naming none of them',
                'my biggest weakness is reading terms and conditions every single time i sign up for anything new',
                'jazz',
                'pretending to like jazz at dinner parties',
                'a nap',
                'tea',
            ];
            return lines[(question.length + this.fakeCalls++) % lines.length];
        }
        const messages = AIEngine.messagesFor(
            this.history.length ? this.history : this.baseMessages,
            question,
            words,
        );
        const options = {
            max_new_tokens: AIEngine.maxTokens(words),
            temperature: 0.2 + Math.random() * 0.45,
            repetition_penalty: 1.1,
            ...(again ? { do_sample: true } : {}),
        };
        if (this.thread) {
            return await Promise.race([
                this.thread.generate(messages, options),
                new Promise<string>((_, reject) =>
                    setTimeout(
                        () => reject(new Error('the model took too long')),
                        60_000,
                    ),
                ),
            ]);
        }
        if (!this.generator) throw new Error('Model not loaded');

        try {
            let result = await this.generator(messages, options);
            if (result && result.length > 0) {
                const generated = result[0];

                if (typeof generated.generated_text === 'string') {
                    return generated.generated_text;
                }

                if (Array.isArray(generated.generated_text)) {
                    const lastMessage = generated.generated_text.at(-1);
                    return (lastMessage?.content ?? '') as string;
                }
            }

            throw new Error('No response from model');
        } catch (err) {
            console.error('[AiEngine] generator call failed:', err);
            throw err;
        }
    }

    private emitProgress(
        status: ModelLoadStatus,
        loaded: number,
        total: number,
        starting: boolean,
    ): void {
        this.progressCallback?.({ status, loaded, total, starting });
    }
}

export const ai = new AIEngine();
