// The show of the round: every played card goes to the eye, opens, and does what it does to the answers below.
// All together under 6 seconds; skip() jumps to the end. It only shows what the server's result says (CardResult).
import type { RoundResult } from '@/services/api';
import { orbElement } from './blobs';
import { CARD_W, Card, infoOf } from './card';
import type { CardKey, CardResult, CardRules, PlayedCard } from './cards';
import { Dots, clamp } from './dots';
import type { Line } from './fx';
import { RM } from './matrix';
import type { Table } from './table.svelte';

const ORDER: CardKey[] = [
    'peek',
    'gag',
    'disguise',
    'swap',
    'frame',
    'second',
    'double',
    'pickpocket',
];
const TOTAL = 5500;

/** A played card, and the Mirror and Shield it met. */
export type Beat = { play: PlayedCard; met: PlayedCard[] };
type Part = string | { p: string | null; after?: string };

/** One beat for each card, in the order they act. A Shield or Mirror belongs to the card it met. */
export function beatsOf(r: CardResult): Beat[] {
    const beats: Beat[] = [];
    const on = (id: number) =>
        r.plays
            .filter((d) => d.against === id)
            .sort((a, b) => a.card.localeCompare(b.card)); // Mirror before Shield

    for (const key of ORDER) {
        for (const play of r.plays) {
            if (play.card === key) {
                beats.push({ play, met: on(play.id) });
            }
        }
    }

    // Played by hand beforehand and never needed (only if the server lets Shield and Mirror be played).
    for (const play of r.plays) {
        if (!ORDER.includes(play.card) && play.against === null) {
            beats.push({ play, met: [] });
        }
    }

    return beats;
}

/** One sentence: who did what to whom. Players are drawn with their orb. */
function sentence(
    { play: p, met }: Beat,
    r: CardResult,
    rules: CardRules,
    me: string,
): Part[] {
    const a = { p: p.by };
    const b = { p: p.target };
    const own = (id: string | null): Part =>
        id === me ? 'your' : { p: id, after: "'s" };
    const name = rules.names[p.card];
    const wall = met.find((d) => d.card === 'shield');
    const glass = met.find((d) => d.card === 'mirror');

    if (glass && wall) {
        return [
            own(glass.by),
            `${rules.names.mirror} sent`,
            name,
            'back,',
            own(p.by),
            `${rules.names.shield} stopped it.`,
        ];
    }

    if (wall) {
        return [
            own(wall.by),
            `${rules.names.shield} broke`,
            own(p.by),
            `${name}.`,
        ];
    }

    if (p.status === 'nothing') {
        const why = (p.reason ?? 'no effect').replace(/\.?$/, '.');

        return [
            own(p.by),
            name,
            'did nothing:',
            why[0].toLowerCase() + why.slice(1),
        ];
    }

    if (glass) {
        return [
            own(glass.by),
            `${rules.names.mirror} turned`,
            own(p.by),
            name,
            'around.',
        ];
    }

    switch (p.card) {
        case 'peek':
            return [a, 'peeked at', own(p.target), 'answer.'];
        case 'gag':
            return r.disguised.includes(p.target ?? '')
                ? [a, 'gagged', b, `but the ${rules.names.disguise} held.`]
                : [a, 'gagged', { ...b, after: '.' }];
        case 'disguise':
            return [a, 'answered as the AI, word for word.'];
        case 'swap':
            return [a, 'and', b, 'have changed names.'];
        case 'frame':
            return [a, 'takes the votes on', own(p.target), 'answer.'];
        case 'second':
            return [
                a,
                'saw the votes and',
                p.changed ? 'changed' : 'kept',
                p.by === me ? 'your own.' : 'their own.',
            ];
        case 'double':
            return [a, `played ${name}.`];
        case 'pickpocket':
            return [a, 'took a card from', { ...b, after: '.' }];
        default:
            return [a, `played ${name}.`, 'Nobody came.'];
    }
}

