// The table of a game with cards: everything has its place on the screen, worked out from its size, so cards and lines
// always know where a player is and nothing pushes anything. Stage.svelte draws the eye and the seats at these places.
import { CARD_H, CARD_W } from './card';
import type { Card, Place } from './card';
import { clamp } from './dots';
import { Fx } from './fx';
import type { Look } from './look';
import { RM } from './matrix';
import type { Matrix } from './matrix';
import { isUp } from './seats';

export type Player = { id: string; name: string; angle: number; look: Look };
export type Choice = { id: string; why: string | null };

export class Table {
    /** Size of the eye and of the orbs. */
    m = $state(186);
    o = $state(50);
    cx = $state(0);
    cy = $state(0);
    /** The player a card is aimed at, and whose colours the ring has. */
    aimed = $state<{ id: string; by: string } | null>(null);
    /** Who can be picked for the card in hand; null: no choice open. */
    choice = $state.raw<Choice[] | null>(null);

    fx: Fx;
    matrix: Matrix | null = null;
    me = '';
    players: Player[] = [];
    /** The cards lying in front of each player. */
    down: Record<string, Card[]> = {};
    /** The card on the table that is being read, large over the eye. */
    held: Card | null = null;
    private hidden: Record<string, Player> = {};

    constructor(
        public layer: HTMLElement,
        canvas: HTMLCanvasElement,
    ) {
        this.fx = new Fx(canvas);
    }
    get R() {
        return this.m / 2 + 24 + this.o / 2;
    }
    /** How far the ring reaches up and down from the middle of the eye, names included. */
    private reach(m: number, o: number) {
        const R = m / 2 + 24 + o / 2;
        let above = m / 2 + 9;
        let below = m / 2 + 9;

        for (const { angle } of this.players) {
            const y = Math.sin(angle) * R;
            above = Math.max(above, o / 2 - y + (isUp(angle) ? 20 : 3));
            below = Math.max(below, o / 2 + y + (isUp(angle) ? 0 : 21));
        }

        return { above, below };
    }
    private static orb = (m: number) => clamp(m * 0.27, 30, 56);
    /** The least room the ring needs. */
    least(small = 84) {
        const { above, below } = this.reach(small, Table.orb(small));

        return above + below;
    }
    /** Fits the ring between `top` and `bottom`, never larger than `big`; returns where it ends. */
    layout(top: number, bottom: number, big: number, small = 84) {
        const side = innerWidth / 2 - 5;
        let m = big;
        let r = this.reach(m, Table.orb(m));

        while (
            m > small &&
            (r.above + r.below > bottom - top ||
                m / 2 + 24 + Table.orb(m) > side)
        ) {
            m = Math.max(small, m - 2);
            r = this.reach(m, Table.orb(m));
        }

        this.m = m;
        this.o = Table.orb(m);
        this.cx = innerWidth / 2;
        this.cy =
            top +
            r.above +
            Math.max(0, bottom - top - r.above - r.below) * 0.45;

        for (const id in this.down) {
            this.down[id].forEach((c, i) =>
                c.at(c === this.held ? this.large() : this.place(id, i), 400),
            );
        }

        return this.cy + r.below;
    }
    /** A player, also one who has left meanwhile. */
    who(id: string): Player {
        const p = this.players.find((q) => q.id === id);

        if (p) {
            this.hidden[id] = p;
        }

        return (
            p ??
            this.hidden[id] ?? {
                id,
                name: 'Someone',
                angle: -Math.PI / 2,
                look: {
                    seed: 1,
                    colors: ['#9a9a9a', '#6b6b6b', '#c9c9c9'],
                    ink: '#111',
                    ring: '#9a9a9a',
                },
            }
        );
    }
    pos(id: string) {
        const a = this.who(id).angle;

        return {
            x: this.cx + Math.cos(a) * this.R,
            y: this.cy + Math.sin(a) * this.R,
        };
    }
    eye() {
        return { x: this.cx, y: this.cy };
    }
    /** Size of a card that is shown over the eye. */
    get show() {
        return (this.m * 1.16) / 336;
    }
    /** Where the i-th card in front of a player lies: half behind the orb, on the outer side. */
    place(id: string, i: number): Place {
        const p = this.pos(id);
        const crowd = this.players.length > 6;
        const k = this.o / (crowd ? 290 : 250);
        const w = CARD_W * k;
        const mine = id === this.me;
        const side = mine ? (i % 2 ? -1 : 1) : p.x < this.cx - 1 ? -1 : 1;
        const n = mine ? i >> 1 : i;
        const edge = innerWidth / 2 - w * 0.56 - 3;
        const x =
            p.x + side * (this.o / 2 + w * (crowd ? 0.22 : 0.36) + n * w * 0.4);

        return {
            x: innerWidth / 2 + clamp(x - innerWidth / 2, -edge, edge),
            y:
                p.y +
                (mine ? 4 : Math.sin(this.who(id).angle) < 0 ? -8 : 6) +
                n * 3,
            rot: side * (9 + n * 9),
            k,
        };
    }
    /** Lays a card in front of a player. */
    put(id: string, card: Card, ms = 380) {
        const l = (this.down[id] ??= []);

        if (!l.includes(card)) {
            l.push(card);
        }

        const i = l.indexOf(card);
        card.hot(false)
            .z(2 + i)
            .at(this.place(id, i), ms);
    }
    take(card: Card) {
        for (const id in this.down) {
            const l = this.down[id];
            const i = l.indexOf(card);

            if (i < 0) {
                continue;
            }

            l.splice(i, 1);
            l.forEach((c, n) => c.at(this.place(id, n), 300));
        }
    }
    private large(): Place {
        return {
            ...this.eye(),
            rot: 0,
            k: Math.min(this.show * 1.35, (this.cy - 8) / (CARD_H / 2)),
        };
    }
    /** Takes a card from the table to read it; null: back to its place. */
    hold(card: Card | null) {
        const old = this.held;
        this.held = card;

        if (old) {
            for (const id in this.down) {
                const i = this.down[id].indexOf(old);

                if (i >= 0) {
                    old.hot(false)
                        .z(2 + i)
                        .at(this.place(id, i), 260);
                }
            }
        }

        card?.hot(true).z(41).at(this.large(), 280);
    }
    /** The cards of the round go back into the eye. */
    clear() {
        this.held = null;

        for (const id in this.down) {
            for (const c of this.down[id]) {
                c.hot(true).at({ ...this.eye(), k: 0.02 }, 260);
                setTimeout(() => c.remove(), RM.matches ? 0 : 280);
            }
        }

        this.down = {};
        this.fx.clear();
    }
    look(x?: number, y?: number) {
        this.matrix?.gaze(x, y);
    }
    pulse(id?: string, s = 0.8) {
        if (id) {
            this.matrix?.pulseAngle(this.who(id).angle, s);
        } else {
            this.matrix?.pulse(0, 0, s);
        }
    }
    aim(id: string | null, by = this.me) {
        this.aimed = id ? { id, by } : null;
    }
    /** The orb of a player shakes: something has hit them. */
    hit(id: string) {
        if (RM.matches) {
            return;
        }

        const orb = document.querySelector(
            `.stage [data-id="${CSS.escape(id)}"] .orb`,
        );
        orb?.animate(
            [0, -5, 4, -2, 0].map((x) => ({ translate: `${x}px 0` })),
            { duration: 500, easing: 'ease-out' },
        );
    }
    stop() {
        for (const id in this.down) {
            this.down[id].forEach((c) => c.remove());
        }

        this.down = {};
        this.fx.stop();
    }
}
