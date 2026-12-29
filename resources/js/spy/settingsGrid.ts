// The grid of dots of the settings box (SettingsBox.svelte): 61 x 61 dots that show the four settings or the options of
// one, and the ripples between them. It draws only while something moves, and then only the dots that change.
import { ART, blank, put } from './dotArt';
import type { Bits } from './dotArt';

export const GRID = 61;
/** Pixels from dot to dot. */
export const PITCH = 5;
export const SIDE = GRID * PITCH;

/** A picture in the grid; `off`: it cannot be picked. */
export type Picture = { art: Bits; off?: boolean };
/** A part of the grid, in dots: left, top, right, bottom. */
export type Area = [number, number, number, number];

/** The middles of the options: two side by side, three as 2 + 1, five as 3 + 2. */
export const spots = (n: number): [number, number][] =>
    n === 2
        ? [
              [17, 26],
              [43, 26],
          ]
        : n === 3
          ? [
                [17, 15],
                [43, 15],
                [30, 38],
            ]
          : [
                [10, 19],
                [30, 19],
                [50, 19],
                [20, 40],
                [40, 40],
            ];
/** The middle of a setting in the overview. */
export const home = (setting: number): [number, number] => [
    setting % 2 ? 45 : 14,
    setting > 1 ? 45 : 14,
];
const corner = (art: Bits, [x, y]: [number, number]): [number, number] => [
    Math.round(x - art[0].length / 2 + 0.5),
    Math.round(y - art.length / 2 + 0.5),
];
const middle = (on: Bits, art: Bits, at: [number, number], v: number) =>
    put(on, art, ...corner(art, at), v);

function frame(): Bits {
    const grid = blank(GRID, GRID);

    for (let i = 0; i < GRID; i += 2) {
        grid[0][i] = grid[GRID - 1][i] = grid[i][0] = grid[i][GRID - 1] = 0.4;
    }

    return grid;
}
/** The four settings, each with what is picked. */
export function overview(settings: Picture[]): Bits {
    const grid = frame();

    for (let i = 3; i < GRID - 3; i += 2) {
        grid[30][i] = grid[i][30] = 0.55;
    }

    settings.forEach(({ art, off }, i) =>
        middle(grid, art, home(i), off ? 0.4 : 1),
    );

    return grid;
}
/** The options of one setting; the selected one is dark on a lit area. `all`: with the way to all cards. */
export function choices(
    options: Picture[],
    selected: number,
    all = false,
): Bits {
    const grid = frame();
    put(grid, ART.back, 3, 2);

    if (all) {
        put(grid, ART.cards, 51, 2);
    }

    const at = spots(options.length);
    options.forEach(({ art, off }, i) => {
        if (i !== selected) {
            middle(grid, art, at[i], off ? 0.4 : 0.9);

            return;
        }

        const [x, y] = corner(art, at[i]);

        for (let j = y - 2; j < y + art.length + 2; j++) {
            for (let k = x - 2; k < x + art[0].length + 2; k++) {
                grid[j][k] = 1;
            }
        }

        middle(grid, art, at[i], 0);
    });

    return grid;
}

// ---------- the ripple of a pick ----------
/** Milliseconds from one dot to the next one, for one dot to light up, and the most a dot is late by chance. */
const PER_DOT = 5.5;
const FADE = 150;
const LATE = 70;
/** How long the icon and its name take from the option to their place in the overview. */
const MOVE = 340;

/** A box in the grid: its middle, and half its width and height with two dots of padding. */
type Box = { x: number; y: number; w: number; h: number };
const boxOf = (art: Bits, at: [number, number]): Box => {
    const [x, y] = corner(art, at);
    const w = (art[0].length - 1) / 2;
    const h = (art.length - 1) / 2;

    return { x: x + w, y: y + h, w: w + 2, h: h + 2 };
};
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const ease = (k: number) => (k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) ** 2);
/** Dots from the edge of a box; inside it is negative. */
function away(x: number, y: number, box: Box) {
    const a = Math.abs(x - box.x) - box.w;
    const b = Math.abs(y - box.y) - box.h;

    return (
        Math.sqrt(Math.max(a, 0) ** 2 + Math.max(b, 0) ** 2) +
        Math.min(Math.max(a, b), 0)
    );
}
const farthest = (box: Box) =>
    Math.max(
        ...[0, GRID - 1].flatMap((x) =>
            [0, GRID - 1].map((y) => away(x, y, box)),
        ),
    );

/**
 * The dots light up from the picked option outwards until all are lit, then go out towards the place of its setting.
 * The icon stays dark all the while, moves there, and lights up last. Every dot is late by a bit of its own, so the
 * edge is broken up.
 */
export class Ripple {
    readonly from: Box;
    readonly to: Box;
    /** All dots are lit: the overview takes the place of the options. */
    readonly turn: number;
    readonly end: number;
    private back: number;