export class Reveal {
    beats: Beat[];
    over = false;
    /** The card of each play. */
    cards = new Map<number, Card>();
    /** Whose name is on which row right now. */
    private row: Record<string, HTMLElement> = {};
    private patterns: Dots[] = [];
    private timers: { t: ReturnType<typeof setTimeout>; go: () => void }[] = [];
    private t0 = 0;
    private due = 0;
    private r: CardResult;

    constructor(
        private T: Table,
        private result: RoundResult,
        private rules: CardRules,
        /** The list of answers, and where the sentence goes. */
        private list: HTMLElement,
        private told: HTMLElement,
    ) {
        this.r = result.cards!;
        this.beats = beatsOf(this.r);
        this.gatherCards();
        this.drawAnswers();
    }

    // ---------- Time ----------
    private wait(ms: number) {
        if (this.over) {
            return Promise.resolve();
        }

        return new Promise<void>((go) =>
            this.timers.push({ go, t: setTimeout(go, ms) }),
        );
    }
    /** The next beat of the show, counted from its start: a slow phone shows fewer pictures, never a longer show. */
    private beat(ms: number) {
        this.due += ms;

        return this.wait(Math.max(0, this.t0 + this.due - performance.now()));
    }
    private ms(n: number) {
        return this.over ? 0 : n;
    }
    skip() {
        if (this.over) {
            return;
        }

        this.over = true;
        document.documentElement.classList.add('fast');
        this.timers.forEach((w) => {
            clearTimeout(w.t);
            w.go();
        });
        this.T.fx.clear();
    }
    /** Stops what moves in the list. */
    stop() {
        this.skip();
        this.patterns.forEach((d) => d.stop());
        document.documentElement.classList.remove('fast');
    }

    // ---------- The cards on the table ----------
    /** The cards that lie face down become the ones of the result; what never lay there comes out of its player. */
    private gatherCards() {
        const T = this.T;
        const free: Record<string, Card[]> = {};

        for (const id in T.down) {
            free[id] = [...T.down[id]];
        }

        const mine = (p: PlayedCard) =>
            free[p.by]?.find((c) => c.playId === p.id);

        for (const p of this.r.plays) {
            let card =
                mine(p) ??
                (p.automatic
                    ? undefined
                    : free[p.by]?.find((c) => c.playId === null));

            if (card) {
                free[p.by].splice(free[p.by].indexOf(card), 1);
            } else {
                card = new Card(null, null, { down: true });
                T.layer.append(card.el);
                card.at({ ...T.pos(p.by), rot: 0, k: 0.02 }, 0);

                if (!p.automatic) {
                    T.put(p.by, card);
                }
            }

            card.become(p.card, infoOf(this.rules, p.card));
            card.playId = p.id;

            if (!card.owner) {
                card.own(T.who(p.by).look);
            }

            card.fill(99);
            card.el.tabIndex = -1;
            this.cards.set(p.id, card);
        }

        for (const id in free) {
            for (const c of free[id]) {
                T.take(c);
                c.remove();
            }
        }
    }
    /** Everything lies face down again, for another look. */
    rewind() {
        for (const p of this.r.plays) {
            const c = this.cards.get(p.id)!;
            c.el.classList.remove('gone');
            c.front.live(false);
            c.turn(false, 200);

            if (p.automatic) {
                this.T.take(c);
                c.at({ ...this.T.pos(p.by), rot: 0, k: 0.02 }, 250);
            } else {
                this.T.put(p.by, c, 250);
            }
        }

        this.patterns.forEach((d) => d.stop());
        this.patterns = [];
        this.over = false;
        this.timers = [];
        this.drawAnswers();
    }

