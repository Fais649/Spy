<script lang="ts">
    // The stage: the dot matrix in the middle, the players' orbs on a circle just outside its hairline.
    import { onDestroy, onMount } from 'svelte';
    import DotMatrix from './DotMatrix.svelte';
    import Orb from './Orb.svelte';
    import { RM, ticker, type Matrix } from './matrix';
    import { SEAT_ANGLES, type SeatView } from './seats';

    let {
        seats = [],
        size = '',
        scored = false,
        spin = false,
        matrix = $bindable(null),
    }: { seats?: (SeatView | null)[]; size?: '' | 'mid' | 'small'; scored?: boolean; spin?: boolean; matrix?: Matrix | null } = $props();

    let stage: HTMLDivElement;
    let W = $state(340), orbPx = $state(48), m = $state(180), turn = $state(0);
    function measure() {
        if (!stage) return;
        const cs = getComputedStyle(stage);
        W = stage.offsetWidth;
        orbPx = parseFloat(cs.getPropertyValue('--orb')) || 48;
        m = parseFloat(cs.getPropertyValue('--m')) || 180;
    }
    const R = $derived(m / 2 + 24 + orbPx / 2);
    const pos = (i: number) => {
        const a = SEAT_ANGLES[i] + turn;
        return { left: W / 2 + Math.cos(a) * R, top: W / 2 + Math.sin(a) * R, up: Math.sin(a) < -0.8, side: Math.cos(a) < -0.3 ? 'l' : Math.cos(a) > 0.3 ? 'r' : '' };
    };
    let ro: ResizeObserver;
    const spinTick = (dt: number) => {
        if (!spin || RM.matches) return false;
        turn += dt * 0.06;
        return true;
    };
    $effect(() => {
        void size;
        setTimeout(measure, 0);
        setTimeout(measure, 520);
    });
    $effect(() => {
        if (spin) ticker.add(spinTick);
        else ticker.remove(spinTick);
    });
    onMount(() => {
        ro = new ResizeObserver(measure);
        ro.observe(stage);
        measure();
    });
    onDestroy(() => {
        ro?.disconnect();
        ticker.remove(spinTick);
    });
</script>

<div bind:this={stage} class="stage {size}" class:scored class:spin>
    <DotMatrix bind:matrix />
    {#each seats as s, i (i)}
        {@const p = pos(i)}
        {#if s}
            <div
                class="seat {s.center ? '' : p.side}"
                class:up={p.up && !s.center}
                class:center={s.center}
                class:out={s.state === 'out'}
                class:marked={s.marked}
                style:left={s.center ? '50%' : `${p.left}px`}
                style:top={s.center ? '50%' : `${p.top}px`}
                role="img"
                aria-label={s.label}
            >
                <Orb colors={s.colors} seed={s.seed} mode={s.state} progress={s.progress ?? null} badge={s.badge ?? null} />
                {#if s.played}<span class="played" aria-hidden="true">{s.played}</span>{/if}
                <span class="nm">{s.center ? '' : (s.name ?? '')}</span>
                <span class="sc">{s.score ?? ''}</span>
            </div>
        {/if}
    {/each}
</div>