    constructor(
        readonly art: Bits,
        from: [number, number],
        to: [number, number],
        private late: Float32Array,
    ) {
        this.from = boxOf(art, from);
        this.to = boxOf(art, to);
        this.back = farthest(this.to);
        this.turn = farthest(this.from) * PER_DOT + LATE + FADE;
        this.end =
            this.turn +
            (this.back + Math.min(this.to.w, this.to.h)) * PER_DOT +
            LATE +
            FADE;
    }
    /** How lit a place is, 0 to 1, `t` milliseconds after the pick. */
    lit(t: number, x: number, y: number, late = this.late[y * GRID + x]) {
        return t < this.turn
            ? clamp(
                  (t - Math.max(0, away(x, y, this.from)) * PER_DOT - late) /
                      FADE,
              )
            : 1 -
                  clamp(
                      (t -
                          this.turn -
                          (this.back - away(x, y, this.to)) * PER_DOT -
                          late) /
                          FADE,
                  );
    }
    /** How far the icon and its name are on their way, 0 to 1. */
    moved(t: number) {
        return ease(clamp((t - this.turn + MOVE / 2) / MOVE));
    }
    /** The corner of the icon. */
    at(t: number): [number, number] {
        const k = this.moved(t);
        const { from: a, to: b } = this;

        return [
            Math.round(a.x - a.w + 2 + (b.x - b.w - a.x + a.w) * k),
            Math.round(a.y - a.h + 2 + (b.y - b.h - a.y + a.h) * k),
        ];
    }
    /** Where the words around it have to go: the middle of the wave and how far it has come, in dots. */
    edge(t: number) {
        return t < this.turn
            ? {
                  x: this.from.x,
                  y: this.from.y,
                  r: (t - 110) / PER_DOT + this.from.w,
              }
            : {
                  x: this.to.x,
                  y: this.to.y,
                  r: this.back - (t - this.turn - 110) / PER_DOT + this.to.w,
              };
    }
}

export type Splash = {
    ripple: Ripple;
    /** Every frame, `t` milliseconds after the pick. */
    onframe: (t: number) => void;
    /** All dots are lit: returns the picture that comes out. */
    onturn: () => Bits;
    onend: () => void;
};

// ---------- drawing ----------
/** How large and how strong a dot is, for its brightness `v` in the picture and `f` in the ripple. */
export function dotLook(
    v: number,
    f: number,
    glow: boolean,
    faint: { rest: number; glow: number },
): { r: number; a: number } {
    const r = v > 0.05 ? 0.7 + 1.5 * v : 0.7;

    if (f > 0) {
        return {
            r: r + (2.2 - r) * f,
            a: Math.min(1, 0.35 + 0.65 * Math.max(v, f * 1.6)),
        };
    }

    return {
        r,
        a: v > 0.05 ? 0.35 + 0.65 * v : glow ? faint.glow : faint.rest,
    };
}
/** Steps of size and of strength: every dot there is, made once and then only copied. */
const SIZES = 16;
const TONES = 32;

export class SettingsGrid {
    private ctx: CanvasRenderingContext2D;
    /** What the canvas shows, as pixels: copying dots into it is much faster than thousands of canvas calls a frame. */
    private image!: ImageData;
    private pixels!: Uint32Array;
    private stamps: Uint32Array | null = null;
    /** Pixels of the canvas from dot to dot. */
    private cell = 0;
    private from: Float32Array;
    private to: Float32Array;
    private shown = new Int16Array(GRID * GRID).fill(-1);
    private late = Float32Array.from(
        { length: GRID * GRID },
        () => Math.random() * LATE,
    );
    private origin: [number, number] = [30, 30];
    private since = -1e4;
    private glow: Area | null = null;
    private splash: (Splash & { since: number; turned: boolean }) | null = null;
    private raf = 0;
    private dark = matchMedia('(prefers-color-scheme: dark)');

