<script lang="ts">
    // The switch for a game with cards: three cards that lie face down while it is off, and open their eyes when it is on.
    import { onDestroy, onMount, untrack } from 'svelte';
    import { Card, infoOf } from './card';
    import type { CardKey, CardRules } from './cards';

    let {
        on,
        off,
        rules,
        label,
        ontoggle,
    }: {
        on: boolean;
        /** Cannot be changed here (not the host, or a way of playing without cards). */
        off: boolean;
        rules: CardRules;
        label: string;
        ontoggle: () => void;
    } = $props();

    const K = 0.24;
    const SHOWN: CardKey[] = ['peek', 'disguise', 'shield'];
    let host: HTMLElement;
    let cards: Card[] = $state.raw([]);

    onMount(() => {
        cards = SHOWN.map((key, i) => {
            const c = new Card(key, infoOf(rules, key), {
                down: !on,
                tag: 'span',
            });
            c.el.setAttribute('aria-hidden', 'true');
            c.el.removeAttribute('aria-label');
            // eslint-disable-next-line svelte/no-dom-manipulating -- the cards are moved by card.ts, Svelte renders nothing in here
            host.append(c.el);

            return c.at(
                {
                    x: 66 + (i - 1) * 42,
                    y: 47 + (i === 1 ? 0 : 3),
                    rot: (i - 1) * 7,
                    k: K,
                },
                0,
            );
        });
    });
    onDestroy(() => cards.forEach((c) => c.remove()));
    $effect(() => {
        const up = on;
        cards.forEach((c, i) => {
            const t = setTimeout(() => c.turn(up, 420), untrack(() => i) * 90);
            c.front.live(up);

            return () => clearTimeout(t);
        });
    });
</script>

<button
    class="cardswitch"
    class:off
    type="button"
    role="switch"
    aria-checked={on}
    aria-disabled={off}
    aria-label={label}
    onclick={ontoggle}
>
    <span class="fan" bind:this={host}></span>
    <span class="knob" aria-hidden="true"><i></i></span>
    <b aria-hidden="true">{on ? 'Cards' : 'No cards'}</b>
</button>
