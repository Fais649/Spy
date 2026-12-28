import type { OrbState } from './Orb.svelte';

/** Six places around the matrix; you sit at the bottom, nearest your thumb. Radians, canvas orientation. */
export const SEAT_ANGLES = [90, 150, 210, 270, 330, 30].map((d) => (d * Math.PI) / 180);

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
    /** Cards this player has face down this round. */
    played?: number;
    /** Part of the card step being shown. */
    marked?: boolean;
};

/** How a player's orb looks (see lookFor). */
export type SeatLook = { colors: string[]; seed: number };