    constructor(
        private canvas: HTMLCanvasElement,
        picture: Bits,
        private still: boolean,
    ) {
        this.ctx = canvas.getContext('2d')!;
        this.from = this.to = Float32Array.from(picture.flat());
        this.dark.addEventListener('change', this.recolour);
        this.size(1);
    }
    /** `scale`: how large the page shows the box. */
    size(scale: number) {
        const cell = Math.min(
            20,
            Math.max(10, Math.round(PITCH * scale * (devicePixelRatio || 1))),
        );

        if (cell !== this.cell) {
            this.cell = cell;
            this.canvas.width = this.canvas.height = cell * GRID;
            this.image = new ImageData(cell * GRID, cell * GRID);
            this.pixels = new Uint32Array(this.image.data.buffer);
            this.recolour();
        }
    }
    private recolour = () => {
        this.stamps = null;
        this.shown.fill(-1);
        this.wake();
    };
    /** The pixels of every dot, one after the other: `SIZES` rows of `TONES`. */
    private stamp() {
        const { cell } = this;
        const stamps = new Uint32Array(SIZES * TONES * cell * cell);
        const bytes = new Uint8Array(stamps.buffer);
        const ink = (getComputedStyle(this.canvas).color.match(/[\d.]+/g) ?? [])
            .slice(0, 3)
            .map(Number);
        const middle = (cell - 1) / 2;
        let at = 0;

        for (let s = 0; s < SIZES; s++) {
            const r = ((0.7 + (1.5 * s) / (SIZES - 1)) * cell) / PITCH;

            for (let a = 0; a < TONES; a++) {
                for (let y = 0; y < cell; y++) {
                    for (let x = 0; x < cell; x++, at += 4) {
                        // The edge of the dot is as strong as the part of the pixel that it covers.
                        const over = clamp(
                            r + 0.5 - Math.hypot(x - middle, y - middle),
                        );
                        bytes.set(ink, at);
                        bytes[at + 3] = Math.round(
                            (255 * over * a) / (TONES - 1),
                        );
                    }
                }
            }
        }

        return stamps;
    }
    private value(k: number, x: number, y: number, t: number) {
        const a = this.from[k];
        const b = this.to[k];

        if (a === b) {
            return b;
        }

        const u =
            t -
            Math.hypot(x - this.origin[0], y - this.origin[1]) * 6 -
            this.late[k];

        if (u <= 0) {
            return a;
        }

        if (a && b) {
            return a + (b - a) * Math.min(1, u / 160);
        }

        return a ? a * Math.max(0, 1 - u / 150) : b * clamp((u - 90) / 170);
    }
    /** Another picture comes up from `origin` (at once: `now`). */
    show(picture: Bits, origin: [number, number] = [30, 30], now = false) {
        const t = performance.now() - this.since;

        if (!now) {
            this.from = Float32Array.from(this.to, (_, k) =>
                this.value(k, k % GRID, Math.floor(k / GRID), t),
            );
        }

        this.to = Float32Array.from(picture.flat());

        if (now) {
            this.from = this.to;
        }

        this.origin = origin;
        this.since = now || this.still ? -1e4 : performance.now();
        this.wake();
    }
    /** The dots of an area light up a little: it can be clicked. */
    light(area: Area | null) {
        this.glow = area;
        this.wake();
    }
    play(splash: Splash) {
        this.glow = null;
        this.splash = { ...splash, since: performance.now(), turned: false };
        this.wake();
    }
    /** A ripple made for this grid: every dot has the same delay as in the other moves. */
    ripple(art: Bits, from: [number, number], to: [number, number]) {
        return new Ripple(art, from, to, this.late);
    }
    private wake() {
        this.raf ||= requestAnimationFrame(this.draw);
    }
    private draw = () => {
        this.raf = 0;
        const now = performance.now();
        const { cell, glow, shown, pixels } = this;
        let splash = this.splash;
        let t = splash ? now - splash.since : 0;

        if (splash && t >= splash.ripple.turn && !splash.turned) {
            splash.turned = true;
            this.show(splash.onturn(), undefined, true);
        }

        if (splash && t >= splash.ripple.end) {
            this.splash = null;
            splash.onend();
            splash = null;
            t = 0;
        }

        splash?.onframe(t);
        const ripple = splash?.ripple;
        const [ix, iy] = ripple?.at(t) ?? [0, 0];
        const since = now - this.since;
        const faint = this.dark.matches
            ? { rest: 0.13, glow: 0.34 }
            : { rest: 0.17, glow: 0.42 };
        const stamps = (this.stamps ??= this.stamp());
        const row = cell * GRID;
        let first = GRID;
        let last = -1;

        for (let y = 0, k = 0; y < GRID; y++) {
            for (let x = 0; x < GRID; x++, k++) {
                let v: number;
                let f = 0;

                if (ripple?.art[y - iy]?.[x - ix]) {
                    // The icon stays dark until the ripple has come back to it.
                    const lit = ripple.lit(t, x, y);
                    v = t < ripple.turn ? 0.9 * (1 - lit) : 1 - lit;
                } else {
                    v = this.value(k, x, y, since);
                    f = ripple ? ripple.lit(t, x, y) : 0;
                }

                const look = dotLook(
                    v,
                    f,
                    !!glow &&
                        x >= glow[0] &&
                        x < glow[2] &&
                        y >= glow[1] &&
                        y < glow[3],
                    faint,
                );
                const size = Math.round(((look.r - 0.7) / 1.5) * (SIZES - 1));
                const tone = Math.round(look.a * (TONES - 1));
                const stamp = size * TONES + tone;

                if (shown[k] === stamp) {
                    continue;
                }

                shown[k] = stamp;
                first = Math.min(first, y);
                last = y;
                let from = stamp * cell * cell;

                for (let j = 0; j < cell; j++) {
                    let to = (y * cell + j) * row + x * cell;

                    for (let i = 0; i < cell; i++) {
                        pixels[to++] = stamps[from++];
                    }
                }
            }
        }

        if (last >= 0) {
            this.ctx.putImageData(
                this.image,
                0,
                0,
                0,
                first * cell,
                row,
                (last - first + 1) * cell,
            );
        }

        if (this.splash || now - this.since < 900) {
            this.wake();
        }
    };
    destroy() {
        cancelAnimationFrame(this.raf);
        this.raf = -1;
        this.dark.removeEventListener('change', this.recolour);
    }
}
