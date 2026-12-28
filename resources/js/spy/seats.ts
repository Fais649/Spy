import type { OrbState } from './Orb.svelte';

const ring = (degrees: number[]) => degrees.map((d) => (d * Math.PI) / 180);

/** Six places around the matrix; you sit at the bottom, nearest your thumb. Radians, canvas orientation. */
export const SEAT_ANGLES = ring([90, 150, 210, 270, 330, 30]);
/** From the seventh player on: eight places, in the same order. */
export const SEAT_ANGLES_8 = ring([90, 135, 180, 225, 270, 315, 0, 45]);

export type RingSize = 6 | 8;
export const anglesFor = (size: RingSize) =>
    size === 8 ? SEAT_ANGLES_8 : SEAT_ANGLES;
export const ringFor = (people: number): RingSize => (people > 6 ? 8 : 6);

/**
 * Who sits where: you at the bottom, everyone else where they first sat, for the whole game. When the ring goes back
 * to six places, those on the two extra ones move to free ones. Without a free place a newcomer takes that of
 * somebody who left, else of somebody who is away.
 */
export function assignSeats(
    seats: Record<string, number>,
    me: string,
    players: { id: string; away?: boolean }[],
    departed: string[],
): Record<string, number> {
    const here = new Set(players.map((p) => p.id));
    const gone = departed.filter((id) => !here.has(id));
    const size = ringFor(here.size + gone.length);
    const map: Record<string, number> = {};
    for (const id of [...here, ...gone])
        if (seats[id] !== undefined && seats[id] < size) map[id] = seats[id];
    const free = () => {
        const used = Object.values(map);
        for (let s = 1; s < size; s++) if (!used.includes(s)) return s;
        return undefined;
    };
    const present = players.filter((p) => !p.away).map((p) => p.id);
    const away = players.filter((p) => p.away).map((p) => p.id);
    for (const id of present) {
        if (map[id] !== undefined) continue;
        if (id === me) {
            map[id] = 0;
            continue;
        }
        let seat = free();
        if (seat === undefined) {
            const yields = [...gone, ...away].find(
                (x) => x !== me && map[x] !== undefined,
            );
            if (yields === undefined) continue;
            seat = map[yields];
            delete map[yields];
        }
        map[id] = seat;
    }
    for (const id of [...away, ...gone]) {
        if (map[id] !== undefined) continue;
        const seat = id === me ? 0 : free();
        if (seat !== undefined) map[id] = seat;
    }
    return map;
}

export type SeatView = {
    key: string;
    name?: string;
    colors?: string[];
    seed?: number;
    state: OrbState;
    progress?: number | null;
    badge?: string | null;
    score?: string;
    label: string;
    center?: boolean;
};
