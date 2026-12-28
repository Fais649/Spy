// The hand: a fan at the bottom edge, always there, over the page and never part of it.
// Touch lifts a card to reading size, sliding goes through the fan, a flick up or a drag onto a player plays it.
// With a mouse: hover, click, drag. With the keyboard: Tab, Enter, then the button or a player.
import { CARD_H, CARD_W } from './card';
import type { Card } from './card';
import type { Place } from './card';
import { clamp } from './dots';
import type { Line } from './fx';
import { RM } from './matrix';
import type { Choice, Table } from './table.svelte';

/** What the server says about a card right now. `verb`: what the button does instead of playing it. */
export type Rule = {
    why: string | null;
    automatic: boolean;
    targets: Choice[] | null;
    verb?: string;
};
type Press = {
    x: number;
    y: number;
    card: Card;
    was: boolean;
    lx: number;
    ly: number;
    t: number;
    vx: number;
    vy: number;
    near?: string | null;
    line?: Line | null;
    targets?: Choice[] | null;
};
type Said = { say?: string; play?: string };

export class Hand {
    cards: Card[] = [];
    up: Card | null = null;
    /** Playing, or waiting for the server: nothing else can be done. */
    busy = false;
    /** How far the hand has sunk: 0 none, 1 out of sight. */
    away = 0;
    /** The highest place a card may reach at reading size. */
    floor = 300;
    /** What the phone keeps for itself at the bottom (home bar). */
    safe = 0;
    private stay = false;
    private left = 0;
    private total = 0;
    private mouse = false;
    private down: Press | null = null;
    private dragging: Card | null = null;
    private frame = 0;
    /** Until then a tap was meant for a button that has just gone. */
    private quiet = 0;
    /** When the last finger went up from a card (time of the event). */
    private lifted = 0;
    private off: (() => void)[] = [];

    constructor(
        private table: Table,
        private energyEl: HTMLElement,
        private act: HTMLElement,
        private on: {
            rule: (card: Card) => Rule;
            /** Resolves to whether the card counts as played. */
            play: (card: Card, target: string | null) => Promise<boolean>;
            /** A card is being read or carried: the page steps back. */
            busy: (up: boolean) => void;
            /** A card has been played, or came back: compare with the server again. */
            settled: () => void;
        },
    ) {
        const listen = <K extends keyof WindowEventMap>(
            type: K,
            f: (e: WindowEventMap[K]) => void,
        ) => {
            addEventListener(type, f, { passive: true });
            this.off.push(() => removeEventListener(type, f));
        };
        listen('pointerdown', (e) => {
            if (
                this.up &&
                !(e.target as HTMLElement).closest?.('.card,.seat,.act')
            ) {
                this.lower();
            }
        });
        listen('pointermove', (e) => this.move(e));
        listen('pointerup', (e) => {
            if (this.down) {
                this.lifted = e.timeStamp;
            }

            this.release();
        });
        listen('pointercancel', () => this.cancel());
        listen('keydown', (e) => e.key === 'Escape' && this.lower());
        // Safari goes back a page when a finger slides in from the side, also over touch-action: none. Not from a card.
        const edge = (e: TouchEvent) => {
            const x = e.touches[0]?.clientX ?? innerWidth / 2;

            if (
                e.cancelable &&
                (x < 32 || x > innerWidth - 32) &&
                (e.target as HTMLElement).closest('.card')
            ) {
                e.preventDefault();
            }
        };
        table.layer.addEventListener('touchstart', edge, { passive: false });
        this.off.push(() =>
            table.layer.removeEventListener('touchstart', edge),
        );
    }
    stop() {
        this.off.forEach((f) => f());
        cancelAnimationFrame(this.frame);
        this.cards.forEach((c) => c.remove());
        this.cards = [];
    }

