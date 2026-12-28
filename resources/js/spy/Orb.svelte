<script lang="ts">
    // A player's orb, after haus8 (src/ui/Orb.tsx): soft colour blobs drifting inside a circle. Speeds are
    // integrated into a phase, so a change of state changes how fast it drifts, never where it is.
    import { onDestroy, onMount } from 'svelte';
    import { gradient } from './blobs';
    import Icon from './Icon.svelte';
    import { rnd } from './look';
    import { Matrix, RM, destroyMatrix, ticker } from './matrix';

    export type OrbState =
        | 'idle'
        | 'joining'
        | 'loading'
        | 'error'
        | 'typing'
        | 'thinking'
        | 'done'
        | 'chosen'
        | 'out'
        | 'empty';

    let {
        colors = ['#FF7A59', '#B464FF', '#3D8BE0'],
        seed = 0,
        mode = 'idle',
        progress = null,
        badge = null,
        ai = false,
        dark = false,
        label = null,
    }: {
        colors?: string[];
        seed?: number;
        mode?: OrbState;
        progress?: number | null;
        badge?: string | null;
        ai?: boolean;
        dark?: boolean;
        label?: string | null;
    } = $props();

    let el: HTMLDivElement;
    let canvas: HTMLCanvasElement | undefined = $state();
    let blobEls: HTMLElement[] = $state([]);
    let phase = rnd(seed) * 40;
    let matrix: Matrix | null = null;
    const speed = $derived(
        (
            {
                typing: 3.5,
                thinking: 3.5,
                done: 0.35,
                chosen: 0.6,
                out: 0,
                empty: 0,
            } as Record<string, number>
        )[mode] ?? 1,
    );
    const blobs = $derived(
        colors
            .slice(0, 4)
            .map((c, i) => ({
                c,
                start: rnd(seed + i) * Math.PI * 2,
                reach: 0.2 + 0.12 * rnd(seed + i + 7),
                turn: (1 + i * 0.35) * (i % 2 ? -1 : 1),
                i,
            })),
    );

    function place() {
        const size = el?.offsetWidth || 48;
        blobs.forEach((o, k) => {
            const b = blobEls[k];

            if (!b) {
                return;
            }

            const a = o.start + phase * o.turn;
            const r =
                o.reach *
                (1 + 0.18 * Math.sin(phase * 0.37 + o.i * 1.7)) *
                size;
            b.style.transform = `translate(${(Math.cos(a) * r).toFixed(1)}px,${(Math.sin(a) * r).toFixed(1)}px)`;
        });
    }
    function tick(dt: number) {
        if (RM.matches || ai) {
            return false;
        }

        phase += dt * 0.45 * speed;
        place();

        return speed > 0;
    }
    $effect(() => {
        void speed;
        ticker.wake();
    });
    onMount(() => {
        place();
        ticker.add(tick);

        if (ai && canvas) {
            matrix = new Matrix(canvas, { n: 9 });

            if (dark) {
                matrix.color = '#fff';
            }

            matrix.show('noise');
        }
    });
    onDestroy(() => {
        ticker.remove(tick);

        if (matrix) {
            destroyMatrix(matrix);
        }
    });
</script>

<div
    bind:this={el}
    class="orb"
    class:ai
    data-state={mode}
    data-badge={badge || undefined}
    role={label ? 'img' : undefined}
    aria-label={label || undefined}
    aria-hidden={label ? undefined : 'true'}
>
    <div class="body" style:background={ai ? undefined : colors[0]}>
        {#if ai}
            <canvas bind:this={canvas}></canvas>
        {:else}
            {#each blobs as b, k (k + b.c)}
                <i
                    class="blob"
                    bind:this={blobEls[k]}
                    style:background={gradient(b.c)}
                ></i>
            {/each}
        {/if}
    </div>
    <span class="rip"></span><span class="rip"></span><span class="hoop"></span>
    {#if progress != null}
        <svg class="prog" viewBox="0 0 100 100" aria-hidden="true">
            <circle class="track" cx="50" cy="50" r="49" />
            <circle
                class="bar"
                cx="50"
                cy="50"
                r="49"
                pathLength="100"
                stroke-dasharray="100"
                stroke-dashoffset={100 - progress * 100}
            />
        </svg>
    {/if}
    <span class="badge"
        >{#if badge}<Icon name={badge} />{/if}</span
    >
</div>
