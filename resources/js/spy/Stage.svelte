<script lang="ts">
    // The stage: the dot matrix in the middle, the players' orbs on a circle just outside its hairline. In a game with
    // cards the table says where it stands and how large it is (`fit`); else it stands in the column of the page.
    import { onDestroy, onMount } from 'svelte';
    import DotMatrix from './DotMatrix.svelte';
    import { RM, ticker } from './matrix';
    import type { Matrix } from './matrix';
    import Orb from './Orb.svelte';
    import { isUp } from './seats';
    import type { SeatView } from './seats';

    let {
        seats = [],
        size = '',
        fit = null,
        spin = false,
        matrix = $bindable(null),
        onpick,
    }: {
        seats?: SeatView[];
        size?: '' | 'mid' | 'small';
        fit?: { m: number; o: number; cx: number; cy: number } | null;
        spin?: boolean;
        matrix?: Matrix | null;
        onpick?: (key: string) => void;
    } = $props();

    let stage: HTMLDivElement;
    let W = $state(340),
        orbPx = $state(48),
        m = $state(180),
        turn = $state(0),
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
        fit ? fit.m / 2 + 24 + fit.o / 2 : m / 2 + 24 + orbPx / 2,
    );
    const pos = (angle: number) => {
        const a = angle + turn;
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
    const spinTick = (dt: number) => {
        if (!spin || RM.matches) {
            return false;
        }

        turn += dt * 0.06;

        return true;
    };
    $effect(() => {
        void size;
        void fit;
        setTimeout(measure, 0);
        setTimeout(measure, 520);
    });
    $effect(() => {
        if (spin) {
            ticker.add(spinTick);
        } else {
            ticker.remove(spinTick);
        }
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
    const px = (n: number) => `${n.toFixed(1)}px`;
</script>

<div
    bind:this={stage}
    class="stage {size}"
    class:fit={!!fit}
    class:spin
    style:--m={fit ? px(fit.m) : null}
    style:--orb={fit ? px(fit.o) : null}
    style:left={fit ? px(fit.cx - side / 2) : null}
    style:top={fit ? px(fit.cy - side / 2) : null}
>
    <DotMatrix bind:matrix />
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
            data-id={s.key}
            style:left={s.center ? '50%' : px(p.left)}
            style:top={s.center ? '50%' : px(p.top)}
            style:--nm={px(p.name)}
            role={s.pick ? 'button' : 'img'}
            tabindex={can ? 0 : undefined}
            aria-label={s.pick?.why ? `${s.label}: ${s.pick.why}` : s.label}
            aria-disabled={s.pick ? !can : undefined}
            onclick={() => s.pick && onpick?.(s.key)}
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
            <span class="aim" class:on={!!s.ring} style:--by={s.ring}></span>
            {#if s.boost}<span class="boost" aria-hidden="true">×2</span>{/if}
            <span class="sc" class:on={!!s.score} style:color={s.ink}
                >{s.score ?? ''}</span
            >
            <span class="nm">{s.center ? '' : (s.name ?? '')}</span>
        </div>
    {/each}
</div>
