<script lang="ts">
    // The settings of the room: four in a grid of dots; each opens into its options, and a pick ripples back. The
    // grid is a canvas (settingsGrid.ts), the words and buttons lie over it. Everybody may look, only the host picks.
    import { onDestroy, onMount, tick, untrack } from 'svelte';
    import { fade } from 'svelte/transition';
    import { RM } from './matrix';
    import type { Option, Setting, SettingKey } from './roomSettings';
    import {
        choices,
        home,
        overview,
        PITCH,
        SettingsGrid,
        spots,
    } from './settingsGrid';
    import type { Area, Ripple } from './settingsGrid';

    let {
        settings,
        scale = 1,
        onpick,
        oncards = null,
    }: {
        settings: Setting[];
        /** How large the page shows the box. */
        scale?: number;
        onpick: (key: SettingKey, id: Option['id']) => void;
        /** Opens all cards, from the options of the cards; null: there is nothing to see. */
        oncards?: (() => void) | null;
    } = $props();

    let box: HTMLDivElement;
    let canvas: HTMLCanvasElement;
    let grid: SettingsGrid | null = null;
    /** The setting whose options are shown; null: all four. */
    let open = $state<number | null>(null);
    /** The option whose sentence stands below: the one under the pointer, or the last one tapped. */
    let said = $state<number | null>(null);
    /** Somebody who does not pick here has tapped an option: the sentence says who does. */
    let refused = $state(false);
    /** A pick on its way back to the overview: its name moves letter by letter. */
    let moving = $state<{
        setting: number;
        option: number;
        label: string;
    } | null>(null);
    let instant = $state(false);
    let mask = $state('');
    let flying = $state<HTMLDivElement>();

    const setting = $derived(open === null ? null : settings[open]);
    const at = $derived(setting ? spots(setting.options.length) : []);
    const five = $derived(at.length === 5);
    const sentence = $derived.by(() => {
        if (!setting) {
            return '';
        }

        const o = setting.options[said ?? setting.selected];

        return (refused && setting.who) || (o.why ?? o.text);
    });
    const closed = (s: Setting, o: Option) => !!s.who || !!o.why;
    const canSeeCards = $derived(setting?.key === 'cards' && oncards !== null);

    const picture = () =>
        setting
            ? choices(
                  setting.options.map((o, i) => ({
                      art: o.art,
                      off: closed(setting, o) && i !== setting.selected,
                  })),
                  setting.selected,
                  canSeeCards,
              )
            : overview(
                  settings.map((s) => ({
                      art: s.options[s.selected].art,
                      off: !!s.note,
                  })),
              );

    // ---------- where the buttons are ----------
    const quarter = (i: number): Area => {
        const x = i % 2 ? 31 : 0;
        const y = i > 1 ? 31 : 0;

        return [x, y, x + 30, y + 30];
    };
    const wide = $derived(five ? 10 : 12);
    const place = ([x, y]: [number, number]): Area => {
        const top = Math.round(y - 5.5);

        return [x - wide + 1, top - 2, x + wide + 1, top + (five ? 14 : 18.6)];
    };
    const glowOf = ([x, y]: [number, number]): Area => {
        const [left, top, right, bottom] = place([x, y]);

        return [left, top - 1, right, Math.ceil(bottom) + (five ? 1 : 0)];
    };
    const css = ([left, top, right, bottom]: Area) =>
        `left:${left * PITCH}px;top:${top * PITCH}px;width:${(right - left) * PITCH}px;height:${(bottom - top) * PITCH}px`;
    const BACK: Area = [1, 0, 10, 9];
    const ALL: Area = [50, 0, 60, 9];
    const glow = (area: Area | null) => !moving && grid?.light(area);

    // ---------- moves ----------
    /** After a move by keyboard the focus is on what came up. */
    function focus(selector: string) {
        if (!box.contains(document.activeElement)) {
            return;
        }

        void tick().then(() =>
            box.querySelector<HTMLElement>(selector)?.focus(),
        );
    }
    function show(next: number | null, origin: [number, number]) {
        instant = RM.matches;
        const back = open;
        open = next;
        said = null;
        refused = false;
        focus(
            next === null
                ? `[data-setting="${back}"]`
                : '.o[aria-pressed="true"]',
        );
        grid?.light(null);
        grid?.show(picture(), origin);
    }
    function goBack() {
        if (open !== null && !moving) {
            show(null, home(open));
        }
    }
    function pick(option: number) {
        if (!setting || open === null || moving) {
            return;
        }

        const o = setting.options[option];
        said = option;
        refused = !!setting.who;

        if (closed(setting, o)) {
            return;
        }

        const from = at[option];
        const key = setting.key;
        const picked = open;
        const small = !five;

        if (!RM.matches) {
            moving = { setting: picked, option, label: o.label };
        }

        onpick(key, o.id);

        if (RM.matches || !grid) {
            goBack();

            return;
        }

        const ripple = grid.ripple(o.art, from, home(picked));
        void tick().then(() => letters(ripple, from, picked, small));
    }
    /** The way of the name, letter by letter: dark on the lit dots, and lit itself once the ripple has passed. */
    function letters(
        ripple: Ripple,
        from: [number, number],
        picked: number,
        named: boolean,
    ) {
        if (!flying || !grid) {
            moving = null;

            return;
        }

        const label = flying;
        const middle = label.offsetWidth / 2;
        const parts = [...label.children].map((el) => {
            const span = el as HTMLElement;

            return {
                span,
                x: span.offsetLeft + span.offsetWidth / 2 - middle,
                late: Math.random() * 70,
            };
        });
        const start = [
            from[0] * PITCH + 5,
            (Math.round(from[1] - 5.5) + 12) * PITCH + 25,
        ];
        const end = [
            (picked % 2 ? 46 : 15) * PITCH,
            (picked > 1 ? 31 : 0) * PITCH + 130,
        ];
        const dark = matchMedia('(prefers-color-scheme: dark)').matches;
        const [ground, ink] = dark ? [13, 244] : [255, 17];
        grid.play({
            ripple,
            onframe(t) {
                const k = ripple.moved(t);
                const x = start[0] + (end[0] - start[0]) * k;
                const y = start[1] + (end[1] - start[1]) * k;
                label.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;

                for (const part of parts) {
                    const lit = ripple.lit(
                        t,
                        (x + part.x) / PITCH,
                        y / PITCH,
                        part.late,
                    );
                    const tone = Math.round(ink + (ground - ink) * lit);
                    part.span.style.color = `rgb(${tone},${tone},${tone})`;
                    // The points have no name under them: it comes with the ripple.
                    part.span.style.opacity = String(
                        !named && t < ripple.turn ? lit : 1,
                    );
                }

                const edge = ripple.edge(t);
                mask =
                    t < 60
                        ? ''
                        : `radial-gradient(circle at ${edge.x * PITCH + 2.5}px ${edge.y * PITCH + 2.5}px, transparent ${Math.max(0, (edge.r - 7) * PITCH)}px, #000 ${Math.max(1, (edge.r + 7) * PITCH)}px)`;
            },
            onturn() {
                instant = true;
                open = null;
                said = null;
                focus(`[data-setting="${picked}"]`);

                return picture();
            },
            onend() {
                moving = null;
                mask = '';
                // Something else may have changed meanwhile.
                grid?.show(picture(), undefined, true);
            },
        });
    }

    // Somebody changed a setting, or a player came or went: the grid follows, whatever is open stays open.
    let drawn = '';
    $effect(() => {
        const now = JSON.stringify([open, picture()]);
        untrack(() => {
            if (now === drawn) {
                return;
            }

            const same = drawn.startsWith(`[${open},`);
            drawn = now;

            if (same && !moving) {
                grid?.show(
                    picture(),
                    setting ? at[setting.selected] : [30, 30],
                );
            }
        });
    });
    $effect(() => {
        const now = scale;
        grid?.size(now);
    });

    onMount(() => {
        grid = new SettingsGrid(canvas, picture(), RM.matches);
        grid.size(scale);
    });
    onDestroy(() => grid?.destroy());

    const seen = $derived((wait: number) => ({
        delay: instant ? 0 : wait,
        duration: instant ? 0 : 220,
    }));
    const inDialog = () => document.querySelector('dialog[open]') !== null;
    /** A click anywhere but on a button of the box closes what is open. */
    function clicked(e: MouseEvent) {
        const path = e.composedPath();

        if (
            !inDialog() &&
            !path.some((n) => n instanceof HTMLDialogElement) &&
            !(
                path.includes(box) &&
                path.some((n) => n instanceof HTMLButtonElement)
            )
        ) {
            goBack();
        }
    }
