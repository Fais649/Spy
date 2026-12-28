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

export type SeatView = {
    key: string;
    angle: number;
    name?: string;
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
