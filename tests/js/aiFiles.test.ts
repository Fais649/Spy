// Loading the AI's files: each once, counted while they come, the engine at the same time. Run: bun test tests/js
import { describe, expect, test } from 'bun:test';
import {
    AiFiles,
    ENGINE_BYTES,
    ENGINE_FILE,
    LoadSum,
    counted,
} from '../../resources/js/services/aiFiles';

const MODEL = '/models/small/onnx/model_q4.onnx';
const WASM = 'https://cdn.example/engine.wasm';
const chunks = (sizes: number[], headers: Record<string, string> = {}) =>
    new Response(
        new ReadableStream({
            start(c) {
                sizes.forEach((n, i) => c.enqueue(new Uint8Array(n).fill(i)));
                c.close();
            },
        }),
        { headers },
    );

describe('the sum', () => {
    test('counts model and engine, never goes back', () => {
        const sum = new LoadSum(1000);
        expect(sum.total).toBe(1000 + ENGINE_BYTES);
        expect(sum.add(400, 'onnx/a').loaded).toBe(400);
        expect(sum.add(100, 'onnx/a').loaded).toBe(400);
        expect(sum.add(100, 'onnx/b').loaded).toBe(500);
        expect(sum.add(ENGINE_BYTES, ENGINE_FILE).loaded).toBe(
            500 + ENGINE_BYTES,
        );
    });

    test('starts only when both are here, whichever comes last', () => {
        const model = new LoadSum(1000);
        expect(model.add(ENGINE_BYTES, ENGINE_FILE).starting).toBe(false);
        expect(model.add(999, 'onnx/a').starting).toBe(false);
        expect(model.add(1000, 'onnx/a').starting).toBe(true);
        const engine = new LoadSum(1000);
        // A file bigger than expected does not stand in for the engine.
        const early = engine.add(9_000_000, 'onnx/a');
        expect(early).toEqual({ loaded: 1000, starting: false });
        expect(engine.add(ENGINE_BYTES, ENGINE_FILE).starting).toBe(true);
    });
});

describe('a counted response', () => {
    const cases: [string, Record<string, string>][] = [
        ['with its size', { 'content-length': '60' }],
        ['without a size', {}],
        ['packed', { 'content-length': '7', 'content-encoding': 'br' }],
        ['bigger than it said', { 'content-length': '20' }],
        ['smaller than it said', { 'content-length': '90' }],
    ];

    test.each(cases)('%s: whole, and told in steps', async (_, headers) => {
        const seen: number[] = [];
        const r = counted(chunks([10, 20, 30], headers), (n) => seen.push(n));
        const bytes = new Uint8Array(await r.arrayBuffer());
        expect(seen).toEqual([10, 30, 60]);
        expect(bytes.length).toBe(60);
        expect([bytes[0], bytes[10], bytes[59]]).toEqual([0, 1, 2]);
    });
});

describe('the requests of a load', () => {
    const setup = (engine: () => Promise<Response>, stored?: string) => {
        const asked: string[] = [];
        const told: [number, string][] = [];
        const get = (async (url: string | URL) => {
            asked.push(String(url));

            return String(url) === WASM ? engine() : chunks([10, 20]);
        }) as typeof fetch;
        const files = new AiFiles(
            (n, file) => told.push([n, file]),
            WASM,
            async () => ({
                match: async (key: string) =>
                    key === stored ? chunks([5, 5]) : undefined,
                put: async () => {},
            }),
            get,
        );

        return { files, asked, told };
    };

    test('the engine is asked for at once and only once', async () => {
        const { files, asked, told } = setup(async () => chunks([8]));
        files.startEngine();
        await Promise.resolve();
        const model = await files.fetch(MODEL);
        const engine = await files.fetch(WASM);
        expect((await engine.arrayBuffer()).byteLength).toBe(8);
        await model.arrayBuffer();
        expect(asked.sort()).toEqual([MODEL, WASM].sort());
        expect(told).toContainEqual([ENGINE_BYTES, ENGINE_FILE]);
        expect(told).toContainEqual([30, 'onnx/model_q4.onnx']);
    });

    test('an engine that fails early is asked for again', async () => {
        let n = 0;
        const { files, asked } = setup(async () => {
            if (!n++) {
                throw new Error('no line');
            }

            return chunks([8]);
        });
        files.startEngine();
        expect((await files.fetch(WASM)).ok).toBe(true);
        expect(asked).toEqual([WASM, WASM]);
    });

    test('from the cache: no request, still counted', async () => {
        const engine = setup(async () => chunks([8]), WASM);
        engine.files.startEngine();
        await new Promise((r) => setTimeout(r, 5));
        expect(engine.asked).toEqual([]);
        expect(engine.told).toEqual([[ENGINE_BYTES, ENGINE_FILE]]);
        const model = setup(async () => chunks([8]), MODEL);
        await (await model.files.match(MODEL))!.arrayBuffer();
        expect(model.told).toEqual([
            [5, 'onnx/model_q4.onnx'],
            [10, 'onnx/model_q4.onnx'],
        ]);
    });

    test('small files are not counted', async () => {
        const { files, told } = setup(async () => chunks([8]));
        await (await files.fetch('/models/small/config.json')).arrayBuffer();
        expect(told).toEqual([]);
    });
});