    // ---------- Places ----------
    /** Where the hand stands: the bottom of the screen, or the home bar. */
    private get bottom() {
        return innerHeight - this.safe;
    }
    private get wide() {
        return innerWidth >= 720;
    }
    /** Size in the fan. */
    private get k() {
        return this.wide ? 0.62 : clamp((innerWidth - 12) / 800, 0.42, 0.52);
    }
    /** How much of the hand shows above the bottom edge. */
    get shows() {
        return CARD_H * this.k * 0.93 + 8;
    }
    /** Where the page must stop. */
    get top() {
        return this.away === 1
            ? this.bottom - 10
            : this.bottom - this.shows - 34 + this.away * this.shows;
    }
    private slot(i: number, n = this.cards.length): Place & { gap: number } {
        const w = CARD_W * this.k;
        const room = Math.min(innerWidth - 10, 640) - w;
        const gap = Math.min(
            this.wide ? w * 0.86 : w * 0.8,
            n > 1 ? room / (n - 1) : 0,
        );
        const o = i - (n - 1) / 2;
        const sunk =
            this.away *
            (this.away === 1 ? this.shows + 40 + this.safe : this.shows);

        return {
            x: innerWidth / 2 + o * gap,
            y:
                this.bottom -
                this.shows +
                (CARD_H * this.k) / 2 +
                o * o * (this.wide ? 4 : 5) +
                sunk,
            rot: o * (this.wide ? 4 : 4.6),
            k: this.k,
            gap,
        };
    }
    /** Reading size, above the hand. */
    private reading(card: Card): Place {
        const bottom = this.bottom - this.shows + 6;
        const k = clamp((bottom - this.floor) / CARD_H, 0.72, 1);
        const s = this.slot(this.cards.indexOf(card));
        const half = (CARD_W * k) / 2 + 10;

        return {
            x: clamp(s.x, half, innerWidth - half),
            y: bottom - (CARD_H * k) / 2,
            rot: 0,
            k,
        };
    }
    layout(ms = 320) {
        const u = this.up ? this.cards.indexOf(this.up) : -1;
        const hover = !this.stay && this.mouse;
        this.cards.forEach((c, i) => {
            if (c === this.dragging) {
                return;
            }

            c.z(10 + i);
            const s = this.slot(i);

            if (c === this.up) {
                c.z(40);
                c.at(
                    hover
                        ? {
                              x: s.x,
                              y: this.bottom - (CARD_H * 0.92) / 2 - 10,
                              rot: 0,
                              k: 0.92,
                          }
                        : this.reading(c),
                    ms * 0.8,
                );

                return;
            }

            if (u >= 0) {
                s.x += Math.sign(i - u) * s.gap * 0.16;
                s.y += hover ? 8 : 22;
            }

            c.at({ x: s.x, y: s.y, rot: s.rot, k: s.k }, ms);
        });

        if (this.up) {
            this.placeAct(this.up);
        }

        const e = this.energyEl.style;
        const sunk =
            this.away * (this.away === 1 ? this.shows + 60 : this.shows);
        e.transform = `translate(-50%,${this.bottom - this.shows - 34 + sunk}px)`;
        e.opacity = this.away === 1 ? '0' : '1';

        for (const c of this.cards) {
            c.el.toggleAttribute('inert', this.away === 1);
        }
    }

