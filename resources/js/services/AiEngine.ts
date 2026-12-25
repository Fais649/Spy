import { env, pipeline, TextGenerationChatOutput, TextGenerationOutput, TextGenerationPipeline } from '@huggingface/transformers';

env.allowRemoteModels = false;
env.allowLocalModels = true;
env.localModelPath = '/models/';

export type ModelLoadStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface ModelLoadProgress {
    status: ModelLoadStatus;
    progress: number;
    message: string;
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
}

export const availableModels: ModelInfo[] = [
    { id: 'smollm2-360m-instruct', name: 'SmolLM2 360M', size: '369 MB' },
    { id: 'gemma-3-1b-it', name: 'Gemma 3 1B (Google)', size: '859 MB' },
];

class AIEngine {
    private generator: TextGenerationPipeline | null = null;
    private progressCallback: ProgressCallback | null = null;
    private _status: ModelLoadStatus = 'idle';
    // The smaller model is the default: less to download on phones; Gemma stays selectable in the lobby.
    currentModelId: string = 'smollm2-360m-instruct';

    // Base system instructions and few-shot examples to seed every session
    private readonly baseMessages: ChatMessage[] = [
        {
            role: 'system',
            content: 'You are a millennial texting friends. Max 10 words. Lowercase. Self-deprecating observational humor tied to the question. No emojis. Never mention AI.'
        },
        { role: 'user', content: 'whats worse than trump' },
        { role: 'assistant', content: 'my wifi cutting out during a work call' },
        { role: 'user', content: 'why was 6 afraid of 7' },
        { role: 'assistant', content: 'because 7 is a known gossip' },
        { role: 'user', content: 'whats the worst thing to say at a wedding' },
        { role: 'assistant', content: 'i do but like not forever right' },
        { role: 'user', content: 'how do you know youre getting old' },
        { role: 'assistant', content: 'when you get excited about a new sponge' },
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

    async switchModel(modelId: string): Promise<void> {
        if (modelId === this.currentModelId && this._status === 'ready') return;
        this.currentModelId = modelId;
        this.generator = null;
        this._status = 'idle';
        await this.initModel();
    }

    async initModel(): Promise<void> {
        if (this._status === 'ready' || this._status === 'loading') return;

        this._status = 'loading';
        this.emitProgress('loading', 0, `Loading ${this.currentModelId}...`);

        const device = await this.detectDevice();

        try {
            this.generator = (await pipeline('text-generation', this.currentModelId, {
                device,
                dtype: 'q4',
                progress_callback: (p: any) => {
                    if (p.status === 'download' || p.status === 'progress') {
                        this.emitProgress('loading', p.progress ?? 0, `Downloading ${p.file ?? 'model'}...`);
                    }
                },
            })) as TextGenerationPipeline;

            this._status = 'ready';
            this.startNewSession();
            this.emitProgress('ready', 1, `${this.currentModelId} ready`);
        } catch (err) {
            const msg = err instanceof Error ? err.message : 'Unknown error';
            this._status = 'error';
            this.emitProgress('error', 0, `Failed to load model: ${msg}`);
            throw err;
        }
    }

    private async detectDevice(): Promise<'webgpu' | 'wasm'> {
        if (typeof navigator !== 'undefined' && 'gpu' in navigator) {
            try {
                const adapter = await (navigator as any).gpu.requestAdapter();
                if (adapter) return 'webgpu';
            } catch {
                // WebGPU not available
            }
        }
        return 'wasm';
    }

    async generateAnswer(question: string): Promise<string> {
        if (!this.generator) throw new Error('Model not loaded');
        const messages = [...this.history, { role: 'user', content: question }];

        try {
            let result = await this.generator(messages, {
                max_new_tokens: 25,
                temperature: 0.2 + Math.random() * 0.45,
                repetition_penalty: 1.1,
            });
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
            this.history.pop();
            throw err;
        }
    }

    private emitProgress(status: ModelLoadStatus, progress: number, message: string): void {
        this.progressCallback?.({ status, progress, message });
    }
}

export const ai = new AIEngine();
