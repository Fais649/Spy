/* eslint-disable */
// The dots of the cards: the same material as the eye on the stage (matrix.ts), on a card-shaped grid (25 x 35).
// Every picture is one function (x, y, t, p) => how big the dot there is, 0..1. x runs -1..1 across the card, y = 0 is
// the middle of the picture, the text of the card starts at about y = 1. Nothing here knows about the page or the rules.
import type { CardKey } from './cards';
import { RM, TAU, ticker } from './matrix';

export const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const smooth = (k: number) => {
    k = clamp(k);
    return k * k * (3 - 2 * k);
};

// ---------- Shapes ----------
let C = 1 / 12; // one step of the grid, set before a picture is drawn
const line = (d: number, w = 1) =>
    clamp(1 - (Math.abs(d) - C * (w - 1) * 0.5) / (C * 1.05));
const fill = (d: number) => clamp(0.5 - d / C); // d < 0 is inside
const seg = (
    x: number,
    y: number,
    ax: number,
    ay: number,
    bx: number,
    by: number,
) => {
    const vx = bx - ax,
        vy = by - ay,
        k = clamp(((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy || 1));
    return Math.hypot(x - ax - vx * k, y - ay - vy * k);
};
const almond = (x: number, y: number, w: number, h: number) => {
    const u = Math.min(1, Math.abs(x) / w);
    return Math.max(Math.abs(y) - h * (1 - u * u), Math.abs(x) - w);
};
/** The eye of the stage, at any place and size. */
function eye(
    x: number,
    y: number,
    {
        w = 0.9,
        h = 0.48,
        open = 1,
        px = 0,
        py = 0,
        ir = 0.3,
        pr = 0.12,
        lid = 1,
    } = {},
) {
    if (Math.abs(x) > w + C) return 0;
    const u = Math.min(1, Math.abs(x) / w),
        hh = h * open * (1 - u * u);
    let v = line(Math.abs(y) - hh, lid);
    if (Math.abs(y) < hh - C * 0.5) {
        const d = Math.hypot(x - px, y - py * open);
        v = Math.max(v, line(d - ir * Math.min(1, open * 1.6)), d < pr ? 1 : 0);
    }
    return v;
}
/** A look around that rests in between, like a living eye. */
const glance = (t: number, r = 1) => {
    const s = t * 0.42 * r,
        i = Math.floor(s),
        f = smooth((s - i) * 3.2);
    const at = (n: number) => {
        const q = Math.sin(n * 91.7) * 43758.5;
        return (q - Math.floor(q)) * 2 - 1;
    };
    return mix(at(i), at(i + 1), f);
};
const blinkOf = (t: number, every = 4.3) => {
    const m = (t % every) / 0.26;
    return m < 1 ? Math.abs(1 - 2 * m) : 1;
};

// ---------- The ten pictures ----------
type Eye = { open?: number; px?: number; py?: number };
export type Picture = CardKey | 'back' | 'noise';
const PICTURES: Record<
    Picture,
    (x: number, y: number, t: number, p: Eye) => number
> = {
    // The machine: the AI's orb (Orb.svelte, `ai`).
    noise(x, y, t) {
        const s =
            Math.sin(x * 5.1 + t * 1.3) +
            Math.sin(y * 4.3 - t * 1.1) +
            Math.sin((x + y) * 3.7 + t * 0.7);
        return s > 0.9 ? 1 : s > 0.3 ? 0.45 : 0;
    },
    // An eye behind a mask: a face in small dots, the mask over it in large ones, somebody looking out.
    disguise(x, y, t) {
        const ax = Math.abs(x);
        y -= 0.02 * Math.sin(t * 0.9) - 0.02;
        const top =
            -0.3 - 0.3 * Math.pow(ax, 1.7) + 0.1 * Math.exp(-(ax * ax) / 0.02);
        const bot =
            ax < 0.44
                ? mix(0.12, 0.42, smooth(ax / 0.44))
                : mix(0.42, -0.58, Math.pow((ax - 0.44) / 0.56, 1.7));
        const hole = almond(
            ax - 0.44,
            y + 0.02 + (ax - 0.44) * 0.25,
            0.29,
            0.19 * blinkOf(t + 1.5),
        );
        if (hole < C * 0.2) {
            const g = glance(t) * 0.13,
                d = Math.hypot(ax - 0.44 - (x < 0 ? -g : g), y + 0.01);
            return d < 0.1 ? 1 : 0;
        }
        const m = Math.max(y - bot, top - y, ax - 1);
        if (m < C * 0.5) return Math.max(fill(m), 0.2);
        const face = Math.hypot(x / 0.76, (y - 0.05) / 0.98);
        return m > C * 1.4 && face < 1 ? 0.07 + 0.25 * face * face : 0;
    },
    // An eye through a keyhole: the door is a field of dots, the hole is empty, and someone is right behind it.
    peek(x, y, t) {
        const cy = -0.2,
            r = Math.hypot(x, y - cy);
        const slot = Math.max(
            Math.abs(x) - (0.15 + 0.17 * clamp((y - 0.1) / 0.7)),
            y - 0.78,
            -y + 0.05,
        );
        const d = Math.min(r - 0.5, slot);
        if (d < -C * 0.3) {
            if (r > 0.5) return 0;
            const g = glance(t, 1.1) * 0.17,
                b = blinkOf(t + 0.8);
            return eye(x, y - cy, {
                w: 0.78,
                h: 0.4,
                open: b,
                px: g,
                ir: 0.31,
                pr: 0.13,
            });
        }
        if (d < C * 0.9) return 1;
        const edge = clamp(1 - (d - 0.05) / 1.15);
        return 0.1 + 0.52 * edge * edge + 0.05 * Math.sin(t * 1.4 - d * 9);
    },
    // The dots close into a wall.
    shield(x, y, t) {
        const beat = (t * 0.32) % 1,
            gap = 0.34 * (1 - smooth(beat * 4)) * smooth((1 - beat) * 40);
        const row = Math.floor((y + 0.86) / (C * 3)),
            side = row % 2 ? 1 : -1;
        const xx = x - side * gap;
        const W =
            y < 0
                ? 0.76
                : 0.76 * Math.sqrt(Math.max(0, 1 - Math.pow(y / 0.92, 2.1)));
        const d = Math.max(Math.abs(x) - W, -0.86 - y, y - 0.92);
        if (d > C * 0.6)
            return d < C * 1.7
                ? 0
                : 0.2 *
                      clamp(1 - (d - 0.12) / 0.5) *
                      (0.6 + 0.4 * Math.sin(d * 16 - t * 2.4));
        if (d > -C * 0.6) return 1;
        const jy = Math.round((y + 0.86) / C) % 3,
            jx = (((Math.round((xx + 1) / C) + (row % 2 ? 3 : 0)) % 6) + 6) % 6;
        return jy === 0 || jx === 0
            ? 0.06
            : 0.92 - 0.35 * clamp((y + 0.5) / 1.4);
    },
    // The eye doubled: it looks down at itself in still water.
    mirror(x, y, t) {
        const g = glance(t, 0.8) * 0.2,
            b = blinkOf(t + 2.2),
            o = { w: 0.88, h: 0.4, px: g, open: b, ir: 0.29, pr: 0.1 };
        if (Math.abs(y - 0.02) < C * 0.5)
            return 0.34 + 0.2 * Math.sin(x * 9 + t * 1.6);
        if (y < 0) return eye(x, y + 0.48, o);
        const k = clamp(y / 0.9);
        const w = Math.sin(y * 17 - t * 2.6) * (0.02 + 0.07 * k);
        return eye(x + w, y - 0.52, o) * (0.62 - 0.3 * k);
    },
    // Two orbs crossing, one full and one open, each with the way it came behind it.
    swap(x, y, t) {
        const a = -0.72 + 0.34 * Math.sin(t * 0.8),
            R = 0.62,
            r = 0.33;
        const A = [Math.cos(a) * R * 0.92, Math.sin(a) * R],
            da = Math.hypot(x - A[0], y - A[1]),
            db = Math.hypot(x + A[0], y + A[1]);
        if (da < r + C * 0.4)
            return (
                clamp(
                    1.02 - 0.75 * clamp((x - A[0] + (y - A[1]) + 0.2) / 0.75),
                ) * fill(da - r)
            );
        if (db < r + C * 0.4)
            return Math.max(line(db - r + C * 0.4, 1.2), db < 0.11 ? 1 : 0);
        if (da < r + C * 1.5 || db < r + C * 1.5) return 0;
        const rad = Math.hypot(x / 0.92, y),
            an = Math.atan2(y, x / 0.92);
        const back = (from: number) => {
            let q = from - an;
            q = ((q % TAU) + TAU) % TAU;
            return q < 2.5 ? 1 - q / 2.5 : 0;
        };
        const band = clamp(1.25 - Math.abs(rad - R) / 0.13);
        return band * Math.max(back(a), back(a + Math.PI)) * 0.8;
    },
    // A card slipping out of the row.
    pickpocket(x, y, t) {
        const up = 0.62 + 0.09 * Math.sin(t * 1.5),
            tilt = 0.16 + 0.03 * Math.sin(t * 1.5 + 0.6);
        const cx = 0.3,
            cy = 0.34 - up,
            c = Math.cos(tilt),
            s = Math.sin(tilt);
        const lx = (x - cx) * c + (y - cy) * s,
            ly = -(x - cx) * s + (y - cy) * c;
        const out = Math.max(
            Math.abs(lx) - 0.27,
            Math.abs(ly) - 0.42,
            (Math.abs(lx) + Math.abs(ly) - 0.6) * 0.8,
        );
        if (out < C * 0.5) return Math.abs(lx) + Math.abs(ly) < 0.12 ? 0 : 1;
        if (out < C * 1.7) return 0;
        let v = 0;
        for (let i = 0; i < 4; i++) {
            const d = Math.max(
                Math.abs(x + 0.75 - i * 0.5) - 0.2,
                Math.abs(y - 0.47) - 0.42,
            );
            if (i === 2) {
                if (d < C * 0.3 && d > -C * 0.75) v = Math.max(v, 0.16);
            } else if (d < C * 0.3)
                v = Math.max(v, d > -C * 0.75 ? 0.85 : 0.14);
        }
        return v;
    },
    // A mouth with its dots struck out.
    gag(x, y, t) {
        const talk =
                0.1 +
                0.05 *
                    Math.abs(Math.sin(t * 2.3)) *
                    (0.5 + 0.5 * Math.sin(t * 0.7)),
            ax = Math.abs(x);
        const cross = Math.min(
            seg(x, y, -0.5, -0.5, 0.5, 0.5),
            seg(x, y, -0.5, 0.5, 0.5, -0.5),
        );
        if (cross < C * 0.75) return 1;
        if (cross < C * 1.9) return 0;
        const u = Math.min(1, ax / 1.0);
        const top = -(
            0.56 * Math.pow(1 - Math.pow(u, 1.5), 0.85) -
            0.2 * Math.exp(-(ax * ax) / 0.02)
        );
        const bot = 0.62 * Math.pow(1 - u * u, 0.8);
        const lips = Math.max(top - y, y - bot, ax - 1),
            gap = almond(x, y - 0.02, 0.8, talk);
        if (gap < C * 0.25 || lips > C * 0.5) return 0;
        return (
            Math.max(0.3, fill(lips)) *
            (y < 0
                ? mix(0.95, 0.5, clamp((y + 0.6) / 0.6))
                : mix(0.3, 0.85, clamp(y / 0.6)))
        );
    },
    // A target around a face.
    frame(x, y, t) {
        const r = Math.hypot(x, y),
            pull = 0.03 * Math.sin(t * 1.7),
            a = Math.atan2(y, x);
        const q = Math.min(Math.abs(x), Math.abs(y));
        if (r > 0.68 + pull && r < 1.03 && q < C * 0.62) return 1;
        if (r > 0.66 && q < C * 1.7) return 0;
        const ring =
            line(r - 0.86 - pull, 1.6) *
            (0.78 + 0.22 * Math.cos(a * 2 - t * 1.2));
        if (ring > 0.02) return ring;
        // The face: calm, it has no idea.
        const d = r - 0.5,
            look = 0.05 * glance(t);
        if (d > C * 0.6) return 0;
        if (d > -C * 1.1) return 1;
        if (
            Math.hypot(Math.abs(x - look) - C * 2.4, (y + 0.11) * 0.75) <
            C * 0.85
        )
            return 1;
        return Math.abs(y - C * 2.6) < C * 0.5 && Math.abs(x - look) < C * 2.3
            ? 0.9
            : 0.1;
    },
    // The eye twice as big: the card is too small for it.
    double(x, y, t) {
        const big = 1 + 0.035 * Math.sin(t * 1.9),
            g = glance(t, 0.7) * 0.1;
        x /= big;
        y /= big;
        const w = 1.5,
            h = 0.86,
            u = Math.min(1, Math.abs(x) / w),
            hh = h * blinkOf(t + 3) * (1 - u * u);
        const lid = Math.abs(y) - hh;
        if (lid > -C * 0.4)
            return lid < C * 1.1 ? 1 : 0.34 * clamp(1 - (lid - C) / 0.34);
        const d = Math.hypot(x - g, y),
            an = Math.atan2(y, x - g);
        if (Math.hypot(x - g + 0.13, y + 0.13) < 0.085) return 0;
        if (d < 0.29) return 1;
        if (d < 0.29 + C * 0.9) return 0;
        if (d < 0.6)
            return clamp(
                0.34 +
                    0.5 * ((d - 0.3) / 0.3) +
                    0.16 * Math.sin(an * 14 + t * 0.6),
            );
        return 0;
    },
    // An eye looking back: where it looked before is still there.
    second(x, y, t) {
        const cy = 0.22,
            px = -0.42 - 0.05 * Math.sin(t * 0.75),
            yy = y - cy,
            w = 0.98,
            h = 0.54;
        const u = Math.min(1, Math.abs(x) / w),
            hh = h * blinkOf(t + 1) * (1 - u * u);
        let v = Math.abs(x) < w + C ? line(Math.abs(yy) - hh) : 0;
        if (Math.abs(yy) < hh - C * 0.5) {
            const d = Math.hypot(x - px, yy);
            if (d < 0.155) v = 1;
            else if (d < 0.36) v = Math.max(v, line(d - 0.3));
            else
                for (let i = 0; i < 2; i++)
                    if (Math.hypot(x - (0.16 + i * 0.36), yy) < 0.15)
                        v = Math.max(v, 0.3 - i * 0.17);
        }
        // The way back, over the top.
        const r = Math.hypot(x, y - 0.12),
            an = Math.atan2(-(y - 0.12), x);
        if (an > 0.42 && an < 2.3)
            v = Math.max(
                v,
                line(r - 0.93, 1.1) * mix(0.12, 1, (an - 0.42) / 1.86),
            );
        const hx = -0.75,
            hy = -0.4;
        return Math.max(
            v,
            fill(
                Math.min(
                    seg(x, y, hx, hy, hx, hy - 0.34),
                    seg(x, y, hx, hy, hx + 0.34, hy),
                ) -
                    C * 0.5,
            ),
        );
    },
    // The back: the eye shut, with the room around it in rings. p.open lets it wake up.
    back(x, y, t, p) {
        const open = p.open || 0,
            w = 0.88,
            u = Math.min(1, Math.abs(x) / w),
            k = 1 - u * u;
        const low = mix(0.2, 0.46, open) * k,
            up = mix(0.2, -0.46, open) * k,
            yy = y + 0.04;
        const r = Math.hypot(x / 1.02, yy / 0.7);
        if (r > 1.06) {
            const q = Math.hypot(x, yy) * 10.2 - t * 0.7;
            return clamp(
                0.05 +
                    0.36 *
                        Math.pow(0.5 + 0.5 * Math.cos(q), 2) *
                        clamp((r - 1.02) / 0.3),
            );
        }
        if (Math.abs(x) > w + C) return 0;
        let v = Math.max(
            line(yy - low, 1.4),
            open > 0.02 ? line(yy - up, 1.4) : 0,
        );
        if (open > 0.05 && yy < low - C * 0.5 && yy > up + C * 0.5) {
            const d = Math.hypot(x - (p.px || 0), yy);
            v = Math.max(
                v,
                line(d - 0.31 * Math.min(1, open * 1.5)),
                d < 0.14 ? 1 : 0,
            );
        }
        // The lid itself, and the lashes under it.
        const lidTop = -0.44 * k;
        if (yy < up - C && yy > lidTop)
            v = Math.max(v, 0.3 * clamp((yy - lidTop) / 0.6));
        if (open < 0.6)
            for (const a of [-0.62, -0.32, 0, 0.32, 0.62]) {
                const bx = a * 1.02,
                    by = 0.2 * (1 - (bx / w) ** 2);
                v = Math.max(
                    v,
                    fill(
                        seg(
                            x,
                            yy,
                            bx,
                            by + 0.1,
                            bx * 1.24,
                            by + 0.3 - Math.abs(a) * 0.08,
                        ) -
                            C * 0.35,
                    ) *
                        (1 - open / 0.6),
                );
            }
        return v;
    },
};

type Options = {
    cols?: number;
    ratio?: number;
    mid?: number;
    picture?: Picture;
    round?: boolean;
    fade?: number;
};

/** The dots of one card side. It draws only while something moves; `live` lets the picture move. */
export class Dots {
    private ctx: CanvasRenderingContext2D;
    private cols: number;
    private mid: number;
    private ratio: number;
    private round: boolean;
    private fade: number;
    private picture: Picture;
    private t = Math.random() * 9 + 3;
    private p: Eye = {};
    private rip: { x: number; y: number; s: number; age: number }[] = [];
    private alive = false;
    private dirty = true;
    private first = true;
    private power = 1;
    private powerT = 1;
    /** How far the picture has grown out of its middle. */
    private wave = 9;
    private lidTo: number | null = null;
    private lidBy = 0;
    private h: number;
    private top: number;
    private cell: number;
    private xs: Float32Array;
    private ys: Float32Array;
    private cur: Float32Array;
    private w = 0;
    private dpr = 1;
    private base: HTMLCanvasElement | null = null;
    private lit = '#111';
    private faint = 'rgba(17,17,17,.22)';

    constructor(
        private c: HTMLCanvasElement,
        {
            cols = 25,
            ratio = 1.4,
            mid = 0.32,
            picture = 'back',
            round = false,
            fade = 0.93,
        }: Options = {},
    ) {
        this.cols = cols;
        this.ratio = ratio;
        this.mid = mid;
        this.picture = picture;
        this.round = round;
        this.fade = fade;
        this.ctx = c.getContext('2d')!;
        const h = (cols - 1) / 2,
            rows = round ? cols : Math.round(cols * ratio),
            top = round ? h : Math.round(rows * mid);
        this.h = h;
        this.top = top;
        this.cell = 1 / h;
        const xs: number[] = [],
            ys: number[] = [];
        for (let j = 0; j < rows; j++)
            for (let i = 0; i < cols; i++) {
                const x = (i - h) / h,
                    y = (j - top) / h;
                if (!round || x * x + y * y <= 0.985) {
                    xs.push(x);
                    ys.push(y);
                }
            }
        this.xs = Float32Array.from(xs);
        this.ys = Float32Array.from(ys);
        this.cur = new Float32Array(xs.length);
        ticker.add(this.tick);
    }
    size(w: number, dpr = Math.min(devicePixelRatio || 1, 2)) {
        if (this.w === w && this.dpr === dpr) return;
        this.w = w;
        this.dpr = dpr;
        this.c.width = Math.round(w * dpr);
        this.c.height = Math.round((this.round ? w : w * this.ratio) * dpr);
        this.base = null;
        this.touch();
    }
    private touch() {
        this.dirty = true;
        ticker.wake();
    }
    show(picture: Picture) {
        this.picture = picture;
        this.base = null;
        this.touch();
    }
    live(on: boolean) {
        if (this.alive !== on) {
            this.alive = on;
            this.touch();
        }
    }
    dim(k: number) {
        this.powerT = k;
        this.touch();
    }
    /** The picture grows out of its middle, once. */
    bloom() {
        if (RM.matches) return;
        this.wave = 0;
        this.cur.fill(0);
        this.touch();
    }
    paint(lit: string, faint: string) {
        this.lit = lit;
        this.faint = faint;
        this.base = null;
        this.touch();
    }
    /** A ring runs through the dots from a point (as on the stage). */
    pulse(x = 0, y = 0, s = 1) {
        if (RM.matches) return;
        this.rip.push({ x, y, s, age: 0 });
        this.touch();
    }
    /** Opens or shuts the eye on the back over `ms`. */
    lid(to: number, ms = 180) {
        this.lidTo = to;
        this.lidBy = RM.matches ? 99 : 1000 / ms;
        this.touch();
    }
    stop() {
        ticker.remove(this.tick);
    }
    private tick = (dt: number): boolean => {
        const still = RM.matches,
            run = this.alive && !still;
        if (!run && !this.dirty) return false;
        if (run) this.t += dt;
        if (this.wave < 2.6) this.wave += dt * 5.2;
        this.power +=
            (this.powerT - this.power) * (still ? 1 : 1 - Math.exp(-dt / 0.12));
        if (this.lidTo != null) {
            const o = this.p.open || 0,
                d = this.lidTo - o,
                by = this.lidBy * dt;
            this.p.open =
                Math.abs(d) <= by ? this.lidTo : o + Math.sign(d) * by;
            if (this.p.open === this.lidTo) this.lidTo = null;
        }
        for (const r of this.rip) r.age += dt;
        this.rip = this.rip.filter((r) => r.age < 1.3);
        C = this.cell;
        const f = PICTURES[this.picture],
            ease = still || this.first ? 1 : 1 - Math.exp(-dt / 0.07);
        const full = this.round || this.picture !== 'peek'; // only the door of Peek runs down into the text
        this.first = false;
        let moving =
            Math.abs(this.powerT - this.power) > 0.01 ||
            this.wave < 2.6 ||
            this.rip.length > 0 ||
            this.lidTo != null;
        for (let k = 0; k < this.cur.length; k++) {
            const x = this.xs[k],
                y = this.ys[k];
            let v =
                this.fade && y > this.fade && this.picture !== 'back'
                    ? 0
                    : f(x, y, this.t, this.p) *
                      (full || y < 0.62 ? 1 : mix(1, 0.3, (y - 0.62) / 0.3)) *
                      this.power;
            // Rings and waves stay in the picture: the text below it must be readable at any moment.
            const free = this.picture === 'back' || !this.fade || y < 0.7;
            if (this.wave < 2.6) {
                const d = Math.hypot(x, y) - this.wave;
                v =
                    d > 0
                        ? 0
                        : Math.min(
                              1,
                              v + (free ? 0.8 : 0) * Math.exp(-(d * d) / 0.03),
                          );
            }
            if (free)
                for (const r of this.rip) {
                    const d = Math.hypot(x - r.x, y - r.y) - r.age * 1.7;
                    if (d < 0.35 && d > -0.35)
                        v = Math.min(
                            1,
                            v +
                                r.s *
                                    Math.exp(-(d * d) / 0.012) *
                                    (1 - r.age / 1.3) *
                                    0.9,
                        );
                }
            const dv = v - this.cur[k];
            if (dv > 0.01 || dv < -0.01) moving = true;
            this.cur[k] += dv * ease;
        }
        this.draw();
        this.dirty = moving;
        return run || moving;
    };
    private draw() {
        if (!this.w) return;
        const { ctx, h } = this,
            pitch = this.w / (this.round ? this.cols * 1.02 : this.cols + 0.6),
            P = pitch * h;
        const ox = this.w / 2,
            oy = this.round ? this.w / 2 : pitch * (this.top + 0.8);
        if (!this.base) {
            // The faint dots never change: drawn once.
            const b = (this.base = document.createElement('canvas'));
            b.width = this.c.width;
            b.height = this.c.height;
            const g = b.getContext('2d')!;
            g.scale(this.dpr, this.dpr);
            g.fillStyle = this.faint;
            const r = Math.max(0.5, pitch * 0.075);
            g.beginPath();
            for (let k = 0; k < this.xs.length; k++) {
                if (
                    !this.round &&
                    this.picture !== 'back' &&
                    this.ys[k] > this.fade
                )
                    continue;
                const x = ox + this.xs[k] * P,
                    y = oy + this.ys[k] * P;
                g.moveTo(x + r, y);
                g.arc(x, y, r, 0, TAU);
            }
            g.fill();
        }
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, this.c.width, this.c.height);
        ctx.drawImage(this.base, 0, 0);
        ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        ctx.fillStyle = this.lit;
        ctx.beginPath();
        const max = pitch * 0.46;
        for (let k = 0; k < this.cur.length; k++) {
            const v = this.cur[k];
            if (v < 0.03) continue;
            const r = max * Math.sqrt(v),
                x = ox + this.xs[k] * P,
                y = oy + this.ys[k] * P;
            ctx.moveTo(x + r, y);
            ctx.arc(x, y, r, 0, TAU);
        }
        ctx.fill();
    }
}