    // ---------- The answers ----------
    private el(tag: string, cls: string, text = '') {
        const e = document.createElement(tag);
        e.className = cls;
        e.textContent = text;

        return e;
    }
    private nameOf(id: string) {
        return id === this.T.me ? 'You' : this.T.who(id).name;
    }
    private drawAnswers() {
        const T = this.T;
        this.row = {};
        const first = new Map(
            this.r.plays
                .filter((p) => p.card === 'second' && p.from != null)
                .map((p) => [p.by, p.from]),
        );
        this.list.replaceChildren(
            ...this.result.answers.map((a, i) => {
                const slot = a.slot ?? i;
                const ai = a.author_id === 'AI';
                const li = this.el('li', 'ans');
                this.row[a.author_id] = li;
                const who = this.el('span', 'who');

                if (ai) {
                    const orb = this.el('span', 'orb ai');
                    const body = this.el('span', 'body');
                    body.append(this.pattern('var(--ink)'));
                    orb.append(body);
                    who.append(orb);
                } else {
                    who.append(orbElement(T.who(a.author_id).look));
                }

                const votes = this.el('span', 'votes');

                for (const g of this.result.guesses) {
                    const at =
                        first.get(g.voter_id) ??
                        g.slot ??
                        this.result.answers.findIndex(
                            (x) => x.id === g.answer_id,
                        );

                    if (at === slot) {
                        votes.append(this.vote(g.voter_id));
                    }
                }

                li.append(
                    this.el('span', 'aim'),
                    who,
                    this.el(
                        'b',
                        'by',
                        ai ? 'The AI' : this.nameOf(a.author_id),
                    ),
                    this.el('span', 'said', a.text),
                    votes,
                );

                return li;
            }),
        );
    }
    private vote(id: string) {
        const o = orbElement(this.T.who(id).look);
        o.dataset.voter = id;
        o.setAttribute('role', 'img');
        o.setAttribute('aria-label', `${this.nameOf(id)} picked this`);
        o.append(document.createElement('b'));

        return o;
    }
    private rowOf(id: string | null): HTMLElement | undefined {
        const li = id === null ? undefined : this.row[id];

        if (li && this.list.scrollHeight > this.list.clientHeight + 4) {
            li.scrollIntoView({
                block: 'nearest',
                behavior: this.over || RM.matches ? 'auto' : 'smooth',
            });
        }

        return li;
    }
    /** The row of the answer in a slot, wherever it is now. */
    private rowAt(slot: number | null | undefined) {
        return slot == null
            ? undefined
            : (this.list.children[slot] as HTMLElement | undefined);
    }
    private voteOf(id: string) {
        return this.list.querySelector<HTMLElement>(
            `[data-voter="${CSS.escape(id)}"]`,
        );
    }
    private kick(el: HTMLElement | undefined, cls: string) {
        if (!el) {
            return;
        }

        el.classList.remove(cls);
        void el.offsetWidth;
        el.classList.add(cls);
    }
    private tag(id: string, text: string, by: string) {
        const li = this.rowOf(id);

        if (!li) {
            return;
        }

        const look = this.T.who(by).look;
        const t = this.el('span', 'tag', text);
        t.style.cssText = `--by:${look.ring};--by-ink:${look.ink}`;
        li.insertBefore(t, li.querySelector('.votes'));
    }
    private ring(id: string, by: string, on = true) {
        const li = this.rowOf(id);
        li?.style.setProperty('--by', this.T.who(by).look.ring);
        li?.classList.toggle('aimed', on);
    }
    /** Moves an element to where another place is, in a bow; the caller then puts it there for good. */
    private async fly(
        el: HTMLElement,
        to: { x: number; y: number },
        { bow = 40, ms = 420 } = {},
    ) {
        if (this.over || RM.matches) {
            return;
        }

        const a = el.getBoundingClientRect();
        const dx = to.x - a.x;
        const dy = to.y - a.y;
        const an = el.animate(
            [
                { transform: 'none' },
                {
                    transform: `translate(${dx / 2 + bow}px,${dy / 2}px) scale(1.25)`,
                    offset: 0.5,
                },
                { transform: `translate(${dx}px,${dy}px)` },
            ],
            { duration: ms, easing: 'cubic-bezier(.45,0,.3,1)' },
        );
        el.style.zIndex = '5';
        await Promise.race([an.finished.catch(() => 0), this.wait(ms)]);
        an.cancel();
        el.style.zIndex = '';
    }
    /** The AI's pattern in small. */
    private pattern(ink: string) {
        const canvas = document.createElement('canvas');
        const d = new Dots(canvas, {
            picture: 'noise',
            round: true,
            cols: 9,
            fade: 0,
        });
        d.size(32);
        const colour = ink.startsWith('var')
            ? getComputedStyle(document.documentElement)
                  .getPropertyValue(ink.slice(4, -1))
                  .trim()
            : ink;
        d.paint(colour, 'transparent');
        d.live(true);
        this.patterns.push(d);

        return canvas;
    }

