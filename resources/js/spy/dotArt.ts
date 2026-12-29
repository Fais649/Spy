// Pictures and words made of dots: rows of 1 (a dot) and 0. Used by DotArt.svelte (as SVG) and by the grid of the
// settings (settingsGrid.ts).

export type Bits = number[][];

/** '#' is a dot, '/' ends a row. */
export const bits = (rows: string): Bits =>
    rows.split('/').map((row) => [...row].map((c) => (c === '#' ? 1 : 0)));
export const blank = (width: number, height: number): Bits =>
    Array.from({ length: height }, () => Array<number>(width).fill(0));
/** Puts the dots of `art` on `on`, `x` and `y` being its corner, with the brightness `v`. */
export function put(on: Bits, art: Bits, x: number, y: number, v = 1): Bits {
    art.forEach((row, j) =>
        row.forEach((dot, i) => {
            if (dot && on[y + j]?.[x + i] !== undefined) {
                on[y + j][x + i] = v;
            }
        }),
    );

    return on;
}

// ---------- letters ----------
const GLYPHS: Record<string, string> = {
    A: '###/#.#/#.#/###/#.#/#.#/#.#',
    B: '##./#.#/#.#/##./#.#/#.#/##.',
    C: '###/#../#../#../#../#../###',
    D: '##./#.#/#.#/#.#/#.#/#.#/##.',
    E: '###/#../#../##./#../#../###',
    F: '###/#../#../##./#../#../#..',
    G: '###/#../#../#.#/#.#/#.#/###',
    H: '#.#/#.#/#.#/###/#.#/#.#/#.#',
    I: '###/.#./.#./.#./.#./.#./###',
    J: '..#/..#/..#/..#/..#/#.#/###',
    K: '#.#/#.#/#.#/##./#.#/#.#/#.#',
    L: '#../#../#../#../#../#../###',
    M: '#...#/##.##/#.#.#/#.#.#/#...#/#...#/#...#',
    N: '#..#/##.#/##.#/#.##/#.##/#..#/#..#',
    O: '###/#.#/#.#/#.#/#.#/#.#/###',
    P: '###/#.#/#.#/###/#../#../#..',
    Q: '###/#.#/#.#/#.#/#.#/###/..#',
    R: '###/#.#/#.#/##./#.#/#.#/#.#',
    S: '###/#../#../###/..#/..#/###',
    T: '###/.#./.#./.#./.#./.#./.#.',
    U: '#.#/#.#/#.#/#.#/#.#/#.#/###',
    V: '#.#/#.#/#.#/#.#/#.#/#.#/.#.',
    W: '#...#/#...#/#...#/#.#.#/#.#.#/##.##/#...#',
    X: '#.#/#.#/#.#/.#./#.#/#.#/#.#',
    Y: '#.#/#.#/#.#/.#./.#./.#./.#.',
    Z: '###/..#/..#/.#./#../#../###',
    0: '###/#.#/#.#/#.#/#.#/#.#/###',
    1: '.#./##./.#./.#./.#./.#./###',
    2: '###/..#/..#/###/#../#../###',
    3: '###/..#/..#/###/..#/..#/###',
    4: '#.#/#.#/#.#/###/..#/..#/..#',
    5: '###/#../#../###/..#/..#/###',
    6: '###/#../#../###/#.#/#.#/###',
    7: '###/..#/..#/..#/..#/..#/..#',
    8: '###/#.#/#.#/###/#.#/#.#/###',
    9: '###/#.#/#.#/###/..#/..#/###',
    '/': '..#/..#/.#./.#./.#./#../#..',
    '%': '#.#/..#/.#./.#./.#./#../#.#',
    ' ': './././././.',
};
const HIGH = 7;

/** A word, one empty dot between its letters. Characters without a glyph are left out. */
export function word(text: string): Bits {
    const glyphs = [...text]
        .filter((c) => GLYPHS[c])
        .map((c) => bits(GLYPHS[c]));
    const width = glyphs.reduce((w, g) => w + g[0].length + 1, -1);
    const art = blank(Math.max(width, 0), HIGH);
    let x = 0;

    for (const g of glyphs) {
        put(art, g, x, 0);
        x += g[0].length + 1;
    }

    return art;
}