    // ---------- Cards and energy ----------
    has(id: number) {
        return this.cards.some((c) => c.data?.id === id);
    }
    /** A card comes into the hand, from a place on the table or from where it is. */
    add(
        card: Card,
        {
            from,
            ms = 420,
            delay = 0,
            at = this.cards.length,
        }: { from?: Place; ms?: number; delay?: number; at?: number } = {},
    ) {
        this.table.layer.append(card.el);
        card.hot(true);
        card.el.tabIndex = 0;
        card.el.onpointerdown = (e) => this.press(e, card);
        // Only a mouse that moves: a card that slides under a resting one stays down.
        card.el.onpointermove = (e) => {
            if (
                e.pointerType === 'mouse' &&
                (e.movementX || e.movementY) &&
                this.up !== card &&
                !this.down &&
                !this.stay &&
                !this.busy &&
                this.away < 1 &&
                this.cards.includes(card)
            ) {
                this.mouse = true;
                this.raise(card);
            }
        };
        card.el.onpointerleave = (e) => {
            if (
                e.pointerType === 'mouse' &&
                !this.down &&
                !this.stay &&
                this.up === card
            ) {
                this.lower();
            }
        };
        card.el.onclick = (e) => {
            if (e.detail !== 0 || !this.cards.includes(card) || this.busy) {
                return;
            }

            this.mouse = false;
            this.raise(card, true);
            this.act.querySelector('button')?.focus();
        };
        this.cards.splice(at, 0, card);

        if (from) {
            card.at(from, 0);
            void card.el.offsetWidth;
        }

        setTimeout(() => {
            if (!this.cards.includes(card)) {
                return;
            }

            this.layout(ms);

            if (card.isDown) {
                setTimeout(() => card.turn(true, 380), 60);
            }
        }, delay);
        this.refresh();
    }
    /** A card leaves the hand; where it goes is up to the caller. */
    drop(card: Card) {
        this.cards = this.cards.filter((c) => c !== card);
        card.el.onpointerdown =
            card.el.onpointermove =
            card.el.onpointerleave =
            card.el.onclick =
                null;

        if (this.dragging === card) {
            this.down?.line?.end();
            this.down = this.dragging = null;
        }

        if (this.up === card) {
            this.lower();
        }

        this.layout();
    }
    /** The server has news about the cards. */
    refresh() {
        for (const c of this.cards) {
            const r = this.on.rule(c);
            c.can(!r.why);
            c.label(
                r.why ? `${r.why}.` : r.automatic ? 'Works by itself.' : '',
            );
        }

        if (this.up && this.stay && !this.down) {
            this.raise(this.up, true);
        }
    }
    energy(left: number, total: number, max: number, slow = 0) {
        while (this.energyEl.children.length < max) {
            const s = document.createElement('span');
            s.append(document.createElement('i'));
            this.energyEl.append(s);
        }

        this.left = left;
        this.total = total;
        [...this.energyEl.children].forEach((s, i) => {
            s.classList.toggle('later', i >= total);
            (s.firstChild as HTMLElement).style.transitionDelay = slow
                ? `${i * slow}ms`
                : '0s';
            s.classList.toggle('on', i < left);
        });
        this.energyEl.setAttribute('aria-label', `Energy: ${left} of ${total}`);
    }
    /** The energy goes into the card, cell by cell. */
    private async pay(card: Card) {
        const n = card.info!.cost;
        const em = (CARD_W * card.pos.k) / 24;
        const from = [...this.energyEl.children]
            .slice(Math.max(0, this.left - n), this.left)
            .map((s) => {
                const r = s.getBoundingClientRect();

                return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
            });
        this.energy(
            Math.max(0, this.left - n),
            this.total,
            this.energyEl.children.length,
        );
        const step = RM.matches ? 0 : 55;
        from.forEach((p, i) =>
            setTimeout(() => {
                const s = document.createElement('span');
                s.className = 'spark';
                this.table.layer.append(s);
                const x = card.pos.x + (-12 + 1.7 + 0.41 + i * 1.24) * em;
                const y = card.pos.y + (-16.8 + 21.6 + 0.95) * em;
                s.animate(
                    [
                        { transform: `translate(${p.x}px,${p.y}px)` },
                        {
                            transform: `translate(${(p.x + x) / 2 + 18}px,${(p.y + y) / 2}px) scale(1.25)`,
                            offset: 0.5,
                        },
                        {
                            transform: `translate(${x}px,${y}px) scale(${(0.82 * em) / 9})`,
                            background: 'var(--card-ink)',
                        },
                    ],
                    {
                        duration: RM.matches ? 1 : 260,
                        easing: 'cubic-bezier(.4,0,.4,1)',
                        // Without it Safari shows the cell for a moment in the corner of the page.
                        fill: 'both',
                    },
                ).onfinish = () => {
                    s.remove();
                    card.fill(i + 1);
                };
            }, i * step),
        );
        await new Promise((r) =>
            setTimeout(r, RM.matches ? 0 : 230 + n * step),
        );
    }

