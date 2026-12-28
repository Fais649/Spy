// The ring and the palettes. Run: bun test tests/js
import { describe, expect, test } from 'bun:test';
import { freePalette, lookFor, PALETTES } from '../../resources/js/spy/look';
import {
    anglesFor,
    assignSeats,
    ringFor,
    SEAT_ANGLES,
} from '../../resources/js/spy/seats';

const people = (n: number) =>
    Array.from({ length: n }, (_, i) => ({ id: `p${i}` }));
const seated = (n: number) => assignSeats({}, 'p0', people(n), []);

describe('seats', () => {
    test('2 to 6 players sit as before: you at the bottom, then in order of joining', () => {
        for (let n = 2; n <= 6; n++) {
            expect(ringFor(n)).toBe(6);
            expect(seated(n)).toEqual(
                Object.fromEntries(people(n).map((p, i) => [p.id, i])),
            );
        }
        expect(anglesFor(6)).toBe(SEAT_ANGLES);
    });
    test('8 players have 8 different places on a ring of 8', () => {
        expect(ringFor(7)).toBe(8);
        expect(ringFor(8)).toBe(8);
        expect(Object.values(seated(8)).sort()).toEqual([
            0, 1, 2, 3, 4, 5, 6, 7,
        ]);
        expect(new Set(anglesFor(8)).size).toBe(8);
    });
    test('nobody moves when the seventh joins or somebody else leaves', () => {
        const six = seated(6);
        expect(assignSeats(six, 'p0', people(7), [])).toMatchObject(six);
        const eight = seated(8);
        const left = people(8).filter((p) => p.id !== 'p3');
        const { p3, ...rest } = eight;
        expect(assignSeats(eight, 'p0', left, [])).toEqual(rest);
        expect(assignSeats(eight, 'p0', left, ['p3'])).toEqual(eight);
        expect(p3).toBe(3);
    });
    test('back to six players: the two extra places are given up', () => {
        const left = people(8).filter((p) => p.id !== 'p2' && p.id !== 'p3');
        const map = assignSeats(seated(8), 'p0', left, []);
        expect(Object.values(map).sort()).toEqual([0, 1, 2, 3, 4, 5]);
        expect(map.p1).toBe(1);
        expect(map.p6).toBe(2);
    });
    test('a newcomer in a full ring takes the place of who left, or of who is away', () => {
        const others = people(8).filter((p) => p.id !== 'p5');
        const map = assignSeats(
            seated(8),
            'p0',
            [...others, { id: 'new' }],
            ['p5'],
        );
        expect(map.new).toBe(5);
        expect(map.p5).toBeUndefined();
        const away = people(8).map((p) => ({ ...p, away: p.id === 'p4' }));
        expect(
            assignSeats(seated(8), 'p0', [...away, { id: 'new' }], []).new,
        ).toBe(4);
    });
    test('the same input gives the same seats (no endless updates)', () => {
        const map = assignSeats(seated(8), 'p0', people(8), ['gone']);
        expect(assignSeats(map, 'p0', people(8), ['gone'])).toEqual(map);
    });
});

describe('palettes', () => {
    test('8 different ones, the first six as they were', () => {
        expect(new Set(PALETTES.map(String)).size).toBe(8);
        expect(PALETTES.slice(0, 6).map((p) => p[0])).toEqual([
            '#FF7A59',
            '#2EC4B6',
            '#FFD23F',
            '#E84A8A',
            '#4CCB85',
            '#5B3BD6',
        ]);
    });
    test('8 players get 8 different ones', () => {
        const taken: number[] = [];
        for (let i = 0; i < 8; i++) taken.push(freePalette(taken));
        expect(taken).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
        expect(freePalette([0, 1, 3])).toBe(2);
    });
    test('before the host gives one, the orb is one of the first six', () => {
        const firstSix = PALETTES.slice(0, 6);
        for (let i = 0; i < 50; i++)
            expect(firstSix).toContain(lookFor(`usr_${i}`, undefined).colors);
    });
});
