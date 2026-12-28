<script lang="ts">
    // After the vote: every played card turns over together, then one step per card in the order they act.
    import { onMount, tick } from 'svelte';
    import {
        CARD_NAMES,
        stepsOf,
        type CardKey,
        type CardResult,
        type CardRules,
    } from './cards';
    import Icon from './Icon.svelte';
    import Orb from './Orb.svelte';
    import type { SeatLook } from './seats';

    let {
        result,
        rules,
        me,
        live,
        nameOf,
        look,
        onhighlight,
        ondone,
    }: {
        result: CardResult;
        rules: CardRules;
        me: string;
        /** Came in while this device watched: turn the cards over; else show the end state. */
        live: boolean;
        nameOf: (id: string) => string;
        look: (id: string) => SeatLook;
        onhighlight: (ids: string[]) => void;
        ondone: () => void;
    } = $props();

    const steps = $derived(stepsOf(result, me, nameOf));
    // svelte-ignore state_referenced_locally
    let open = $state(!live);
    // svelte-ignore state_referenced_locally
    let shown = $state(live ? 0 : 99);
    let list: HTMLElement;
    let head: HTMLElement;
    const Nm = (id: string) => (id === me ? 'You' : nameOf(id));

    onMount(() => {
        head.focus({ preventScroll: true });
        if (!live) return;
        const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
        const t = setTimeout(
            () => {
                open = true;
                next();
            },
            still ? 0 : 500,
        );
        return () => clearTimeout(t);
    });
    $effect(() => () => onhighlight([]));

    async function next() {
        shown++;
        const s = steps[shown - 1];
        onhighlight(s ? [s.by, ...(s.target ? [s.target] : [])] : []);
        await tick();
        list?.querySelector('.step:last-of-type')?.scrollIntoView({
            block: 'nearest',
        });
    }
</script>

{#snippet chip(card: CardKey, nothing = false)}
    <span
        class="chip"
        class:rare={rules.rare.includes(card)}
        class:void={nothing}
        ><Icon name={card} />{CARD_NAMES[card]}
        <span class="c">{rules.costs[card]}</span></span
    >
{/snippet}

<h2 tabindex="-1" bind:this={head}>Cards</h2>
<p class="line">All played cards, turned over together.</p>
<div class="flipwrap">
    {#each result.plays as p (p.id)}
        <span class="flip" class:open>
            <span class="in">
                <span class="side" aria-hidden="true"
                    ><Orb
                        colors={look(p.by).colors}
                        seed={look(p.by).seed}
                    /><span class="cardback"></span></span
                >
                <span class="side front"
                    ><Orb
                        colors={look(p.by).colors}
                        seed={look(p.by).seed}
                        label={Nm(p.by)}
                    />{@render chip(p.card)}</span
                >
            </span>
        </span>
    {/each}
</div>
<ol class="steps" bind:this={list} aria-live="polite" aria-relevant="additions">
    {#each steps.slice(0, shown) as s, i (s.key)}
        <li class="stepwrap">
            {#if s.group !== steps[i - 1]?.group}<h3>{s.group}</h3>{/if}
            <div class="step" class:void={s.nothing}>
                <span class="n">{i + 1}</span>
                <div>
                    <div class="act">
                        <Orb
                            colors={look(s.by).colors}
                            seed={look(s.by).seed}
                        /><b>{Nm(s.by)}</b>{@render chip(
                            s.card,
                            s.nothing,
                        )}{#if s.target}<span class="to"
                                ><Icon name="arrow" /></span
                            ><Orb
                                colors={look(s.target).colors}
                                seed={look(s.target).seed}
                            /><b>{Nm(s.target)}</b
                            >{/if}{#if s.defence}{@render chip(s.defence)}{/if}
                    </div>
                    <p>{s.text}</p>
                </div>
            </div>
        </li>
    {/each}
</ol>
{#if shown < steps.length}
    <div class="row wrap">
        <button class="pill solid" type="button" onclick={next}
            ><Icon name="arrow" />Next card ({shown + 1} of {steps.length})</button
        >
        <button
            class="pill"
            type="button"
            onclick={() => {
                shown = steps.length;
                onhighlight([]);
            }}>Show all</button
        >
    </div>
{:else}
    <button class="pill solid" type="button" onclick={ondone}
        ><Icon name="arrow" />Who wrote what</button
    >
{/if}
