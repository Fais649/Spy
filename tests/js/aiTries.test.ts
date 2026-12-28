// A page that crashes while it loads the large model must not try it again by itself. Run: bun test tests/js
import { beforeEach, expect, test } from 'bun:test';
import { LARGE_MODEL as large } from '../../resources/js/services/aiChoice';
import { AiTries } from '../../resources/js/services/aiTries';

/** One browser: its storage, and the locks of the pages that live. */
let kept = new Map<string, string>();
let held = new Set<string>();
const notes = () => ({
    get length() {
        return kept.size;
    },
    key: (i: number) => [...kept.keys()][i] ?? null,
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => void kept.set(k, v),
    removeItem: (k: string) => void kept.delete(k),
});
const locks = {
    request: (name: string, hold: () => Promise<unknown>) => {
        held.add(name);

        return hold();
    },
    query: async () => ({ held: [...held].map((name) => ({ name })) }),
} as unknown as LockManager;

let pages = 0;

async function open(withLocks = true) {
    const id = `page-${++pages}`;
    const tries = new AiTries(id, notes, withLocks ? locks : undefined);
    await tries.look();

    return {
        tries,
        crash: () => held.delete(`spyAiTry:${id}`),
        /** A normal reload or closing: pagehide comes first. */
        leave: () => {
            tries.end();
            held.delete(`spyAiTry:${id}`);
        },
    };
}

beforeEach(() => {
    kept = new Map();
    held = new Set();
});

test('a crash while loading: the next pages take the small one, not only the first', async () => {
    const first = await open();
    expect(first.tries.crashed).toBeNull();
    first.tries.begin(large);
    first.crash();
    const second = await open();
    expect(second.tries.crashed).toBe(large);
    second.leave();
    expect((await open()).tries.crashed).toBe(large);
});

test('a normal reload while loading is no crash', async () => {
    const first = await open();
    first.tries.begin(large);
    first.leave();
    expect((await open()).tries.crashed).toBeNull();
});

test('ready or failed in the normal way, then a crash: does not count', async () => {
    const first = await open();
    first.tries.begin(large);
    first.tries.end();
    first.crash();
    expect((await open()).tries.crashed).toBeNull();
});

test('picking it again by hand allows one more try, and a second crash counts again', async () => {
    const first = await open();
    first.tries.begin(large);
    first.crash();
    const second = await open();
    second.tries.pickedAgain();
    expect(second.tries.crashed).toBeNull();
    second.tries.begin(large);
    second.crash();
    expect((await open()).tries.crashed).toBe(large);
});

test('two tabs: one that is still loading is no crash, one that crashed is', async () => {
    const loading = await open();
    loading.tries.begin(large);
    const other = await open();
    expect(other.tries.crashed).toBeNull();
    // Closing the other tab leaves the note of the loading one alone.
    other.leave();
    loading.crash();
    expect((await open()).tries.crashed).toBe(large);
});

test('a browser without locks: rather the small one than a loop', async () => {
    const first = await open(false);
    first.tries.begin(large);
    expect((await open(false)).tries.crashed).toBe(large);
});

test('without storage nothing breaks', async () => {
    const tries = new AiTries('page', () => {
        throw new Error('denied');
    });
    await tries.look();
    tries.begin(large);
    tries.end();
    expect(tries.crashed).toBeNull();
});