    // ---------- What each card does to the answers ----------
    private async effect({ play: p, met }: Beat, u: number) {
        const T = this.T;
        const r = this.r;
        const back = met.some((d) => d.card === 'mirror');
        const by = back ? p.target! : p.by;
        const on = back ? p.by : p.target;

        if (p.status === 'nothing') {
            return;
        }

        switch (p.card) {
            case 'peek':
                this.ring(on!, by);
                this.kick(this.rowOf(on), 'read');
                await this.wait(u * 0.5);
                this.ring(on!, by, false);
                break;
            case 'gag':
                this.kick(this.rowOf(on), 'squeeze');

                if (!r.disguised.includes(on!)) {
                    this.tag(on!, this.rules.names.gag, by);
                }

                break;
            case 'disguise': {
                // Two answers melt into one look, and nobody can tell them apart any more.
                const a = this.rowOf(by);
                const b = this.row.AI;

                if (!a || !b) {
                    break;
                }

                const mid =
                    (b.getBoundingClientRect().y -
                        a.getBoundingClientRect().y) /
                    2;

                if (!this.over) {
                    for (const [el, d] of [
                        [a, mid],
                        [b, -mid],
                    ] as const) {
                        el.classList.add('melt');
                        el.style.zIndex = el === b ? '5' : '4';
                        el.style.transform = `translateY(${d}px)`;
                    }

                    b.classList.add('over');
                }

                await this.wait(u * 0.42);
                const worn = this.el('span', 'worn');
                worn.append(this.pattern(T.who(by).look.ink));
                a.querySelector('.who')!.append(worn);

                for (const el of [a, b]) {
                    el.classList.remove('melt', 'over');
                    el.style.transform = '';
                }

                this.tag(by, this.rules.names.disguise, by);
                await this.wait(u * 0.1);
                a.style.zIndex = b.style.zIndex = '';
                break;
            }
            case 'swap': {
                const a = this.rowOf(by);
                const b = this.rowOf(on);

                if (!a || !b) {
                    break;
                }

                const parts = (li: HTMLElement) =>
                    ['.who', '.by'].map((s) =>
                        li.querySelector<HTMLElement>(s)!,
                    );
                const pa = parts(a);
                const pb = parts(b);
                a.style.zIndex = b.style.zIndex = '4';
                await Promise.all(
                    [0, 1].flatMap((i) => [
                        this.fly(pa[i], pb[i].getBoundingClientRect(), {
                            bow: 34,
                            ms: u * 0.55,
                        }),
                        this.fly(pb[i], pa[i].getBoundingClientRect(), {
                            bow: -26,
                            ms: u * 0.55,
                        }),
                    ]),
                );
                a.style.zIndex = b.style.zIndex = '';
                a.querySelector('.aim')!.after(...pb);
                b.querySelector('.aim')!.after(...pa);
                [this.row[by], this.row[on!]] = [b, a];
                break;
            }
            case 'frame':
                this.ring(on!, by);
                this.tag(
                    on!,
                    `for ${by === T.me ? 'you' : T.who(by).name}`,
                    by,
                );
                break;
            case 'second': {
                const g = this.result.guesses.find((q) => q.voter_id === p.by);
                const o = this.voteOf(p.by);
                const li = this.rowAt(
                    g?.slot ??
                        this.result.answers.findIndex(
                            (x) => x.id === g?.answer_id,
                        ),
                );
                const from = o?.closest<HTMLElement>('.ans');

                if (!o || !li || !from) {
                    break;
                }

                if (from === li) {
                    this.kick(o, 'twice');
                    await this.wait(u * 0.3);
                    o.classList.remove('twice');
                    break;
                }

                const votes = li.querySelector('.votes')!;
                const box = votes.getBoundingClientRect();
                from.style.zIndex = '4';
                await this.fly(
                    o,
                    { x: box.right - 20, y: box.y },
                    { bow: 26, ms: u * 0.5 },
                );
                from.style.zIndex = '';
                votes.append(o);
                break;
            }
            case 'double': {
                const o = this.voteOf(p.by);
                // In Disguise a right guess gives nothing, also with this card: a 0 says so.
                const points = (r.reasons[p.by] ?? []).find(
                    (q) =>
                        q.kind.startsWith('double') || q.kind === 'disguised',
                )?.points;

                if (!o || points === undefined) {
                    break;
                }

                const n = o.lastChild as HTMLElement;
                n.textContent =
                    points > 0
                        ? `+${points}`
                        : points < 0
                          ? `−${-points}`
                          : '0';
                n.style.color = T.who(p.by).look.ink;
                o.classList.add('twice');
                break;
            }
            case 'pickpocket': {
                if (this.over) {
                    break;
                }

                const c = new Card(null, null, { down: true, tag: 'span' });
                const a = T.pos(on!);
                const b = T.pos(by);
                const k = T.o / 250;
                c.own(T.who(on!).look);
                T.layer.append(c.el);
                c.z(30).at({ ...a, rot: -8, k: k * 0.4 }, 0);
                void c.el.offsetWidth;
                T.hit(on!);
                c.at(
                    {
                        x: (a.x + b.x) / 2,
                        y: (a.y + b.y) / 2 - 24,
                        rot: 10,
                        k: k * 1.5,
                    },
                    u * 0.26,
                    'ease-in',
                );
                await this.wait(u * 0.26);
                c.at({ ...b, rot: 0, k: k * 0.3 }, u * 0.24, 'ease-out');
                await this.wait(u * 0.24);
                c.remove();
                break;
            }
        }
    }

