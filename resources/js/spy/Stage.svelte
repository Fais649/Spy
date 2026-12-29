<script lang="ts">
    // The stage: the dot matrix in the middle, the players' orbs on a circle just outside its hairline. In a game with
    // cards the table says where it stands and how large it is (`fit`); else it stands in the column of the page. Before
    // a game (`room`) the orbs carry the letters and slide round the circle, and the page puts its own circle (`hub`)
    // in the place of the matrix.
    import { onDestroy, onMount } from 'svelte';
    import type { Snippet } from 'svelte';
    import { backOut } from 'svelte/easing';
    import { word } from './dotArt';
    import DotArt from './DotArt.svelte';
    import DotMatrix from './DotMatrix.svelte';
    import { RM } from './matrix';
    import type { Matrix } from './matrix';
    import Orb from './Orb.svelte';
    import { isUp } from './seats';
    import type { SeatView } from './seats';

    let {
        seats = [],
        size = '',
        fit = null,
        hub,
        matrix = $bindable(null),
        onpick,
    }: {
        seats?: SeatView[];
        size?: '' | 'mid' | 'small' | 'room';
        fit?: { m: number; o: number; cx: number; cy: number } | null;
        hub?: Snippet;
        matrix?: Matrix | null;
        onpick?: (key: string) => void;
    } = $props();

    let stage: HTMLDivElement;
    let W = $state(340),
        orbPx = $state(48),
        m = $state(180),
        page = $state(innerWidth);
    function measure() {
        if (!stage) {
            return;
        }

        const cs = getComputedStyle(stage);
        page = innerWidth;
        W = stage.offsetWidth;
        orbPx = parseFloat(cs.getPropertyValue('--orb')) || 48;
        m = parseFloat(cs.getPropertyValue('--m')) || 180;
    }
    const side = $derived(fit ? fit.m + 2 * fit.o + 76 : W);
    const R = $derived(
        fit
            ? fit.m / 2 + 24 + fit.o / 2
            : m / 2 + (size === 'room' ? 20 : 24) + orbPx / 2,
    );
    const pos = (angle: number) => {
        const a = angle;
        const x = Math.cos(a) * R;
        const room = 2 * (Math.min(page, 720) / 2 - Math.abs(x)) - 6;
        const apart =
            seats.length > 2 ? 2 * R * Math.sin(Math.PI / seats.length) : 120;
        // Beside the eye a name ends before the hairline round it.
        const orb = fit ? fit.o : orbPx;
        const line = R - 24 - orb / 2 + 9;
        const y = Math.sin(a) * R + orb / 2 + 13;
        const beside =
            Math.abs(y) < line && !isUp(a)
                ? 2 * (Math.abs(x) - Math.sqrt(line * line - y * y))
                : 120;

        return {
            left: side / 2 + x,
            top: side / 2 + Math.sin(a) * R,
            up: isUp(a),
            name: Math.max(52, Math.min(120, room, apart, beside)),
        };
    };
    let ro: ResizeObserver;
    $effect(() => {
        void size;
        void fit;
        setTimeout(measure, 0);
        setTimeout(measure, 520);
    });
    onMount(() => {
        ro = new ResizeObserver(measure);
        ro.observe(stage);
        measure();
    });
    onDestroy(() => {
        ro?.disconnect();
    });
    const px = (n: number) => `${n.toFixed(1)}px`;
    /** Before a game: the way round the circle, so that somebody who moves up slides along it. */
    const round = (angle: number) => {
        const a = ((angle * 180) / Math.PI - 90).toFixed(2);

        return `rotate(${a}deg) translateY(${R}px) rotate(${-a}deg)`;
    };
    /** Somebody comes or leaves before a game: the orb grows out of nothing, or shrinks back. */
    const pop = (_: Element, { out = false, center = false } = {}) => ({
        // The one in the middle goes at once: the page's own circle comes in its place.
        duration: size === 'room' && !RM.matches && !(out && center) ? 400 : 0,
        easing: out ? undefined : backOut,
        css: (t: number) =>
            `scale: ${Math.max(0, t)}; opacity: ${Math.min(1, Math.max(0, t) * 1.3)}`,
    });
    /** Three letters across an orb: 3 px from dot to dot, less for a wide one. */
    const pitch = (width: number, orb: number) =>
        Math.min(orb * 0.06, (orb * 0.76) / width);
</script>

<div
    bind:this={stage}
    class="stage {size}"
    class:fit={!!fit}
    style:--m={fit ? px(fit.m) : null}
    style:--orb={fit ? px(fit.o) : null}
    style:left={fit ? px(fit.cx - side / 2) : null}
    style:top={fit ? px(fit.cy - side / 2) : null}
>
    <DotMatrix bind:matrix />
    {@render hub?.()}
    {#each seats as s (s.key)}
        {@const p = pos(s.angle)}
        {@const can = !!s.pick && !s.pick.why}
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <div
            class="seat"
            class:up={p.up && !s.center}
            class:center={s.center}
            class:out={s.state === 'out'}
            class:can
            class:cannot={!!s.pick?.why}
            class:away={s.dim}
            class:arc={size === 'room' && !s.center}
            data-id={s.key}
            style:left={s.center || size === 'room' ? '50%' : px(p.left)}
            style:top={s.center || size === 'room' ? '50%' : px(p.top)}
            style:transform={size === 'room' && !s.center
                ? round(s.angle)
                : null}
            style:--nm={px(p.name)}
            role={s.pick ? 'button' : 'img'}
            tabindex={can ? 0 : undefined}
            aria-label={s.pick?.why ? `${s.label}: ${s.pick.why}` : s.label}
            aria-disabled={s.pick ? !can : undefined}
            onclick={() => s.pick && onpick?.(s.key)}
            in:pop
            out:pop={{ out: true, center: s.center }}
            onkeydown={(e) => {
                if (s.pick && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    onpick?.(s.key);
                }
            }}
        >
            <Orb
                colors={s.colors}
                seed={s.seed}
                mode={s.state}
                progress={s.progress ?? null}
                badge={s.badge ?? null}
            />
            {#if s.letters}{@const art = word(s.letters)}
                <span class="ltr" aria-hidden="true"
                    ><DotArt
                        {art}
                        pitch={pitch(art[0].length, s.center ? 92 : orbPx)}
                    /></span
                >{/if}
            <span class="aim" class:on={!!s.ring} style:--by={s.ring}></span>
            {#if s.boost}<span class="boost" aria-hidden="true">×2</span>{/if}
            <span class="sc" class:on={!!s.score} style:color={s.ink}
                >{s.score ?? ''}</span
            >
            <span class="nm"
                >{s.center || size === 'room' ? '' : (s.name ?? '')}</span
            >
        </div>
    {/each}
</div>
