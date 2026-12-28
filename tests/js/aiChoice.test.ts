// The picked AI model: kept on the device, and what a device takes that cannot run it. Run: bun test tests/js
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import {
    keepModel,
    keptModel,
    LARGE_MODEL as large,
    modelFor,
    SMALL_MODEL as small,
    SmallerModel,
} from '../../resources/js/services/aiChoice';
import { smallerLine, type AiStatus } from '../../resources/js/spy/aiText';

const g = globalThis as any;
const before = g.localStorage;
let kept: Record<string, string> = {};

beforeEach(() => {
    kept = {};
    g.localStorage = {
        getItem: (k: string) => kept[k] ?? null,
        setItem: (k: string, v: string) => void (kept[k] = v),
    };
});
afterEach(() => void (g.localStorage = before));

describe('the choice is kept on this device', () => {
    test('nothing kept: the small one', () => expect(keptModel()).toBe(small));
    test('the last pick comes back, both ways', () => {
        keepModel(large);
        expect(keptModel()).toBe(large);
        keepModel(small);
        expect(keptModel()).toBe(small);
    });
    test('a model that no longer exists: the small one', () => {
        keepModel('old-model');
        expect(keptModel()).toBe(small);
    });
    test('a browser without storage: the small one, and picking works', () => {
        g.localStorage = {
            getItem: () => {
                throw new Error('denied');
            },
            setItem: () => {
                throw new Error('denied');
            },
        };
        expect(() => keepModel(large)).not.toThrow();
        expect(keptModel()).toBe(small);
    });
});

test('a device takes the picked model only when it can run it', () => {
    expect(modelFor(large, 'webgpu', undefined)).toBe(large);
    expect(modelFor(large, 'webgpu', 4)).toBe(large);
    expect(modelFor(large, 'wasm', 8)).toBe(small);
    expect(modelFor(large, null, 8)).toBe(small);
    // A browser that says it has less than 4 GB, and a device where it did not start.
    expect(modelFor(large, 'webgpu', 3)).toBe(small);
    expect(modelFor(large, 'webgpu', 8, large)).toBe(small);
    // The small one stays the small one, whatever the device can do.
    expect(modelFor(small, 'webgpu', 8)).toBe(small);
});

describe('the smaller model is told', () => {
    test('at once on the device itself', () => {
        const s = new SmallerModel();
        expect(s.add(large, small, true, 0)).toBe(true);
        expect(s.add(large, large, true, 1)).toBe(false);
        expect(s.add(small, small, true, 2)).toBe(false);
    });
    test('elsewhere only when it stays, not while a new choice travels', () => {
        const s = new SmallerModel();
        expect(s.add(large, small, false, 0)).toBe(false);
        expect(s.add(large, small, false, 5000)).toBe(false);
        expect(s.add(large, large, false, 6000)).toBe(false);
        expect(s.add(large, small, false, 7000)).toBe(false);
        expect(s.add(large, small, false, 15_000)).toBe(true);
    });
    test('not when the server does not say which one (an older server)', () => {
        const s = new SmallerModel();
        s.add(large, undefined, false, 0);
        expect(s.add(large, undefined, false, 60_000)).toBe(false);
    });
    test('in words', () => {
        const status = { device: 'ann' } as AiStatus;
        expect(smallerLine(status, 'ann', () => 'Ann')).toBe(
            'This computer cannot run the large AI, so it uses the small one.',
        );
        expect(smallerLine(status, 'bob', () => 'Ann')).toBe(
            "Ann's computer cannot run the large AI, so it uses the small one.",
        );
        expect(smallerLine(null, 'bob', () => '')).toBe('');
    });
});