    // ---------- Up and down ----------
    raise(card: Card, stay = false) {
        const was = this.up;
        this.up = card;
        this.stay = stay;
        const r = this.on.rule(card);
        const full = stay || !this.mouse;
        const cost = card.info!.cost;
        this.layout();

        if (was !== card) {
            card.front.pulse(0, 0, 0.7);
        }

        this.energyEl.classList.toggle(
            'wants',
            !r.why && !r.automatic && !r.verb,
        );
        [...this.energyEl.children].forEach((s, i) =>
            s.classList.toggle('next', i >= this.left - cost && i < this.left),
        );
        this.table.choice = full && r.targets && !r.why ? r.targets : null;
        this.said(
            !full
                ? null
                : r.why
                  ? { say: r.why }
                  : r.verb
                    ? { play: r.verb }
                    : r.automatic
                      ? { say: `Works by itself, for ${cost} energy` }
                      : r.targets
                        ? { say: 'Pick a player' }
                        : { play: `Play for ${cost}` },
            card,
        );
        this.on.busy(full);
    }
    lower() {
        if (!this.up && !this.stay) {
            return;
        }

        const card = this.up;
        const keys = this.act.contains(document.activeElement);
        card?.tilt(0, 0);
        this.up = null;
        this.stay = false;
        this.table.choice = null;
        this.table.aim(null);
        this.said(null);

        if (keys && card && this.cards.includes(card)) {
            card.el.focus({ preventScroll: true });
        }

        this.energyEl.classList.remove('wants');
        this.layout();
        this.on.busy(false);
    }
    /** The round moves on: what is open or carried goes back to its place, whole. */
    moveOn() {
        if (this.up || this.down) {
            this.quiet = performance.now() + 350;
            this.cancel();
        }
    }
    /** The button under the open card, or the reason why there is none. */
    private placeAct(card: Card) {
        const el = this.act.firstElementChild as HTMLElement | null;

        if (!el) {
            return;
        }

        const p = this.reading(card);
        const half = Math.min(innerWidth / 2 - 12, el.offsetWidth / 2);
        this.act.style.transform = `translate(calc(-50% + ${clamp(p.x, half + 10, innerWidth - half - 10) - innerWidth / 2}px),${p.y + (CARD_H * p.k) / 2 + 9}px)`;
    }
    private said(what: Said | null, card?: Card) {
        this.act.classList.toggle('on', !!what);

        if (!what || !card) {
            // Gone from the page, not only out of sight: nothing to press, nothing to read out.
            this.act.replaceChildren();

            return;
        }

        const old = this.act.firstElementChild as HTMLElement | null;
        const text = what.play ?? what.say ?? '';
        let el = old;

        // The same words again (the server has only confirmed them): the button stays, and keeps the focus.
        if (
            !old ||
            old.textContent !== text ||
            (old.tagName === 'BUTTON') !== !!what.play
        ) {
            el = document.createElement(what.play ? 'button' : 'span');
            el.className = `pill ${what.play ? 'solid' : 'say'}`;
            el.textContent = text;

            if (what.play) {
                (el as HTMLButtonElement).type = 'button';
            } else {
                el.setAttribute('role', 'status');
            }

            this.act.replaceChildren(el);
        }

        el!.tabIndex = what.play ? 0 : -1;
        // The button comes up under the finger that opens the card: the click of that same tap is not for the button.
        el!.onclick = what.play
            ? (e) => {
                  if (!e.detail || e.timeStamp - this.lifted > 200) {
                      void this.play(card);
                  }
              }
            : null;
        this.placeAct(card);
    }

