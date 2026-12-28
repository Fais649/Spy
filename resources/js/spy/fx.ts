// Lines of dots and cards that break: one canvas over the table, awake only while something is on it.
import { clamp, mix } from './dots';
import { RM, TAU } from './matrix';

type Point = { x: number; y: number };
export type Line = { end: () => void };
type LineState = {
    from: () => Point;
    to: () => Point;
    via?: () => Point;
    colors: string[];
    ms: number;
    age: number;
    out: number;
    ending: boolean;
};
type Bit = Point & {
    vx: number;
    vy: number;
    r: number;
    c: string;
    age: number;
    life: number;
};

const ease = (k: number) => 1 - Math.pow(1 - clamp(k), 3);
const rgb = (c: string) =>
    [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
/** A colour of the palette, k = 0 at its first and 1 at its last one. */
const between = (colors: string[], k: number) => {
    const n = colors.length - 1;
    const i = Math.min(n - 1, Math.floor(k * n));
    const a = rgb(colors[i]);
    const b = rgb(colors[i + 1]);

    return `rgb(${a.map((v, q) => Math.round(mix(v, b[q], k * n - i))).join(',')})`;
};

export class Fx {
    private ctx: CanvasRenderingContext2D;
    private lines = new Set<LineState>();
    private bits: Bit[] = [];
    private raf = 0;
    private last = 0;
    private d = 1;

    constructor(private canvas: HTMLCanvasElement) {
        this.ctx = canvas.getContext('2d')!;
        this.size();
    }
    size() {
        this.d = Math.min(devicePixelRatio || 1, 2);
        this.canvas.width = innerWidth * this.d;
        this.canvas.height = innerHeight * this.d;
    }
    private wake() {
        if (this.raf) {
            return;
        }

        this.last = performance.now();
        this.raf = requestAnimationFrame((t) => this.draw(t));
    }
    /** Runs from one place to the other in `ms`, in a bow through `via`, and stays until end(). */
    line(
        l: Pick<LineState, 'from' | 'to' | 'via' | 'colors'> & { ms?: number },
    ): Line {
        const state: LineState = {
            ...l,
            ms: RM.matches ? 1 : (l.ms ?? 240),
            age: 0,
            out: 0,
            ending: false,
        };
        this.lines.add(state);
        this.wake();

        return {
            end: () => {
                state.ending = true;
                this.wake();
            },
        };
    }
    /** A card falls apart into its dots. */
    shatter(
        { x, y, k, rot }: { x: number; y: number; k: number; rot: number },
        colors: string[],
        width: number,
    ) {
        if (RM.matches) {
            return;
        }

        const p = (width * k) / 25.6;
        const c = Math.cos(rot / 57.3);
        const s = Math.sin(rot / 57.3);

        for (let j = 0; j < 35; j += 2) {
            for (let i = 0; i < 25; i += 2) {
                const a = (i - 12) * p;
                const b = (j - 17) * p;
                this.throw(
                    { x: x + a * c - b * s, y: y + a * s + b * c },
                    Math.atan2(a * s + b * c, a * c - b * s) +
                        (Math.random() - 0.5),
                    90 + Math.random() * 240,
                    p * (0.7 + Math.random() * 0.5),
                    between(colors, j / 35),
                    0.45 + Math.random() * 0.4,
                );
            }
        }

        this.wake();
    }
    /** Dots in all directions from one place: somebody has won. */
    burst({ x, y }: Point, colors: string[], n = 130) {
        if (RM.matches) {
            return;
        }

        for (let i = 0; i < n; i++) {
            const a = (i / n) * TAU + Math.random() * 0.2;
            this.throw(
                { x: x + Math.cos(a) * 40, y: y + Math.sin(a) * 40 },
                a,
                160 + Math.random() * 380,
                2 + Math.random() * 3.4,
                between(colors, Math.random()),
                0.8 + Math.random() * 0.8,
            );
        }

        this.wake();
    }
    private throw(
        at: Point,
        a: number,
        v: number,
        r: number,
        c: string,
        life: number,
    ) {
        this.bits.push({
            ...at,
            vx: Math.cos(a) * v,
            vy: Math.sin(a) * v - 60,
            r,
            c,
            age: 0,
            life,
        });
    }
    clear() {
        this.lines.clear();
        this.bits = [];
        this.wake();
    }
    stop() {
        cancelAnimationFrame(this.raf);
        this.raf = 1;
    }
    private draw(t: number) {
        this.raf = 0;
        const { ctx, d } = this;
        const dt = Math.min(t - this.last, 60);
        this.last = t;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        ctx.setTransform(d, 0, 0, d, 0, 0);
        const dot = (x: number, y: number, r: number, c: string) => {
            ctx.fillStyle = c;
            ctx.beginPath();
            ctx.arc(x, y, r, 0, TAU);
            ctx.fill();
        };

        for (const l of this.lines) {
            l.age += dt;

            if (l.ending) {
                l.out += dt / 160;
            }

            if (l.out >= 1) {
                this.lines.delete(l);
                continue;
            }

            const a = l.from();
            const b = l.to();
            const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
            const v = l.via?.() ?? mid;
            const q = { x: 2 * v.x - mid.x, y: 2 * v.y - mid.y };
            const n = Math.max(
                2,
                Math.round(
                    (Math.hypot(v.x - a.x, v.y - a.y) +
                        Math.hypot(b.x - v.x, b.y - v.y)) /
                        9,
                ),
            );
            const head = ease(l.age / l.ms);
            const run = (l.age / 420) % 1;

            for (let i = 0; i <= n; i++) {
                const k = i / n;

                if (k > head || k < l.out) {
                    continue;
                }

                const u = 1 - k;
                const near = 1 - Math.min(1, Math.abs(k - run) * 5);
                dot(
                    u * u * a.x + 2 * u * k * q.x + k * k * b.x,
                    u * u * a.y + 2 * u * k * q.y + k * k * b.y,
                    2.1 + 2.1 * near + (head < 1 && head - k < 0.08 ? 2 : 0),
                    between(l.colors, k),
                );
            }
        }

        this.bits = this.bits.filter((b) => (b.age += dt / 1000) < b.life);

        for (const b of this.bits) {
            b.vy += (520 * dt) / 1000;
            b.x += (b.vx * dt) / 1000;
            b.y += (b.vy * dt) / 1000;
            dot(b.x, b.y, b.r * (1 - (b.age / b.life) ** 2), b.c);
        }

        if (this.lines.size || this.bits.length) {
            this.raf = requestAnimationFrame((q) => this.draw(q));
        }
    }
}
