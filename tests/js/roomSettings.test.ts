// The settings box: what it offers to whom, its pictures and its ripple. Run: bun test tests/js
import { describe, expect, test } from 'bun:test';
import { word } from '../../resources/js/spy/dotArt';
import { NEEDS_THREE, roomSettings } from '../../resources/js/spy/roomSettings';
import {
    choices,
    dotLook,
    GRID,
    home,
    overview,
    Ripple,
    spots,
} from '../../resources/js/spy/settingsGrid';

const models = [
    { id: 's', name: 'SmolLM2 360M', size: '369 MB', bytes: 1 },
    { id: 'l', name: 'Gemma 3 1B (Google)', size: '859 MB', bytes: 2 },
];
const box = (over: Record<string, unknown> = {}, settings = {}) =>
    roomSettings({
        settings: {
            model: 's',
            ruleset: 'auto',
            target: 5,
            cards: false,
            ...settings,
        },
        models,
        targets: [3, 5, 7, 10, 15],
        cardModes: ['all', 'auto'],
        canAll: true,
        host: null,
        ...over,
    });
const labels = (list: ReturnType<typeof box>) =>
    list.map((s) => s.options[s.selected].label);

describe('what can be picked', () => {
    test('the overview says what the room plays with', () => {
        expect(labels(box())).toEqual([
            '369 MB',
            'Nobody asks',
            'First to 5',
            'No cards',
        ]);
        expect(
            labels(
                box(
                    {},
                    { model: 'l', ruleset: 'all', target: 15, cards: true },
                ),
            ),
        ).toEqual(['859 MB', 'Everyone', 'First to 15', 'Cards']);
    });
    test('Everyone needs 3 players and says so', () => {
        const [, few] = box({ canAll: false });
        expect(few.options.map((o) => o.why)).toEqual([
            null,
            NEEDS_THREE,
            null,
        ]);
        expect(few.note).toBeNull();
        expect(box()[1].options.every((o) => o.why === null)).toBe(true);
    });
    test('Everyone stays picked when players leave, with a note', () => {
        const [, s] = box({ canAll: false }, { ruleset: 'all' });
        expect(s.options[s.selected].id).toBe('all');
        expect(s.note).toBe(NEEDS_THREE);
    });
    test('no cards in One guesses; the choice comes back with another way to guess', () => {
        const cards = box({}, { ruleset: 'one', cards: true })[3];
        expect(cards.selected).toBe(0);
        expect(cards.options[1].why).toBe('No cards in One guesses.');
        expect(box({}, { ruleset: 'all', cards: true })[3].selected).toBe(1);
        expect(box({ cardModes: null }, { cards: true })[3].selected).toBe(0);
    });
    test('who is not the host sees the same and is told who picks', () => {
        const mine = box();
        const theirs = box({ host: 'MAX' });
        expect(mine.every((s) => s.who === null)).toBe(true);
        expect(theirs.map((s) => s.who)).toEqual([
            'MAX picks the AI model.',
            'MAX picks who guesses.',
            'MAX picks the points to win.',
            'MAX picks if you play with cards.',
        ]);
        expect(labels(theirs)).toEqual(labels(mine));
    });
});

describe('the grid', () => {
    const all = box();
    const pictures = [
        overview(all.map((s) => s.options[s.selected])),
        ...all.flatMap((s) =>
            s.options.map((_, i) => choices(s.options, i, true)),
        ),
    ];
    test('every picture is 61 x 61 dots', () => {
        for (const p of pictures) {
            expect(p.length).toBe(GRID);
            expect(p.every((row) => row.length === GRID)).toBe(true);
        }
    });
    test('the selected option is dark on a lit area with two dots of padding', () => {
        const { options } = all[2];
        const [x, y] = spots(5)[1];
        const grid = choices(options, 1);
        // The top left dot of the padding, and the first dot of the 5.
        expect(grid[y - 6 - 2 + 1][x - 4 - 2 + 1]).toBe(1);
        expect(grid[y - 5][x - 3]).toBe(0);
    });
    test('no option lies on another one, or on the arrow back', () => {
        for (const s of all) {
            const dots = (i: number) =>
                choices(s.options, i)
                    .flat()
                    .filter((v) => v === 1).length;
            const lit = s.options.map(
                (o) =>
                    (o.art.length + 4) * (o.art[0].length + 4) -
                    o.art.flat().filter(Boolean).length,
            );
            // Only the arrow (9 dots) and the selected area are fully lit.
            s.options.forEach((_, i) => expect(dots(i)).toBe(lit[i] + 9));
        }
    });
});

describe('the ripple', () => {
    const late = new Float32Array(GRID * GRID).fill(35);
    const each = box().flatMap((s, k) =>
        s.options.map(
            (o, i) =>
                new Ripple(o.art, spots(s.options.length)[i], home(k), late),
        ),
    );
    const dots = Array.from({ length: GRID * GRID }, (_, k) => [
        k % GRID,
        Math.floor(k / GRID),
    ]);

    test('nothing is lit at first, everything at the turn, nothing at the end', () => {
        for (const r of each) {
            expect(dots.every(([x, y]) => r.lit(0, x, y) === 0)).toBe(true);
            expect(dots.every(([x, y]) => r.lit(r.turn - 1, x, y) > 0.98)).toBe(
                true,
            );
            expect(dots.every(([x, y]) => r.lit(r.end, x, y) < 0.01)).toBe(
                true,
            );
        }
    });
    test('the edge is broken up by the delay of each dot, and the whole takes about a second', () => {
        const r = each[0];
        const a = r.lit(200, 40, 30, 0);
        expect(r.lit(200, 40, 30, 70)).toBeLessThan(a);

        for (const { end } of each) {
            expect(end).toBeGreaterThan(700);
            expect(end).toBeLessThan(1100);
        }
    });
    test('the icon goes from its option to its place in the overview', () => {
        for (const [i, r] of each.entries()) {
            const setting = i < 2 ? 0 : i < 5 ? 1 : i < 10 ? 2 : 3;
            const [x, y] = r.at(r.end);
            const grid = overview(
                box().map((_, k) => ({
                    art: k === setting ? r.art : [[0]],
                })),
            );
            r.art.forEach((row, j) =>
                row.forEach(
                    (dot, k) => dot && expect(grid[y + j][x + k]).toBe(1),
                ),
            );
        }
    });
    test('the dots stay separate: none is larger than its place', () => {
        for (const v of [0, 0.4, 0.55, 0.9, 1]) {
            for (const f of [0, 0.3, 1]) {
                expect(
                    dotLook(v, f, false, { rest: 0.13, glow: 0.34 }).r,
                ).toBeLessThanOrEqual(2.2);
            }
        }
    });
});

test('words in dots: one empty dot between the letters, unknown signs left out', () => {
    expect(
        word('FAI')[0]
            .map((v) => (v ? '#' : '.'))
            .join(''),
    ).toBe('###.###.###');
    expect(word('LOADING 42%')).toHaveLength(7);
    expect(word('é')).toEqual(word(''));
});
