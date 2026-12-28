// haus8's orb palettes (packages/core/src/look.ts). In a room the host gives each player a different one.
export const PALETTES: string[][] = [
    ['#FF7A59', '#B464FF', '#3D8BE0'], // dusk
    ['#2EC4B6', '#3D8BE0', '#A0E7E5'], // lagoon
    ['#FFD23F', '#FF8C42', '#7FDBA4'], // citrus
    ['#E84A8A', '#7C5CE8', '#FF9F8F'], // berry
    ['#4CCB85', '#B5D33D', '#2F6B4F'], // moss
    ['#5B3BD6', '#1E2A78', '#B9A6FF'], // night
    ['#17181C', '#F6E7C8', '#17181C'], // eclipse: black and cream, told apart by light alone
    ['#C4161C', '#6B0F1A', '#FF5A3C'], // ember
];
/** Without a palette from the host (before joining) the orb takes one of the first six, as always. */
const UNASSIGNED = 6;

export const seedOf = (id: string) => {
    let h = 0;
    for (const c of id) h = (h * 31 + c.charCodeAt(0)) | 0;
    return Math.abs(h) % 100000;
};

export const rnd = (s: number) => {
    const x = Math.sin(s * 9301 + 49297) * 233280;
    return x - Math.floor(x);
};

/** The lowest palette nobody in `taken` has; with more than eight, it starts again. */
export function freePalette(taken: number[]): number {
    for (let i = 0; i < PALETTES.length; i++) if (!taken.includes(i)) return i;
    return taken.length % PALETTES.length;
}

export function lookFor(id: string, palette: number | undefined) {
    const seed = seedOf(id);
    return {
        seed,
        colors: PALETTES[(palette ?? seed % UNASSIGNED) % PALETTES.length],
    };
}

// Thin straight icons on a 24 grid.
export const ICONS: Record<string, string> = {
    plus: 'M12 4v16M4 12h16',
    arrow: 'M4 12h15M13 6l6 6-6 6',
    play: 'M8 5.5v13l10.5-6.5z',
    check: 'M5 12.5l4.5 4.5L19 7.5',
    x: 'M6 6l12 12M18 6 6 18',
    share: 'M12 3v12M7.5 7.5 12 3l4.5 4.5M5 12v8h14v-8',
    leave: 'M14 12H3M7.5 7.5 3 12l4.5 4.5M11 4h9v16h-9',
    retry: 'M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 3.5v4h-4',
    eye: 'M2.5 12C5 7.5 8.3 5.5 12 5.5s7 2 9.5 6.5c-2.5 4.5-5.8 6.5-9.5 6.5S5 16.5 2.5 12zM12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6z',
    eyes: 'M1.5 9C3 6.3 5 5 7.2 5s4.2 1.3 5.7 4c-1.5 2.7-3.5 4-5.7 4S3 11.7 1.5 9zM11.1 15c1.5-2.7 3.5-4 5.7-4s4.2 1.3 5.7 4c-1.5 2.7-3.5 4-5.7 4s-4.2-1.3-5.7-4zM7.2 7.6a1.4 1.4 0 1 1 0 2.8 1.4 1.4 0 0 1 0-2.8zM16.8 13.6a1.4 1.4 0 1 1 0 2.8 1.4 1.4 0 0 1 0-2.8z',
    send: 'M12 20V5M6 11l6-6 6 6',
    wait: 'M7 3h10M7 21h10M8 3l8 9-8 9M16 3l-8 9 8 9',
    // Nobody asks: a die (the question is drawn).
    draw: 'M4.5 4.5h15v15h-15zM8.5 8.25v.5M15.5 8.25v.5M12 11.75v.5M8.5 15.25v.5M15.5 15.25v.5',
};