    // ---------- Fingers ----------
    private press(e: PointerEvent, card: Card) {
        if (
            this.away === 1 ||
            this.busy ||
            performance.now() < this.quiet ||
            !this.cards.includes(card) ||
            e.button
        ) {
            return;
        }

        e.preventDefault();
        (document.activeElement as HTMLElement | null)?.blur?.();
        this.mouse = e.pointerType === 'mouse';
        this.down = {
            x: e.clientX,
            y: e.clientY,
            card,
            was: this.up === card && this.stay,
            lx: e.clientX,
            ly: e.clientY,
            t: e.timeStamp,
            vx: 0,
            vy: 0,
        };

        if (!(this.up === card && (this.stay || this.mouse))) {
            this.raise(card);
        }
    }
    private move(e: PointerEvent) {
        const d = this.down;

        if (!d) {
            return;
        }

        const dt = Math.max(1, e.timeStamp - d.t);
        d.vx = 0.6 * d.vx + 0.4 * ((e.clientX - d.lx) / dt);
        d.vy = 0.6 * d.vy + 0.4 * ((e.clientY - d.ly) / dt);
        d.lx = e.clientX;
        d.ly = e.clientY;
        d.t = e.timeStamp;
        const dx = e.clientX - d.x;
        const dy = e.clientY - d.y;

        if (!this.dragging) {
            if (dy < -20 && Math.abs(dy) > Math.abs(dx) * 0.7) {
                const r = this.on.rule(d.card);

                if (r.why || r.automatic) {
                    d.card.at(
                        {
                            y: this.reading(d.card).y - Math.min(18, -dy * 0.2),
                        },
                        60,
                    );

                    return;
                }

                this.dragging = d.card;
                d.targets = r.targets;
                d.card.z(50);
                this.said(null);
                this.table.choice = r.targets;
                this.on.busy(true);
            } else if (!this.mouse && Math.abs(dx) > 12 && !d.was) {
                let best = d.card;
                let far = 1e9;
                this.cards.forEach((c, i) => {
                    const q = Math.abs(this.slot(i).x - e.clientX);

                    if (q < far) {
                        far = q;
                        best = c;
                    }
                });

                if (best !== this.up) {
                    d.card = best;
                    this.raise(best);
                    navigator.vibrate?.(4);
                }

                return;
            } else {
                return;
            }
        }

        if (!this.frame) {
            this.frame = requestAnimationFrame(() => {
                this.frame = 0;

                if (this.down && this.dragging) {
                    this.drag(this.down);
                }
            });
        }
    }
    private drag(d: Press) {
        const T = this.table;
        const c = this.dragging!;
        const k = d.targets ? 0.42 : 0.6;
        const x = d.lx;
        const y = d.ly - (this.mouse ? 0 : 46);
        T.look(x, y);
        c.tilt(
            d.near ? 0 : clamp(-d.vy * 16, -24, 24),
            d.near ? 0 : clamp(d.vx * 16, -24, 24),
        );
        let near: string | null = null;
        let far = T.o + 26;

        for (const t of d.targets ?? []) {
            if (t.why) {
                continue;
            }

            const q = T.pos(t.id);
            const h = Math.min(
                Math.hypot(q.x - x, q.y - y),
                Math.hypot(q.x - x, q.y - d.ly),
            );

            if (h < far) {
                far = h;
                near = t.id;
            }
        }

        if (near !== (d.near ?? null)) {
            d.near = near;
            T.aim(near);
            d.line?.end();
            d.line = null;

            if (near) {
                const to = near;
                navigator.vibrate?.(8);
                d.line = T.fx.line({
                    from: () => T.pos(T.me),
                    to: () => T.pos(to),
                    via: () => ({
                        x: (T.cx + c.pos.x) / 2,
                        y: (T.cy + c.pos.y) / 2,
                    }),
                    colors: T.who(T.me).look.colors,
                });
            }
        }

        // Over a player it lets go of the finger and leans in beside them, so the ring around them can be seen.
        const q = d.near && T.pos(d.near);

        if (q) {
            c.at(
                {
                    x: q.x + (T.cx - q.x) * 0.62,
                    y: q.y + (T.cy - q.y) * 0.62,
                    k: 0.32,
                    rot: q.x < T.cx ? -7 : 7,
                },
                170,
            );
        } else {
            c.at({ x, y, k, rot: clamp(d.vx * 9, -14, 14) }, 70, 'linear');
        }
    }
    private release() {
        const d = this.down;
        const c = this.dragging;

        if (!d) {
            return;
        }

        this.down = null;
        this.dragging = null;
        d.line?.end();
        this.table.look();

        if (!c) {
            const r = this.on.rule(d.card);

            if (d.was && !r.why && !r.automatic && !r.targets) {
                return void this.play(d.card);
            }

            if (d.was) {
                return this.lower();
            }

            return this.raise(d.card, true);
        }

        c.tilt(0, 0);

        if (d.targets) {
            if (d.near) {
                return void this.play(c, d.near);
            }

            this.table.aim(null);

            return this.raise(c, true);
        }

        if (d.vy < -0.3 || d.ly < d.y - 90) {
            return void this.play(c);
        }

        this.raise(c, true);
    }
    private cancel() {
        this.down?.line?.end();
        this.down = null;
        this.dragging = null;
        this.table.look();
        this.lower();
        this.layout();
    }
    /** A player on the ring was tapped. */
    pick(id: string) {
        const c = this.up;

        if (!c || !this.stay || this.busy) {
            return;
        }

        const r = this.on.rule(c);
        const t = r.targets?.find((q) => q.id === id);

        if (!t || r.why) {
            return;
        }

        if (t.why) {
            const why = t.why[0].toLowerCase() + t.why.slice(1);

            return this.said({ say: `${this.table.who(id).name}: ${why}` }, c);
        }

        this.play(c, id);
    }

