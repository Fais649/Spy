/* eslint-disable */
// Ported from the design prototype (spy-proto/src/matrix.js).
// The living material: one round dot matrix (canvas) that forms the eye, the timer, the room code, the vote and the
// reveal. It reacts to game events (pulse, flash, scatter) and to the pointer (a lens; the eye follows it).
// One shared ticker drives the matrices and the orbs: at most 30 frames a second, nothing while the tab is hidden,
// and with prefers-reduced-motion it only draws when something changes.

export const TAU = Math.PI * 2;
export const RM: MediaQueryList =
    typeof matchMedia === 'function'
        ? matchMedia('(prefers-reduced-motion: reduce)')
        : ({ matches: true } as MediaQueryList);

type Sub = (dt: number, now: number) => boolean;
export const ticker = {
    subs: new Set<Sub>(),
    raf: 0,
    last: 0,
    add(f: Sub) {
        this.subs.add(f);
        this.wake();
    },
    remove(f: Sub) {
        this.subs.delete(f);
    },
    wake() {
        if (!this.raf && !document.hidden)
            this.raf = requestAnimationFrame((t) => this.loop(t));
    },
    loop(t: number) {
        this.raf = 0;
        if (document.hidden) return;
        const since = t - this.last;
        if (since < 31) {
            this.wake();
            return;
        } // 30 fps cap: leaves the main thread to the AI model
        const dt = Math.min(since, 100) / 1000;
        this.last = t;
        let busy = false;
        for (const f of this.subs) busy = f(dt, t / 1000) || busy;
        if (busy) this.wake();
    },
};
document.addEventListener('visibilitychange', () => {
    ticker.last = performance.now();
    ticker.wake();
});
RM.addEventListener?.('change', () => ticker.wake());

// The ink of the page, light or dark.
const DARK: MediaQueryList | null =
    typeof matchMedia === 'function'
        ? matchMedia('(prefers-color-scheme: dark)')
        : null;
const ink = { lit: '#111', dot: 'rgba(17,17,17,.22)' };
const dip = () => {
    ink.lit = DARK?.matches ? '#f4f4f4' : '#111';
    ink.dot = DARK?.matches ? 'rgba(244,244,244,.24)' : 'rgba(17,17,17,.22)';
};
dip();
DARK?.addEventListener?.('change', () => {
    dip();
    all.forEach((m) => {
        m.dirty = true;
    });
    ticker.wake();
});

