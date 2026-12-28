// The words about loading the AI and the calm time left. Run: bun test tests/js
import { describe, expect, test } from 'bun:test';
import {
    aiLine,
    aiSpoken,
    CalmTime,
    timeWords,
    type AiStatus,
} from '../../resources/js/spy/aiText';

const status = (over: Partial<AiStatus>): AiStatus => ({
    device: 'ann',
    state: 'loading',
    percent: null,
    seconds_left: null,
    before: null,
    why: null,
    try: 0,
    yours: false,
    ...over,
});
const names: Record<string, string> = { ann: 'Ann', bob: 'Bob' };
const line = (over: Partial<AiStatus>, me = 'cat') =>
    aiLine(status(over), me, (id) => names[id] ?? 'Someone');

describe('time left', () => {
    const run = (
        speed: (s: number) => number,
        total: number,
        until: number,
    ) => {
        const t = new CalmTime();
        const shown: (number | null)[] = [];
        let bytes = 0;
        for (let s = 0; s <= until && bytes < total; s++) {
            shown.push(t.add(bytes, total, s * 1000));
            bytes += speed(s);
        }
        return shown;
    };
    const changes = (list: (number | null)[]) =>
        list.filter((x, i) => i > 0 && x !== list[i - 1]).length;
    test('nothing for the first 5 seconds and while nothing arrives', () => {
        const shown = run(() => 1, 300, 300);
        expect(shown.slice(0, 5)).toEqual([null, null, null, null, null]);
        expect(shown[6]).toBe(300);
        expect(run(() => 0, 300, 60).every((x) => x === null)).toBe(true);
    });
    test('an uneven line does not make it jump: it only goes down, minute by minute', () => {
        const shown = run(
            (s) => (s % 4 === 0 ? 3.4 : s % 4 === 1 ? 0 : 0.8),
            300,
            400,
        ).filter((x) => x !== null) as number[];
        expect(shown).toEqual([...shown].sort((a, b) => b - a));
        expect(changes(shown)).toBeLessThanOrEqual(6);
        expect(shown.at(-1)).toBe(30);
    });
    test('a line that gets much slower is told', () => {
        expect(
            Math.max(...(run((s) => (s < 60 ? 2 : 0.4), 300, 120) as number[])),
        ).toBeGreaterThan(300);
    });
    test('words', () => {
        expect([null, 30, 60, 120, 3600, 7200].map(timeWords)).toEqual([
            '',
            'less than a minute',
            'about 1 minute',
            'about 2 minutes',
            'about 60 minutes',
            'more than an hour',
        ]);
    });
});

test('the lobby says what happens, for the loading device and for the others', () => {
    expect(line({ percent: 42, seconds_left: 60 }, 'ann')).toBe(
        'Loading the AI: 42 %, about 1 minute',
    );
    expect(line({ percent: 42, seconds_left: 60 })).toBe(
        'Ann is loading the AI: 42 %, about 1 minute',
    );
    expect(line({ percent: 3 }, 'ann')).toBe('Loading the AI: 3 %');
    expect(line({}, 'ann')).toBe('Loading the AI…');
    expect(line({})).toBe('Ann is loading the AI…');
    expect(line({ state: 'starting' })).toBe(
        'The AI is loaded and starts now.',
    );
    expect(line({ state: 'ready', before: 'bob', why: 'gone' })).toBe(
        'The AI is ready.',
    );
    expect(line({ state: 'failed', device: null })).toStartWith(
        'The AI could not load. Try again',
    );
    expect(line({ state: 'none', device: null })).toContain(
        'someone has to join from one',
    );
    expect(aiLine(null, 'cat', () => '')).toBe('');
});
test('it says when another device takes over, and why', () => {
    expect(line({ before: 'bob', why: 'failed', percent: 5 })).toBe(
        "It did not work on Bob's computer. Ann is loading the AI: 5 %",
    );
    expect(line({ before: 'bob', why: 'gone' }, 'ann')).toBe(
        "Bob's computer is gone. Loading the AI…",
    );
    expect(line({ before: 'ann', device: 'bob', why: 'failed' }, 'ann')).toBe(
        'It did not work on this computer. Bob is loading the AI…',
    );
});
test('a screen reader hears a new sentence only at every quarter, and no time', () => {
    const heard = new Set<string>();

    for (let percent = 0; percent < 100; percent++) {
        heard.add(
            aiSpoken(
                status({ percent, seconds_left: 600 - percent }),
                'cat',
                (id) => names[id],
            ),
        );
    }

    expect([...heard]).toEqual([
        'Ann is loading the AI…',
        'Ann is loading the AI: 25 %',
        'Ann is loading the AI: 50 %',
        'Ann is loading the AI: 75 %',
    ]);
});
