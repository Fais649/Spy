import { env, pipeline } from '@huggingface/transformers';
import type { TextGenerationPipeline } from '@huggingface/transformers';
import { AiFiles } from '@/services/aiFiles';
import type { FileProgress } from '@/services/aiFiles';

env.allowRemoteModels = false;
env.allowLocalModels = true;
env.localModelPath = '/models/';
// The browser's cache is used through AiFiles. Without Cache Storage (some private modes) it loads without a cache.
env.useBrowserCache = false;

/** Loads a model with its engine; used by the model's own thread and, where that cannot start, by the page. */
export async function loadPipeline(
    model: string,
    device: 'webgpu' | 'wasm',
    progress: FileProgress,
): Promise<TextGenerationPipeline> {
    const paths = env.backends.onnx?.wasm?.wasmPaths;
    const engine =
        typeof paths === 'object' && paths.wasm
            ? new URL(String(paths.wasm), location.href).href
            : null;
    const stored = typeof caches !== 'undefined';
    const files = new AiFiles(
        progress,
        engine,
        stored ? () => caches.open(env.cacheKey) : null,
    );
    env.fetch = files.fetch;
    env.useCustomCache = stored;
    env.customCache = stored ? files : null;
    files.startEngine();

    // No progress_callback on purpose, see aiFiles.ts.
    return (await pipeline('text-generation', model, {
        device,
        dtype: 'q4',
    })) as TextGenerationPipeline;
}
