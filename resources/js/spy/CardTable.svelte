<script lang="ts" module>
    /** A Swap waits for a yes: this is the answer that was looked at. */
    export type Asking = {
        target: string;
        text: string | null;
        answer: (yes: boolean) => void;
    };
    /** One of my cards on the table, turned up for me to see. */
    export type Opened = {
        name: string;
        target: string | null;
        back: (() => void) | null;
        close: () => void;
    };
</script>

<script lang="ts">
    // The cards of a round: my hand, the energy, and everything that lies on the table. It follows game.cards (what the
    // server tells only me), moves the cards there, and works out where the eye, the ring and the panel stand.
    // Nothing here decides a rule: what can be played, and on whom, comes with each card.
    import { onDestroy, onMount, untrack } from 'svelte';
    import { game } from '@/stores/GameStore.svelte';
    import { CARD_H, CARD_W, Card, infoOf } from './card';
    import type { CardKey, CardRules } from './cards';
    import { Hand } from './hand';
    import type { Rule } from './hand';
    import type { Matrix } from './matrix';
    import { Table } from './table.svelte';
    import type { Player } from './table.svelte';

    let {
        rules,
        players,
        panel,
        matrix,
        table = $bindable(null),
        hand = $bindable(null),
        asking = $bindable(null),
        opened = $bindable(null),
        up = $bindable(false),
    }: {
        rules: CardRules;
        players: Player[];
        /** What stands under the eye. */
        panel: HTMLElement | undefined;
        matrix: Matrix | null;
        table?: Table | null;
        hand?: Hand | null;
        asking?: Asking | null;
        opened?: Opened | null;
        /** A card is being read or carried. */
        up?: boolean;
    } = $props();

    let layer: HTMLElement;
    let canvas: HTMLCanvasElement;
    let energyEl: HTMLElement;
    let act: HTMLElement;
    /** The two drawn cards of the last place, until one is chosen. */
    let two: Card[] = [];
    let round: number | null = null;
    let before: string = game.phase;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const me = $derived(game.localPlayer.id);
    const T = () => table!;
    const H = () => hand!;
    const make = (key: CardKey, down = true) =>
        new Card(key, infoOf(rules, key), { down });
    const mine = () => T().down[me] ?? [];

    // ---------- What can be done with a card ----------
    function rule(card: Card): Rule {
        const c = game.cards;
        const d = card.data;

        if (c?.draw?.choose === 'drop') {
            return {
                why: null,
                automatic: false,
                targets: null,
                verb: 'Put this one away',
            };
        }

        if (!c || !d) {
            return {
                why: 'Wait for the next question',
                automatic: false,
                targets: null,
            };
        }

        if (game.timeUp) {
            return { why: 'Time is up', automatic: false, targets: null };
        }

        return { why: d.why, automatic: d.automatic, targets: d.targets };
    }
    async function play(card: Card, target: string | null): Promise<boolean> {
        const id = card.data?.id;

        if (id === undefined) {
            return false;
        }

        if (game.cards?.draw?.choose === 'drop') {
            return game.chooseCard(id);
        }

        if (card.key === 'swap' && rules.swap_preview && target) {
            const seen = () =>
                game.cards?.hand.find((h) => h.id === id)?.look ?? null;

            if (seen()?.target !== target) {
                if (!(await game.lookForSwap(id, target))) {
                    return false;
                }
            }

            const yes = await new Promise<boolean>((answer) => {
                asking = { target, text: seen()?.text ?? null, answer };
            });
            asking = null;

            if (!yes) {
                return false;
            }
        }

        return game.playCard(id, target ?? undefined);
    }

    // ---------- Following the server ----------
    function sync() {
        const c = game.cards;

        if (!table || !hand || hand.busy) {
            return;
        }

        if (game.phase === 'ROUND_RESULT' || game.phase === 'GAME_OVER') {
            return;
        }

        if (!c) {
            if (game.phase === 'QUESTION' || c === null) {
                close();
                table.clear();
                two.forEach((q) => q.remove());
                two = [];
            }

            // Not in this round: no cards of mine on the table.
            if (c === null) {
                for (const card of [...hand.cards]) {
                    away(card);
                }
            }

            hand.refresh();

            return layout();
        }

        const fresh = round !== c.round;

        if (fresh) {
            round = c.round;
            hand.energy(0, c.energy.total, c.energy.max);
            void energyEl.offsetWidth;
            table.pulse(undefined, 1);
        }

        hand.energy(
            c.energy.left,
            c.energy.total,
            c.energy.max,
            fresh ? 60 : 0,
        );
        const news = (kind: 'took' | 'lost', key: CardKey) =>
            fresh
                ? c.news.find((n) => n.kind === kind && n.card === key)
                : undefined;
        const drop = c.draw?.choose === 'drop' ? c.draw.cards : [];
        const keep = c.draw?.choose === 'keep' ? c.draw.cards : [];
        const wanted = [
            ...c.hand,
            ...drop.map((d) => ({
                ...d,
                why: null,
                automatic: false,
                targets: null,
                look: null,
            })),
        ];

        // What left the hand: worked by itself, was taken, or is gone.
        for (const card of [...hand.cards]) {
            if (wanted.some((w) => w.id === card.data?.id)) {
                continue;
            }

            const worked = c.played.find(
                (p) =>
                    p.automatic &&
                    p.card === card.key &&
                    !mine().some((q) => q.playId === p.id),
            );
            const lost = card.key ? news('lost', card.key) : undefined;

            if (worked) {
                hand.drop(card);
                card.playId = worked.id;
                card.own(table.who(me).look).fill(99);
                card.turn(false, 340);
                lie(card);
                navigator.vibrate?.(30);
                table.hit(me);
            } else if (lost) {
                const thief = lost.player;
                hand.drop(card);
                card.turn(false, 240);
                card.z(54).at({ ...table.pos(thief), rot: 8, k: 0.04 }, 520);
                setTimeout(() => {
                    table?.hit(thief);
                    card.remove();
                }, 540);
            } else {
                away(card);
            }
        }

        // What came into it: drawn, taken from somebody, or taken back from the table.
        let n = 0;
        wanted.forEach((w, i) => {
            const old = hand!.cards.find((q) => q.data?.id === w.id);

            if (old) {
                return void (old.data = w);
            }

            const back = mine().find((q) => q.data?.id === w.id);
            const chosen = two.find((q) => q.data?.id === w.id);
            const took = news('took', w.card);
            const card = back ?? chosen ?? make(w.card);
            card.data = w;

            if (back) {
                T().take(back);
                back.playId = null;
                back.own(null).fill(0);
                back.turn(true, 340);
            }

            two = two.filter((q) => q !== card);
            H().add(card, {
                at: i,
                delay: back || chosen ? 0 : 60 + n++ * 80,
                ms: 440,
                from:
                    back || chosen
                        ? undefined
                        : {
                              ...(took ? T().pos(took.player) : T().eye()),
                              rot: 0,
                              k: 0.06,
                          },
            });
        });

        // Last place: two cards to choose from.
        for (const card of two) {
            if (!keep.some((k) => k.id === card.data?.id)) {
                card.turn(false, 200);
                card.at({ ...table.eye(), k: 0.04 }, 320);
                setTimeout(() => card.remove(), 330);
            }
        }

        two = two.filter((q) => keep.some((k) => k.id === q.data?.id));

        if (keep.length && !two.length) {
            two = keep.map((k) => {
                const card = make(k.card);
                card.data = {
                    ...k,
                    why: null,
                    automatic: false,
                    targets: null,
                    look: null,
                };
                // eslint-disable-next-line svelte/no-dom-manipulating -- the cards are moved by card.ts, Svelte renders nothing in here
                layer.append(card.el);
                card.hot(true)
                    .z(45)
                    .at({ ...T().eye(), rot: 0, k: 0.06 }, 0);
                void card.el.offsetWidth;
                card.can(true);
                card.el.onclick = () => game.chooseCard(k.id);

                return card;
            });
            two.forEach((card, i) =>
                setTimeout(() => card.turn(true, 420), 60 + i * 90),
            );
        }

        // My plays: the cards that lie in front of me.
        for (const p of c.played) {
            let card = mine().find((q) => q.playId === p.id);
            card ??= mine().find((q) => q.playId === null && q.key === p.card);

            if (!card) {
                card = make(p.card);
                card.own(table.who(me).look).fill(99);
                // eslint-disable-next-line svelte/no-dom-manipulating -- the cards are moved by card.ts, Svelte renders nothing in here
                layer.append(card.el);
                card.at({ ...table.pos(me), rot: 0, k: 0.03 }, 0);
                void card.el.offsetWidth;
            }

            card.playId = p.id;
            lie(card, p.target, p.can_take_back);
        }

        for (const card of [...mine()]) {
            if (!c.played.some((p) => p.id === card.playId)) {
                table.take(card);
                card.remove();
            }
        }

        // The others': only how many.
        for (const p of players) {
            if (p.id === me) {
                continue;
            }

            const l = (table.down[p.id] ??= []);
            const count = c.counts[p.id] ?? 0;

            while (l.length > count) {
                const card = l[l.length - 1];
                table.take(card);
                card.remove();
            }

            while (l.length < count) {
                const card = new Card(null, null, { down: true });
                card.own(p.look);
                card.el.tabIndex = -1;
                card.label(`Played by ${p.name}`);
                // eslint-disable-next-line svelte/no-dom-manipulating -- the cards are moved by card.ts, Svelte renders nothing in here
                layer.append(card.el);
                card.at({ ...table.pos(p.id), rot: 0, k: 0.03 }, 0);
                void card.el.offsetWidth;
                table.put(p.id, card);
                table.pulse(p.id);
            }
        }

        hand.refresh();
        layout();
    }
    function away(card: Card) {
        H().drop(card);
        card.at({ y: innerHeight + 260 }, 300);
        setTimeout(() => card.remove(), 320);
    }

    // ---------- My cards on the table ----------
    function lie(card: Card, target: string | null = null, canBack = false) {
        const id = card.playId;

        if (!mine().includes(card)) {
            T().put(me, card);
        }

        card.el.tabIndex = 0;
        card.label(
            `${card.info?.name}${target ? ` on ${T().who(target).name}` : ''}, played by you`,
        );
        card.el.onclick = () => {
            if (H().busy) {
                return;
            }

            if (opened) {
                return close();
            }

            H().lower();
            T().hold(card);
            card.turn(true, 300);
            closing = () => {
                card.turn(false, 240);
                table?.hold(null);
            };
            opened = {
                name: card.info?.name ?? '',
                target,
                close,
                back:
                    canBack && id !== null
                        ? async () => {
                              close();
                              await game.takeBackCard(id);
                          }
                        : null,
            };
        };
    }
    let closing: (() => void) | null = null;
    function close() {
        closing?.();
        closing = null;
        opened = null;
    }

    // ---------- Places ----------
    let y = 0;
    export function layout() {
        if (!table || !hand || !panel) {
            return;
        }

        const view = visualViewport;
        // The keyboard of a phone takes the lower half: the hand steps out of its way.
        const typing =
            !!view &&
            view.scale === 1 &&
            innerHeight - view.height > 140 &&
            document.activeElement?.matches('input, textarea');
        const result =
            game.phase === 'ROUND_RESULT' || game.phase === 'GAME_OVER';
        const wide = innerWidth >= 720;
        const top =
            10 +
            (parseFloat(getComputedStyle(layer.parentElement!).paddingTop) ||
                0);
        hand.safe = parseFloat(getComputedStyle(layer).paddingBottom) || 0;
        hand.away =
            result || typing || game.cards === null
                ? 1
                : game.phase !== 'GUESSING'
                  ? 0
                  : game.answers.length > 6
                    ? 0.55
                    : innerHeight < 800
                      ? 0.36
                      : 0;
        const stop = typing
            ? view!.height + view!.offsetTop - 10
            : hand.top - 4;
        const least = table.least();
        const max = Math.max(120, stop - top - least - 10);
        panel.style.maxHeight = `${max}px`;
        const h = panel.offsetHeight;

        for (const list of panel.querySelectorAll('.answers, .pts')) {
            list.classList.toggle(
                'scrolls',
                list.scrollHeight > list.clientHeight + 4,
            );
        }

        const end = table.layout(top, stop - h - 10, wide ? 236 : 186);
        y = Math.min(end + 8, stop - h);
        y = Math.round(y + Math.max(0, stop - h - y) * 0.3);
        panel.style.transform = `translate(-50%,${y}px)`;
        hand.floor = Math.min(end - 4, innerHeight * 0.52);
        hand.layout();
        const room = panel.querySelector<HTMLElement>('[data-two]');

        if (room && two.length) {
            const k = Math.min(
                0.68,
                (Math.min(innerWidth, 720) - 50) / 2 / CARD_W,
                (room.offsetHeight - 8) / CARD_H,
            );
            const cy = y + room.offsetTop + room.offsetHeight / 2;
            two.forEach((c, i) =>
                c.at(
                    {
                        x:
                            innerWidth / 2 +
                            (i - (two.length - 1) / 2) * (CARD_W * k + 14),
                        y: cy,
                        rot: i ? 2 : -2,
                        k,
                    },
                    420,
                ),
            );
        }
    }
    const soon = () => {
        clearTimeout(timer);
        timer = setTimeout(layout, 0);
    };

    onMount(() => {
        table = new Table(layer, canvas);
        table.me = me;
        table.players = players;
        table.matrix = matrix;
        hand = new Hand(table, energyEl, act, {
            rule,
            play,
            busy: (on) => (up = on),
            settled: () => setTimeout(sync, 0),
        });
        const size = () => {
            table?.fx.size();
            layout();
        };
        const ro = new ResizeObserver(soon);

        if (panel) {
            ro.observe(panel);
            // What grows inside while the panel has its most: also a reason to look again.
            const watch = new MutationObserver(soon);
            watch.observe(panel, { childList: true, subtree: true });
            stopWatching = () => watch.disconnect();
        }

        addEventListener('resize', size);
        visualViewport?.addEventListener('resize', soon);
        layout();
        sync();
        const placed = panel;

        return () => {
            // The panel stays on the page after the last round: back into the normal column.
            placed?.style.removeProperty('transform');
            placed?.style.removeProperty('max-height');
            ro.disconnect();
            stopWatching?.();
            removeEventListener('resize', size);
            visualViewport?.removeEventListener('resize', soon);
        };
    });
    let stopWatching: (() => void) | undefined;
    onDestroy(() => {
        clearTimeout(timer);
        asking?.answer(false);
        two.forEach((c) => c.remove());
        hand?.stop();
        table?.stop();
        hand = null;
        table = null;
        asking = null;
        opened = null;
    });

    $effect(() => {
        const list = players;
        const m = matrix;
        untrack(() => {
            if (!table) {
                return;
            }

            table.players = list;
            table.me = me;
            table.matrix = m;
            layout();
        });
    });
    $effect(() => {
        // My time is up while somebody else still writes: no more cards.
        const phase = game.timeUp ? 'TIME_UP' : game.phase;
        void game.cards;
        untrack(() => {
            if (phase !== 'ANSWERING') {
                asking?.answer(false);
            }

            // Whatever was being read belongs to the time before.
            if (phase !== before) {
                before = phase;
                close();
                hand?.moveOn();
            }

            sync();
            layout();
        });
    });
</script>

<div class="layer" bind:this={layer}>
    <canvas class="fx" bind:this={canvas} aria-hidden="true"></canvas>
    <div class="energy" bind:this={energyEl} role="img"></div>
    <div class="act" bind:this={act}></div>
</div>
