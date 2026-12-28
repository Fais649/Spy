// haus8's orb palettes (packages/core/src/look.ts). In a room the host gives each player a different one.
export const PALETTES: string[][] = [
    ['#FF7A59', '#B464FF', '#3D8BE0'], // dusk
    ['#2EC4B6', '#3D8BE0', '#A0E7E5'], // lagoon
    ['#FFD23F', '#FF8C42', '#7FDBA4'], // citrus
    ['#E84A8A', '#7C5CE8', '#FF9F8F'], // berry
    ['#4CCB85', '#B5D33D', '#2F6B4F'], // moss
    ['#5B3BD6', '#1E2A78', '#B9A6FF'], // night
    ['#F6D9A8', '#E07A4F', '#C96A4E'], // clay
    ['#FFB3D1', '#A9CBFF', '#EDE4FF'], // frost
];
/** Writing on an orb or on a card in its colours: white on these, dark on all others. */
const DARK = [5];

export const seedOf = (id: string) => {
    let h = 0;

    for (const c of id) {
        h = (h * 31 + c.charCodeAt(0)) | 0;
    }

    return Math.abs(h) % 100000;
};

export const rnd = (s: number) => {
    const x = Math.sin(s * 9301 + 49297) * 233280;

    return x - Math.floor(x);
};

/** The lowest palette nobody in `taken` has; with more than eight, it starts again. */
export function freePalette(taken: number[]): number {
    for (let i = 0; i < PALETTES.length; i++) {
        if (!taken.includes(i)) {
            return i;
        }
    }

    return taken.length % PALETTES.length;
}

/** How a player looks: the orb's colours, the ink on them, and the same colours once round (rings). */
export type Look = {
    seed: number;
    colors: string[];
    ink: string;
    ring: string;
};

export function lookFor(id: string, palette: number | undefined): Look {
    const seed = seedOf(id);
    // Before the host gives one: one of the first six, as it always was.
    const n = (palette ?? seed % 6) % PALETTES.length;
    const colors = PALETTES[n];

    return {
        seed,
        colors,
        ink: DARK.includes(n) ? '#fff' : '#111',
        ring: `conic-gradient(${colors.join(',')},${colors[0]})`,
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
    back: 'M20 12H5M11 6l-6 6 6 6',
    cards: 'M7 4h10v16H7zM4 7v10M20 7v10',
    // The ten cards.
    disguise:
        'M3 8c3-2 6-2 9 0 3-2 6-2 9 0v3c0 4-3 6-5 6s-4-2-4-4c0 2-2 4-4 4s-5-2-5-6zM6.5 11h3M14.5 11h3',
    peek: 'M12 4a4 4 0 0 1 2 7.5L15.5 20h-7L10 11.5A4 4 0 0 1 12 4z',
    double: 'M4 9h10v10H4zM10 5h10v10',
    second: 'M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 3.5v4h-4',
    shield: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z',
    pickpocket: 'M4 5h9v14H4zM13 12h7M17 9l3 3-3 3',
    swap: 'M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4',
    frame: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5M12 9v6M9 12h6',
    gag: 'M4 5h16v11H10l-4 4v-4H4zM9.5 8l5 5M14.5 8l-5 5',
    mirror: 'M12 3v18M9 7 4 12l5 5M15 7l5 5-5 5',
};