// ---------- small icons ----------
export const ART = {
    share: bits('...#.../..###../.#.#.#./...#.../#..#..#/#.....#/#######'),
    tick: bits('......./......#/.....#./#...#../.#.#.../..#..../.......'),
    leave: bits(
        '...#####/...#...#/.#.....#/#####..#/.#.....#/...#...#/...#####',
    ),
    question: bits('.###./#...#/....#/...#./..#../...../..#..'),
    plus: bits('..#../..#../#####/..#../..#..'),
    close: bits('#...#/.#.#./..#../.#.#./#...#'),
    arrow: bits('..#../...#./#####/...#./..#..'),
    back: bits('..#../.#.../#####/.#.../..#..'),
    /** All cards: one card, and the edge of the ones behind it. */
    cards: bits('..#####/......#/#####.#/#...#.#/#...#.#/#...#../#####..'),
};

// ---------- the settings, 12 dots high ----------
const blobs = (n: 2 | 3): Bits => {
    const art = blank(n === 2 ? 12 : 11, n === 2 ? 12 : 11);
    const blob = bits(
        n === 2 ? '.###./#####/#####/#####/.###.' : '###/###/###',
    );
    const step = n === 2 ? 7 : 4;

    for (let y = 0; y < n; y++) {
        for (let x = 0; x < n; x++) {
            put(art, blob, x * step, y * step);
        }
    }

    return art;
};
const smallEye = bits('.######./#..##..#/#.####.#/#..##..#/.######.');
const lash = bits('#....#/.####./.#..#.');
const edge = (a: number, size: number) => a === 0 || a === size;
/** The card behind: only the part that looks out. */
const behind = (x: number, y: number) =>
    x >= 4 &&
    y < 10 &&
    (x === 4 || x === 11 || y === 0 || y === 9) &&
    !((x === 4 || x === 11) && (y === 0 || y === 9)) &&
    !(x < 9 && y > 0);
const inFront = (x: number, y: number) =>
    x < 8 && y >= 2 && !((x === 0 || x === 7) && (y === 2 || y === 11));
const draw = (dot: (x: number, y: number) => boolean): Bits =>
    blank(12, 12).map((row, y) => row.map((_, x) => Number(dot(x, y))));

export const SETTING_ART = {
    small: blobs(2),
    large: blobs(3),
    one: bits(
        '....####..../..##....##../.#...##...#./#...####...#/#...####...#/.#...##...#./..##....##../....####....',
    ),
    all: put(put(blank(12, 12), smallEye, 0, 0), smallEye, 4, 7),
    auto: draw(
        (x, y) =>
            edge(x, 11) ||
            edge(y, 11) ||
            [
                [2, 2],
                [8, 2],
                [5, 5],
                [2, 8],
                [8, 8],
            ].some(([a, b]) => x >= a && x < a + 2 && y >= b && y < b + 2),
    ),
    cards: draw((x, y) =>
        inFront(x, y) ? !lash[y - 6]?.[x - 1] : behind(x, y),
    ),
    noCards: draw((x, y) =>
        x === y
            ? true
            : Math.abs(x - y) > 1 &&
              x >= 1 &&
              x <= 10 &&
              (x === 1 || x === 10 || edge(y, 11)) &&
              !((x === 1 || x === 10) && edge(y, 11)),
    ),
};

/** Digits two dots thick and 12 high, as the segments that are lit. */
const SEGMENTS: Record<string, string> = {
    0: 'ABCDEF',
    1: 'BC',
    2: 'ABGED',
    3: 'ABGCD',
    4: 'FGBC',
    5: 'AFGCD',
    6: 'AFGECD',
    7: 'ABC',
    8: 'ABCDEFG',
    9: 'ABCDFG',
};
function digit(n: string, width: number): Bits {
    const art = blank(width, 12);
    const fill = (x0: number, x1: number, y0: number, y1: number) => {
        for (let y = y0; y <= y1; y++) {
            for (let x = x0; x <= x1; x++) {
                art[y][x] = 1;
            }
        }
    };
    const right = width - 1;
    const parts: Record<string, () => void> = {
        A: () => fill(0, right, 0, 1),
        G: () => fill(0, right, 5, 6),
        D: () => fill(0, right, 10, 11),
        F: () => fill(0, 1, 0, 6),
        E: () => fill(0, 1, 5, 11),
        B: () => fill(right - 1, right, 0, 6),
        C: () => fill(right - 1, right, 5, 11),
    };
    [...SEGMENTS[n]].forEach((part) => parts[part]());

    if (n === '1') {
        art[1][right - 2] = art[2][right - 2] = art[2][right - 3] = 1;
    }

    return art;
}
/** One or two digits. */
export function numberArt(n: number): Bits {
    const [first, second] = String(n);

    return second === undefined
        ? digit(first, 8)
        : put(
              put(blank(12, 12), digit(first, 4), 0, 0),
              digit(second, 6),
              6,
              0,
          );
}