    // ---------- Playing ----------
    private async play(card: Card, target: string | null = null) {
        const r = this.on.rule(card);

        if (this.busy || r.why) {
            return this.layout();
        }

        this.busy = true;
        const keys = this.act.contains(document.activeElement);
        const T = this.table;
        const me = T.who(T.me).look;
        const wait = (ms: number) =>
            new Promise((f) => setTimeout(f, RM.matches ? 0 : ms));
        this.up = null;
        this.stay = false;
        this.said(null);
        T.choice = null;
        this.energyEl.classList.remove('wants');
        this.on.busy(false);
        const i = this.cards.indexOf(card);
        this.cards = this.cards.filter((c) => c !== card);
        this.layout();
        const back = () => {
            this.cards.splice(i, 0, card);
            T.aim(null);
            this.layout();
            this.busy = false;
            this.refresh();
            this.on.settled();
        };

        if (r.verb) {
            // Put away: down and out of sight.
            card.z(52).at({ y: innerHeight + 260 }, 300);

            if (!(await this.on.play(card, null))) {
                return back();
            }

            setTimeout(() => card.remove(), 320);
            this.busy = false;

            return this.on.settled();
        }

        T.aim(target);
        card.z(52).at({ ...T.eye(), rot: 0, k: T.show }, 260);
        const yes = await this.on.play(card, target);

        if (!yes) {
            return back();
        }

        await wait(120);
        const paid = this.pay(card);
        await wait(180);
        card.own(me);
        await paid;
        let line: Line | undefined;

        if (target) {
            line = T.fx.line({
                from: () => T.pos(T.me),
                via: () => T.eye(),
                to: () => T.pos(target),
                colors: me.colors,
                ms: 220,
            });
            await wait(230);
            T.hit(target);
        }

        card.turn(false, 340);
        await wait(target ? 260 : 160);
        this.unhand(card);
        T.put(T.me, card);

        if (keys) {
            card.el.focus({ preventScroll: true });
        }

        line?.end();
        T.pulse();
        setTimeout(() => T.aim(null), RM.matches ? 0 : 500);
        this.busy = false;
        this.refresh();
        this.on.settled();
    }
    private unhand(card: Card) {
        card.el.onpointerdown =
            card.el.onpointermove =
            card.el.onpointerleave =
            card.el.onclick =
                null;
    }
}
