import type { OrbState } from './Orb.svelte';

/** Most players a room has, if the server does not say. */
export const MAX_PLAYERS = 8;

/**
 * Where a player sits: you at the bottom, nearest your thumb, the others the same distance apart round the eye.
 * Radians, canvas orientation.
 */
export const angleAt = (place: number, places: number) =>
    ((90 + (360 / Math.max(places, 1)) * place) * Math.PI) / 180;
/** At the top of the ring the name stands over the orb. */
export const isUp = (angle: number) => Math.sin(angle) < -0.8;

/**
 * Who sits where: you at the bottom (0), the others where they first sat, for the whole game. The first ones sit across
 * from you, the next ones in between. In a full ring a newcomer takes the place of somebody who left, else of somebody
 * who is away.
 */
export function assignSeats(
    seats: Record<string, number>,
    me: string,
    players: { id: string; away?: boolean }[],
    departed: string[],
    places = MAX_PLAYERS,
): Record<string, number> {
    const here = new Set(players.map((p) => p.id));
    const gone = departed.filter((id) => !here.has(id));
    const away = players.filter((p) => p.away).map((p) => p.id);
    const map: Record<string, number> = {};

    for (const id of [...here, ...gone]) {
        if (seats[id] !== undefined) {
            map[id] = seats[id];
        }
    }

    const order = [4, 2, 6, 1, 7, 3, 5]
        .concat(Array.from({ length: places }, (_, i) => i + 8))
        .filter((s) => s < places);
    const free = () => {
        const used = Object.values(map);

        return order.find((s) => !used.includes(s));
    };

    for (const { id, away: isAway } of players) {
        if (map[id] !== undefined) {
            continue;
        }

        let seat = id === me ? 0 : free();

        if (seat === undefined && !isAway) {
            const yields = [...gone, ...away].find(
                (x) => x !== me && map[x] !== undefined,
            );

            if (yields !== undefined) {
                seat = map[yields];
                delete map[yields];
            }
        }

        if (seat !== undefined) {
            map[id] = seat;
        }
    }

    for (const id of gone) {
        const seat = map[id] ?? free();

        if (seat !== undefined) {
            map[id] = seat;
        }
    }

    return map;
}

export type SeatView = {
    key: string;
    angle: number;
    name?: string;
    /** The name in dots on the orb (before a game). */
    letters?: string;
    /** Not connected right now (before a game). */
    dim?: boolean;
    colors?: string[];
    seed?: number;
    /** The ink on this orb. */
    ink?: string;
    state: OrbState;
    progress?: number | null;
    badge?: string | null;
    score?: string;
    label: string;
    center?: boolean;
    /** A right guess of this player counts double this round (the last place, near the end). */
    boost?: boolean;
    /** A card is aimed at this player: the ring has the colours of the one who plays it. */
    ring?: string | null;
    /** While a player is being picked: why this one cannot be (null: can be). */
    pick?: { why: string | null } | null;
};