// Punk Plot's own grid (type/build-font.py in Fais649/punk-systems): each '#' is one dot here.
const GL: Record<string, (number | string)[]> = {
    A: [0, '###', '#.#', '#.#', '#.#', '###', '#.#', '#.#'],
    B: [0, '##.', '#.#', '###', '#.#', '#.#', '#.#', '###'],
    C: [0, '###', '#..', '#..', '#..', '#..', '#..', '###'],
    D: [0, '##.', '#.#', '#.#', '#.#', '#.#', '#.#', '##.'],
    E: [0, '###', '#..', '###', '#..', '#..', '#..', '###'],
    F: [0, '###', '#..', '###', '#..', '#..', '#..', '#..'],
    G: [0, '###', '#..', '#..', '#..', '#.#', '#.#', '###'],
    H: [0, '#.#', '#.#', '###', '#.#', '#.#', '#.#', '#.#'],
    I: [0, '#', '#', '#', '#', '#', '#', '#'],
    J: [0, '..#', '..#', '..#', '..#', '#.#', '#.#', '###'],
    K: [0, '#.#', '#.#', '#.#', '#.#', '##.', '#.#', '#.#'],
    L: [0, '#..', '#..', '#..', '#..', '#..', '#..', '###'],
    M: [0, '#####', '#.#.#', '#.#.#', '#.#.#', '#.#.#', '#.#.#', '#.#.#'],
    N: [0, '###', '#.#', '#.#', '#.#', '#.#', '#.#', '#.#'],
    O: [0, '###', '#.#', '#.#', '#.#', '#.#', '#.#', '###'],
    P: [0, '###', '#.#', '#.#', '#.#', '###', '#..', '#..'],
    Q: [0, '###', '#.#', '#.#', '#.#', '#.#', '#.#', '###', '..#'],
    R: [0, '###', '#.#', '#.#', '#.#', '###', '##.', '#.#'],
    S: [0, '###', '#..', '###', '..#', '..#', '..#', '###'],
    T: [0, '#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
    U: [0, '#.#', '#.#', '#.#', '#.#', '#.#', '#.#', '###'],
    V: [0, '#.#', '#.#', '#.#', '#.#', '#.#', '#.#', '.#.'],
    W: [0, '#.#.#', '#.#.#', '#.#.#', '#.#.#', '#.#.#', '#.#.#', '#####'],
    X: [0, '#.#', '#.#', '#.#', '.#.', '#.#', '#.#', '#.#'],
    Y: [0, '#.#', '#.#', '#.#', '#.#', '###', '..#', '###'],
    Z: [0, '###', '..#', '..#', '..#', '###', '#..', '###'],
    0: [0, '###', '#.#', '#.#', '#.#', '#.#', '#.#', '###'],
    1: [0, '##', '.#', '.#', '.#', '.#', '.#', '.#'],
    2: [0, '###', '..#', '..#', '..#', '###', '#..', '###'],
    3: [0, '###', '..#', '###', '..#', '..#', '..#', '###'],
    4: [0, '#.#', '#.#', '#.#', '#.#', '###', '..#', '..#'],
    5: [0, '###', '#..', '###', '..#', '..#', '..#', '###'],
    6: [0, '###', '#..', '###', '#.#', '#.#', '#.#', '###'],
    7: [0, '###', '..#', '..#', '..#', '..#', '..#', '..#'],
    8: [0, '###', '#.#', '#.#', '###', '#.#', '#.#', '###'],
    9: [0, '###', '#.#', '#.#', '#.#', '###', '..#', '###'],
    '?': [0, '###', '..#', '###', '#..', '#..', '...', '#..'],
    '+': [2, '.#.', '###', '.#.'],
    '-': [3, '###'],
    ':': [2, '#', '.', '.', '.', '#'],
    '%': [0, '##..#', '##.#.', '..#..', '.#.##', '#..##'],
    '/': [0, '..#', '..#', '.#.', '.#.', '.#.', '#..', '#..'],
    '!': [0, '#', '#', '#', '#', '#', '.', '#'],
    ' ': [0, '.'],
};

export function glyphDots(str: string) {
    const chars = [...String(str).toUpperCase()].map(
        (c) => (GL[c] || GL[' ']) as [number, ...string[]],
    );
    const width = chars.reduce((w, g) => w + g[1].length + 1, -1);
    const dots: [number, number][] = [];
    let x = 0;
    for (const g of chars) {
        const [start, ...rows] = g;
        (rows as string[]).forEach((row, r) =>
            [...row].forEach((ch, c) => {
                if (ch === '#') dots.push([x + c, start + r]);
            }),
        );
        x += (rows[0] as string).length + 1;
    }
    return { dots, width, height: 7 };
}

export type Shape =
    'eye' | 'text' | 'timer' | 'lock' | 'noise' | 'scan' | 'fill';
const all = new Set<Matrix>();
export class Matrix {
    [key: string]: any;
    constructor(
        canvas: HTMLCanvasElement,
        { n = 31, still = false }: { n?: number; still?: boolean } = {},
    ) {
        this.c = canvas;
        this.ctx = canvas.getContext('2d')!;
        this.n = n;
        this.still = still;
        this.shape = 'eye';
        this.p = { open: 1 };
        this.t = 0;
        this.ripples = [];
        this.flashV = 0;
        this.scatterV = 0;
        this.scatterT = 0;
        this.pupil = { x: 0, y: 0 };
        this.lookAt = null;
        this.pointer = null;
        this.blink = 1;
        this.nextBlink = 3;
        this.level = 0;
        this.wake = 1;
        const h = (n - 1) / 2;
        this.cell = 1 / h;
        const xs: number[] = [],
            ys: number[] = [],
            gi: number[] = [],
            gj: number[] = [];
        for (let j = 0; j < n; j++)
            for (let i = 0; i < n; i++) {
                const x = (i - h) / h,
                    y = (j - h) / h;
                if (x * x + y * y <= 0.975) {
                    xs.push(x);
                    ys.push(y);
                    gi.push(i);
                    gj.push(j);
                }
            }
        this.xs = xs;
        this.ys = ys;
        this.gi = gi;
        this.gj = gj;
        this.cur = new Float32Array(xs.length);
        this.tgt = new Float32Array(xs.length);
        this.seed = xs.map((_, k) => (Math.sin(k * 12.9898) * 43758.5453) % 1);
        this.resize();
        this.ro = new ResizeObserver(() => {
            this.resize();
            this.dirty = true;
            ticker.wake();
        });
        this.ro.observe(canvas);
        canvas.addEventListener('pointermove', (e: PointerEvent) =>
            this.onPointer(e),
        );
        canvas.addEventListener('pointerleave', () => {
            this.pointer = null;
        });
        canvas.addEventListener('pointerdown', (e: PointerEvent) => {
            this.onPointer(e);
            this.pulse(this.pointer.x, this.pointer.y, 0.8);
        });
        this.tick = this.tick.bind(this);
        ticker.add(this.tick);
        all.add(this);
    }
    resize() {
        const r = this.c.getBoundingClientRect();
        const d = Math.min(devicePixelRatio || 1, 2);
        this.size = Math.max(1, r.width);
        this.c.width = Math.round(this.size * d);
        this.c.height = Math.round(this.size * d);
        this.ctx.setTransform(d, 0, 0, d, 0, 0);
    }
    local(e: PointerEvent) {
        const r = this.c.getBoundingClientRect();
        return {
            x: ((e.clientX - r.left) / r.width) * 2 - 1,
            y: ((e.clientY - r.top) / r.height) * 2 - 1,
        };
    }
    onPointer(e: PointerEvent) {
        this.pointer = { ...this.local(e), at: performance.now() };
        ticker.wake();
    }
    // The eye looks towards a point on the page (the pointer, or an answer being considered).
    gaze(clientX?: number | null, clientY?: number) {
        if (clientX == null) {
            this.lookAt = null;
            ticker.wake();
            return;
        }
        const r = this.c.getBoundingClientRect();
        const dx = clientX - (r.left + r.width / 2),
            dy = (clientY ?? 0) - (r.top + r.height / 2);
        const d = Math.hypot(dx, dy) || 1,
            k = Math.min(1, d / (r.width * 1.2));
        this.lookAt = { x: (dx / d) * k * 0.42, y: (dy / d) * k * 0.2 };
        ticker.wake();
    }
    show(shape: Shape, p: Record<string, any> = {}) {
        if (shape === 'fill' && this.shape !== 'fill') this.level = 0;
        // `wake`: the eye opens slowly instead of being there.
        this.wake = p.wake && !RM.matches ? 0 : 1;
        this.shape = shape;
        this.p = p;
        this.glyph = p.text != null ? this.layout(p.text) : null;
        this.number(p.percent);
        this.dirty = true;
        ticker.wake();
    }
    set(p: Record<string, any>) {
        Object.assign(this.p, p);
        if (p.text != null) this.glyph = this.layout(p.text);
        if ('percent' in p) this.number(p.percent);
        this.dirty = true;
        ticker.wake();
    }
    /** The percent in the middle of `fill`: large digits, a small sign, and an empty dot all round so they can be read. */
    number(percent?: number | null) {
        this.digits = this.moat = null;
        if (percent == null) return;
        const g = glyphDots(String(percent)),
            sign = glyphDots('%').dots;
        const wide = g.width * 2 + 7,
            ox = Math.round((this.n - wide) / 2),
            oy = Math.round((this.n - 14) / 2);
        const on = new Set<number>(),
            near = new Set<number>();
        const put = (x: number, y: number) => on.add(y * this.n + x);
        for (const [x, y] of g.dots)
            for (const a of [0, 1])
                for (const b of [0, 1]) put(ox + x * 2 + a, oy + y * 2 + b);
        for (const [x, y] of sign) put(ox + g.width * 2 + 2 + x, oy + y);
        for (const k of on)
            for (const a of [-1, 0, 1])
                for (const b of [-1, 0, 1]) near.add(k + a + b * this.n);
        this.digits = on;
        this.moat = near;
    }
    layout(text: string) {
        // Short words and numbers at double size, so a timer or a count reads from across the table.
        const g = glyphDots(text),
            h = (this.n - 1) / 2,
            set = new Set();
        const k = Math.max(
            1,
            Math.min(
                2,
                Math.floor(
                    Math.min((0.6 * this.n) / g.width, (0.5 * this.n) / 7),
                ),
            ),
        );
        const ox = Math.round(h - (g.width * k - 1) / 2),
            oy = Math.round(h - (7 * k - 1) / 2 + (this.p.dy || 0));
        for (const [x, y] of g.dots)
            for (let a = 0; a < k; a++)
                for (let b = 0; b < k; b++)
                    set.add((oy + y * k + b) * this.n + (ox + x * k + a));
        return set;
    }
    pulse(x = 0, y = 0, s = 1) {
        if (RM.matches || this.still) return;
        this.ripples.push({ x, y, s, age: 0 });
        ticker.wake();
    }
    pulseAngle(a: number, s = 1) {
        this.pulse(Math.cos(a), Math.sin(a), s);
    }
    flash() {
        if (RM.matches) return;
        this.flashV = 1;
        ticker.wake();
    }
    scatter(on: boolean) {
        this.scatterT = on ? 1 : 0;
        ticker.wake();
    }

    target(k: number): number {
        const x = this.xs[k],
            y = this.ys[k],
            p = this.p,
            cell = this.cell,
            t = this.t;
        const line = (d: number) =>
            Math.max(0, 1 - Math.abs(d) / (cell * 1.05));
        const r = Math.hypot(x, y);
        switch (this.shape) {
            case 'eye': {
                const open = (p.open ?? 1) * this.blink * this.wake,
                    w = 0.9;
                let v = 0;
                if (Math.abs(x) < w + cell) {
                    const u = Math.min(1, Math.abs(x) / w),
                        hgt = open * 0.48 * (1 - u * u);
                    v = Math.max(line(Math.abs(y) - hgt), 0);
                    if (Math.abs(y) < hgt - cell * 0.5) {
                        const px = this.pupil.x,
                            py = this.pupil.y * open,
                            d = Math.hypot(x - px, y - py);
                        const ir = 0.3 * Math.min(1, open * 1.6),
                            pr = p.pupil ?? 0.12;
                        v = Math.max(
                            v,
                            line(d - ir),
                            d < pr ? 1 : line(d - pr) * 0.8,
                        );
                    }
                }
                if (typeof p.clock === 'number')
                    v = Math.max(v, this.ringV(x, y, r, p.clock));
                else if (p.ring) v = Math.max(v, line(r - 0.97) * 0.55);
                return v;
            }
            case 'text': {
                let v = this.glyph.has(this.gj[k] * this.n + this.gi[k])
                    ? 1
                    : 0;
                if (p.ring != null)
                    v = Math.max(v, this.ringV(x, y, r, p.ring));
                if (p.breathe) v *= 0.75 + 0.25 * Math.sin(t * 2.2);
                return v;
            }
            case 'timer': {
                let v =
                    this.glyph &&
                    this.glyph.has(this.gj[k] * this.n + this.gi[k])
                        ? 1
                        : 0;
                const low = p.frac <= 1 / 6;
                let ring = this.ringV(x, y, r, p.frac);
                if (low)
                    ring *= 0.55 + 0.45 * (Math.sin(t * TAU * 2) > 0 ? 1 : 0);
                return Math.max(v, ring);
            }
            case 'lock': {
                // The AI pinned: rings closing on a centre dot.
                const rr = 0.62 + 0.06 * Math.sin(t * 3);
                let v = Math.max(line(r - rr), line(r - 0.3), r < 0.1 ? 1 : 0);
                if (
                    (Math.abs(x) < cell * 0.6 || Math.abs(y) < cell * 0.6) &&
                    r > 0.42 &&
                    r < 0.98
                )
                    v = Math.max(v, 1);
                return v;
            }
            case 'fill': {
                // Loading: dots rise from below round the number; `lid`: the eye is still shut.
                const at = this.gj[k] * this.n + this.gi[k];
                if (this.digits?.has(at)) return 1;
                if (p.lid) {
                    const u = Math.min(1, Math.abs(x) / 0.72),
                        d = Math.abs(y - 0.2 * (1 - u * u));
                    if (Math.abs(x) < 0.74 && d < cell * 0.8) return 1;
                    // Lashes, so that it reads as a shut eye.
                    for (const a of [-0.46, 0, 0.46]) {
                        const low = y - 0.2 * (1 - (a / 0.72) ** 2);
                        if (low > 0 && low < cell * 4.4) {
                            const off = Math.abs(x - a * (1 + low * 0.7));
                            if (off < cell * 0.55) return 1;
                            if (off < cell * 1.6) return 0;
                        }
                    }
                    if (Math.abs(x) < 0.84 && d < cell * 2.2) return 0;
                }
                if (this.moat?.has(at) || this.level <= 0.002) return 0;
                const calm = Math.min(1, 6 * this.level * (1 - this.level));
                const top =
                    1 -
                    2 * this.level +
                    calm *
                        (0.035 * Math.sin(x * 4.2 + t * 1.7) +
                            0.02 * Math.sin(x * 8.3 - t * 1.1));
                const deep = y - top;
                if (deep < 0) return 0;
                return (
                    (deep < cell * 1.4 && this.level < 0.995 ? 0.62 : 0.3) +
                    0.07 * Math.sin(x * 3 + y * 5 - t * 1.4)
                );
            }
            case 'noise': {
                // The machine: a slow interference pattern.
                const s =
                    Math.sin(x * 5.1 + t * 1.3) +
                    Math.sin(y * 4.3 - t * 1.1) +
                    Math.sin((x + y) * 3.7 + t * 0.7);
                return s > 0.9 ? 1 : s > 0.3 ? 0.45 : 0;
            }
            case 'scan': {
                const sy = Math.sin(t * 1.1) * 0.9;
                return Math.max(
                    line(y - sy) * (r < 0.98 ? 1 : 0) * 0.9,
                    line(r - 0.97) * 0.5,
                );
            }
            default:
                return 0;
        }
    }
    // Dots on the outer band, lit clockwise from the top up to frac (0..1).
    ringV(x: number, y: number, r: number, frac: number) {
        if (r < 0.9 || frac <= 0) return 0;
        let a = Math.atan2(x, -y) / TAU;
        if (a < 0) a += 1;
        return a <= frac + 0.001 ? 1 : 0.0;
    }
    animated() {
        return (
            ['eye', 'noise', 'scan', 'lock', 'fill'].includes(this.shape) ||
            (this.shape === 'timer' && this.p.frac < 1 / 6) ||
            (this.shape === 'text' && this.p.breathe)
        );
    }

    tick(dt: number, now: number): boolean {
        const still = RM.matches || this.still;
        const visible = this.c.isConnected && this.c.offsetParent !== null;
        if (!visible) return false;
        this.t = now;
        // Eye: blinks now and then, looks at the pointer (while it moved in the last 4 s) or at what it was told to.
        if (this.shape === 'eye' && !still) {
            this.nextBlink -= dt;
            if (this.nextBlink < 0) {
                this.blinkT = 0;
                this.nextBlink = 3 + Math.random() * 5;
            }
            if (this.blinkT != null) {
                this.blinkT += dt;
                const b = this.blinkT / 0.22;
                this.blink = b < 1 ? Math.abs(1 - 2 * b) : 1;
                if (b >= 1) this.blinkT = null;
            }
            let g: { x: number; y: number } = this.lookAt || {
                x: Math.sin(now * 0.37) * 0.12,
                y: Math.sin(now * 0.23) * 0.05,
            };
            if (this.pointer && performance.now() - this.pointer.at < 4000)
                g = { x: this.pointer.x * 0.42, y: this.pointer.y * 0.3 };
            else if (
                (window as any).__pointer &&
                performance.now() - (window as any).__pointer.at < 4000 &&
                !this.lookAt
            ) {
                const r = this.c.getBoundingClientRect(),
                    dx = (window as any).__pointer.x - (r.left + r.width / 2),
                    dy = (window as any).__pointer.y - (r.top + r.height / 2),
                    d = Math.hypot(dx, dy) || 1;
                const k = Math.min(1, d / (r.width * 1.5));
                g = { x: (dx / d) * k * 0.42, y: (dy / d) * k * 0.3 };
            }
            const e = 1 - Math.exp(-dt / 0.12);
            this.pupil.x += (g.x - this.pupil.x) * e;
            this.pupil.y += (g.y - this.pupil.y) * e;
        } else if (this.shape === 'eye') {
            this.blink = 1;
            this.pupil = this.lookAt ? { ...this.lookAt } : { x: 0, y: 0 };
        }

        // The level follows the percent calmly, also when that comes only every few seconds.
        if (this.shape === 'fill')
            this.level +=
                ((this.p.fill ?? 0) - this.level) *
                (still ? 1 : 1 - Math.exp(-dt / 0.6));
        if (this.wake < 1) this.wake = Math.min(1, this.wake + dt / 0.9);

        const ease = still ? 1 : 1 - Math.exp(-dt / 0.09);
        for (const rp of this.ripples as any[]) rp.age += dt;
        this.ripples = this.ripples.filter((rp: any) => rp.age < 1.3);
        this.flashV = Math.max(0, this.flashV - dt * 2.2);
        this.scatterV +=
            (this.scatterT - this.scatterV) *
            (still ? 1 : 1 - Math.exp(-dt / 0.35));
        const pt =
            this.pointer && performance.now() - this.pointer.at < 1500 && !still
                ? this.pointer
                : null;
        let moving = false;
        for (let k = 0; k < this.cur.length; k++) {
            let v = this.target(k);
            const x = this.xs[k],
                y = this.ys[k];
            for (const rp of this.ripples as any[]) {
                const d = Math.hypot(x - rp.x, y - rp.y) - rp.age * 1.7;
                v +=
                    rp.s *
                    Math.exp(-(d * d) / 0.012) *
                    (1 - rp.age / 1.3) *
                    0.9;
            }
            if (pt) {
                const d2 = (x - pt.x) ** 2 + (y - pt.y) ** 2;
                v += 0.55 * Math.exp(-d2 / 0.025);
            }
            v = Math.min(1, v + this.flashV * 0.9);
            const dv = v - this.cur[k];
            if (Math.abs(dv) > 0.004) moving = true;
            this.cur[k] += dv * ease;
        }
        this.draw();
        const busy =
            !still &&
            (moving ||
                this.ripples.length > 0 ||
                this.flashV > 0 ||
                Math.abs(this.scatterT - this.scatterV) > 0.01 ||
                this.animated() ||
                !!pt ||
                this.shape === 'eye');
        this.dirty = false;
        return busy;
    }
    draw() {
        const { ctx, size } = this,
            h = size / 2,
            R = h - size / (this.n * 1.2),
            cellPx = size / this.n;
        ctx.clearRect(0, 0, size, size);
        const base = new Path2D(),
            lit = new Path2D();
        const sc = this.scatterV;
        const rBase = Math.max(0.55, cellPx * 0.08),
            rMax = cellPx * 0.43;
        for (let k = 0; k < this.cur.length; k++) {
            let x = h + this.xs[k] * R,
                y = h + this.ys[k] * R,
                v = this.cur[k];
            if (sc > 0.001) {
                const s = this.seed[k],
                    a = Math.atan2(this.ys[k], this.xs[k]) + s * 1.4,
                    far = sc * (0.15 + Math.abs(s)) * size * 0.35;
                x += Math.cos(a) * far;
                y += Math.sin(a) * far;
                v *= 1 - sc * 0.55;
            }
            if (v < 0.12) {
                base.moveTo(x + rBase, y);
                base.arc(x, y, rBase, 0, TAU);
            }
            if (v > 0.06) {
                const rr = Math.max(rBase, rMax * Math.sqrt(v));
                lit.moveTo(x + rr, y);
                lit.arc(x, y, rr, 0, TAU);
            }
        }
        ctx.fillStyle = ink.dot;
        ctx.fill(base);
        ctx.fillStyle = this.color || ink.lit;
        ctx.fill(lit);
    }
}
if (typeof window !== 'undefined')
    addEventListener(
        'pointermove',
        (e) => {
            (window as any).__pointer = {
                x: e.clientX,
                y: e.clientY,
                at: performance.now(),
            };
            ticker.wake();
        },
        { passive: true },
    );

export function destroyMatrix(m: Matrix) {
    ticker.remove(m.tick);
    all.delete(m);
    m.ro?.disconnect();
}