</script>

<svelte:window
    onclick={clicked}
    onkeydown={(e) => e.key === 'Escape' && !inDialog() && goBack()}
    onresize={() => grid?.size(scale)}
/>
<div
    class="settings"
    role="group"
    aria-label={setting ? setting.name : 'Settings'}
    bind:this={box}
>
    <canvas bind:this={canvas} aria-hidden="true"></canvas>
    {#if !setting}
        <div
            class="lay"
            style:mask-image={mask}
            style:-webkit-mask-image={mask}
            in:fade={seen(230)}
            out:fade={seen(0)}
        >
            {#each settings as s, i (s.key)}
                {@const now = s.options[s.selected]}
                <button
                    class="q"
                    type="button"
                    data-setting={i}
                    style={css(quarter(i))}
                    aria-label={[
                        `${s.name}: ${now.label}.`,
                        s.note,
                        s.who ? 'See the options' : 'Change',
                    ]
                        .filter(Boolean)
                        .join(' ')}
                    onpointerenter={() => glow(quarter(i))}
                    onpointerleave={() => glow(null)}
                    onclick={() =>
                        !moving &&
                        show(i, [quarter(i)[0] + 15, quarter(i)[1] + 15])}
                    ><span>{s.name}</span><b class:gone={moving?.setting === i}
                        >{now.label}</b
                    ></button
                >
            {/each}
        </div>
    {:else}
        {#key setting.key}
            <div
                class="lay"
                style:mask-image={mask}
                style:-webkit-mask-image={mask}
                in:fade={seen(230)}
                out:fade={seen(0)}
            >
                <p class="h">{setting.name}</p>
                <p class="s" aria-live="polite">{sentence}</p>
                <button
                    class="corner"
                    type="button"
                    aria-label="Back to all settings"
                    onpointerenter={() => glow(BACK)}
                    onpointerleave={() => glow(null)}
                    onclick={goBack}
                ></button>
                {#if canSeeCards}<button
                        class="corner right"
                        type="button"
                        aria-label="See all cards"
                        title="See all cards"
                        onpointerenter={() => glow(ALL)}
                        onpointerleave={() => glow(null)}
                        onclick={() => !moving && oncards?.()}
                    ></button>{/if}
                {#each setting.options as o, i (o.id)}
                    <button
                        class="q o"
                        class:no={closed(setting, o)}
                        class:dim={closed(setting, o) && i !== setting.selected}
                        type="button"
                        style={css(place(at[i]))}
                        aria-label={[
                            `${o.label}.`,
                            o.why ?? o.text,
                            setting.who,
                        ]
                            .filter(Boolean)
                            .join(' ')}
                        aria-pressed={i === setting.selected}
                        aria-disabled={closed(setting, o)}
                        onpointerenter={(e) => {
                            if (e.pointerType !== 'mouse') {
                                return;
                            }

                            said = i;
                            refused = false;
                            glow(closed(setting, o) ? null : glowOf(at[i]));
                        }}
                        onpointerleave={(e) => {
                            if (e.pointerType === 'mouse' && !moving) {
                                said = null;
                                refused = false;
                                glow(null);
                            }
                        }}
                        onfocus={() => !moving && (said = i)}
                        onclick={() => pick(i)}
                        >{#if !five}<b class:gone={moving?.option === i}
                                >{o.label}</b
                            >{/if}</button
                    >
                {/each}
            </div>
        {/key}
    {/if}
    {#if moving}<div class="flying" aria-hidden="true" bind:this={flying}>
            {#each moving.label as c, i (i)}<span>{c}</span>{/each}
        </div>{/if}
</div>