    /** Votes gather in the middle of the list and fly to the answers: a round in which nobody played a card. */
    private async votesIn() {
        const votes = [
            ...this.list.querySelectorAll<HTMLElement>('[data-voter]'),
        ];

        if (this.over || RM.matches || !votes.length) {
            return;
        }

        const box = this.list.getBoundingClientRect();
        const n = votes.length;
        votes.forEach((o, i) => {
            const r = o.getBoundingClientRect();
            const x = box.x + box.width / 2 + (i - (n - 1) / 2) * 26 - r.x - 10;
            const y = box.y + box.height / 2 - r.y - 10;
            const li = o.closest<HTMLElement>('.ans')!;
            li.style.zIndex = '4';
            const start = `translate(${x}px,${y}px) scale(1.6)`;
            o.animate(
                [
                    { transform: start, opacity: 0 },
                    { transform: start, opacity: 1, offset: 0.25 },
                    { transform: start, opacity: 1, offset: 0.45 },
                    { transform: 'none', opacity: 1 },
                ],
                {
                    duration: 1100 + i * 130,
                    easing: 'cubic-bezier(.45,0,.3,1)',
                },
            ).onfinish = () => (li.style.zIndex = '');
        });
        await this.wait(1150 + n * 130);
    }

    // ---------- The show ----------
    async run() {
        const T = this.T;
        const u = clamp(
            (TOTAL - 420) /
                (this.beats.reduce(
                    (n, s) => n + 1.26 + s.met.length * 0.45,
                    0,
                ) || 1),
            380,
            1100,
        );
        this.t0 = performance.now();
        this.due = 0;

        if (!this.beats.length) {
            await this.votesIn();
        } else {
            await this.beat(300);
        }

        for (const s of this.beats) {
            const p = s.play;
            const card = this.cards.get(p.id)!;
            const from = T.who(p.by).look;
            const target = p.target;
            // To the eye, which looks where it comes from; it opens on the way.
            const at = T.pos(p.by);
            T.look(at.x, at.y);
            card.hot(true)
                .z(30)
                .at({ ...T.eye(), rot: 0, k: T.show }, this.ms(u * 0.26));
            card.turn(true, this.ms(u * 0.36) || 1);
            await this.beat(u * 0.2);
            this.tell(s);
            await this.beat(u * 0.13);
            let line: Line | undefined;

            if (target && !this.over) {
                line = T.fx.line({
                    from: () => T.pos(p.by),
                    via: () => T.eye(),
                    to: () => T.pos(target),
                    colors: from.colors,
                    ms: u * 0.2,
                });
                T.aim(target, p.by);
                const q = T.pos(target);
                T.look(q.x, q.y);

                if (target === T.me) {
                    navigator.vibrate?.(30);
                }
            }

            await this.beat(u * 0.2);
            let broken = false;

            for (const d of s.met) {
                // Shield or Mirror comes out of the hand of the one who was meant.
                const q = T.pos(d.by);
                const dc = this.cards.get(d.id)!;
                dc.hot(true)
                    .z(34)
                    .at(
                        {
                            x: (T.cx + q.x) / 2,
                            y: (T.cy + q.y) / 2,
                            rot: 0,
                            k: T.show * 0.72,
                        },
                        this.ms(u * 0.16),
                    );
                dc.turn(true, this.ms(u * 0.24) || 1);
                await this.beat(u * 0.26);

                if (!this.over) {
                    T.hit(d.by);
                }

                line?.end();
                line = undefined;

                if (d.card === 'shield') {
                    if (!this.over) {
                        T.fx.shatter(card.pos, from.colors, CARD_W);
                    }

                    card.el.classList.add('gone');
                    broken = true;
                    T.pulse();
                } else if (!this.over) {
                    line = T.fx.line({
                        from: () => T.pos(d.by),
                        via: () => T.eye(),
                        to: () => T.pos(p.by),
                        colors: T.who(d.by).look.colors,
                        ms: u * 0.2,
                    });
                    T.aim(p.by, d.by);
                }

                await this.beat(u * 0.19);
                T.put(d.by, dc, this.ms(300));
            }

            if (!broken) {
                if (target && !s.met.length && !this.over) {
                    T.hit(target);
                }

                const done = this.effect(s, u);
                await this.beat(u * 0.55);
                await done;
            }

            await this.beat(u * (broken ? 0.3 : 0.1));
            line?.end();
            T.aim(null);

            if (!broken) {
                T.put(p.by, card, this.ms(u * 0.34));
            }

            await this.beat(u * 0.08);
        }

        await this.beat(120);
        T.look();
        T.fx.clear();
        this.over = true;
        this.took = performance.now() - this.t0;

        for (const c of this.cards.values()) {
            c.el.tabIndex = 0;
        }

        setTimeout(() => document.documentElement.classList.remove('fast'), 60);
    }
    /** How long the show took (for the checks). */
    took = 0;

    /** Writes what happened in this beat. */
    tell(s: Beat) {
        const T = this.T;
        this.told.replaceChildren(
            ...sentence(s, this.r, this.rules, T.me).map((q, i) => {
                const e = document.createElement('span');

                if (typeof q === 'string') {
                    e.textContent = i ? q : q[0].toUpperCase() + q.slice(1);
                } else {
                    const id = q.p ?? '';
                    const you = id === T.me;
                    e.append(
                        orbElement(T.who(id).look),
                        (you ? (i ? 'you' : 'You') : T.who(id).name) +
                            (q.after ?? ''),
                    );
                }

                return e;
            }),
        );
    }
    /** The beat a card on the table belongs to. */
    beatOf(card: Card) {
        return this.beats.find((s) =>
            [s.play, ...s.met].some((d) => this.cards.get(d.id) === card),
        );
    }
}
