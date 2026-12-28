// The AI model in its own thread, so the page (timer, typing, the Send button) never freezes while the model
// downloads, starts or writes. AiEngine talks to it with the messages below and falls back to the page's own
// thread if a browser cannot start this worker.
import {
    env,
    pipeline,
    type TextGenerationPipeline,
} from '@huggingface/transformers';

env.allowRemoteModels = false;
env.allowLocalModels = true;
env.localModelPath = '/models/';
env.useBrowserCache = typeof caches !== 'undefined';

type In =
    | { type: 'load'; id: number; model: string; device: 'webgpu' | 'wasm' }
    | {
          type: 'generate';
          id: number;
          messages: { role: string; content: string }[];
          options: Record<string, unknown>;
      };

let generator: TextGenerationPipeline | null = null;
const post = (m: unknown) => (self as unknown as Worker).postMessage(m);

self.onmessage = async (e: MessageEvent<In>) => {
    const m = e.data;
    if (m.type === 'load') {
        try {
            generator = null;
            generator = (await pipeline('text-generation', m.model, {
                device: m.device,
                dtype: 'q4',
                progress_callback: (p: any) => {
                    if (p.status === 'progress')
                        post({
                            type: 'progress',
                            id: m.id,
                            loaded: Number(p.loaded ?? 0),
                            file: p.file ?? '',
                        });
                },
            })) as TextGenerationPipeline;
            post({ type: 'loaded', id: m.id });
        } catch (err) {
            post({
                type: 'error',
                id: m.id,
                message: err instanceof Error ? err.message : String(err),
            });
        }
    } else if (m.type === 'generate') {
        try {
            if (!generator) throw new Error('Model not loaded');
            const result: any = await generator(
                m.messages as any,
                m.options as any,
            );
            const generated = result?.[0]?.generated_text;
            const text =
                typeof generated === 'string'
                    ? generated
                    : Array.isArray(generated)
                      ? String(generated.at(-1)?.content ?? '')
                      : '';
            if (!text) throw new Error('No response from model');
            post({ type: 'result', id: m.id, text });
        } catch (err) {
            post({
                type: 'error',
                id: m.id,
                message: err instanceof Error ? err.message : String(err),
            });
        }
    }
};

// Timers here keep their pace while the page is in the background: the page reports to the server on this beat.
setInterval(() => post({ type: 'tick' }), 2500);

post({ type: 'hello' });
