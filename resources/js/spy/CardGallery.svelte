<script lang="ts">
    // All cards of the game at reading size, to look at before it starts. A tap turns one over.
    import { onMount } from 'svelte';
    import { Card, infoOf } from './card';
    import type { CardKey, CardRules } from './cards';
    import Icon from './Icon.svelte';
    import { RM } from './matrix';

    let { rules, onclose }: { rules: CardRules; onclose: () => void } =
        $props();
    const keys = Object.keys(rules.names) as CardKey[];
    let dialog: HTMLDialogElement;
    let width = $state(innerWidth);
    const across = $derived(width >= 1100 ? 5 : width >= 700 ? 3 : 2);
    const w = $derived(
        Math.min(
            240,
            Math.floor(
                (Math.min(width - 26, 1280) - 13 * (across - 1)) / across,
            ),
        ),
    );

    function show(node: HTMLElement, key: CardKey) {
        const c = new Card(key, infoOf(rules, key));
        node.append(c.el);
        c.el.style.touchAction = 'pan-y';
        c.el.onclick = () => c.turn(c.isDown, 520);
        c.el.onpointermove = (e) => {
            if (e.pointerType !== 'mouse' || RM.matches || c.isDown) {
                return;
            }

            const r = node.getBoundingClientRect();
            c.tilt(
                -((e.clientY - r.y) / r.height - 0.5) * 16,
                ((e.clientX - r.x) / r.width - 0.5) * 20,
            );
        };
        c.el.onpointerleave = () => c.tilt(0, 0);
        const seen = new IntersectionObserver(([e]) =>
            c.front.live(e.isIntersecting),
        );
        seen.observe(node);
        $effect(() => {
            c.at({ x: w / 2, y: w * 0.7, rot: 0, k: w / 240 }, 0);
        });

        return {
            destroy() {
                seen.disconnect();
                c.remove();
            },
        };
    }
    onMount(() => dialog.showModal());
</script>

<svelte:window bind:innerWidth={width} />
<dialog class="all" bind:this={dialog} {onclose} aria-label="The cards">
    <header>
        <button
            class="circ s"
            type="button"
            aria-label="Back to the room"
            title="Back to the room"
            onclick={() => dialog.close()}><Icon name="back" /></button
        >
        <b>The cards</b>
        <span style="width:44px" aria-hidden="true"></span>
    </header>
    <div class="grid" style:--gw="{w}px">
        {#each keys as key (key)}<div class="cell" use:show={key}></div>{/each}
    </div>
</dialog>
