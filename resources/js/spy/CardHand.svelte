<script lang="ts">
    // My hand while the answers are written: pick a card, choose a player if it needs one, and what I have played.
    import CardFace from './CardFace.svelte';
    import {
        CARD_NAMES,
        cardText,
        type CardRules,
        type CardState,
    } from './cards';
    import Icon from './Icon.svelte';
    import type { SeatLook } from './seats';
    import Orb from './Orb.svelte';

    let {
        cards,
        rules,
        busy = false,
        voting = false,
        choosing = $bindable(null),
        nameOf,
        look,
        onplay,
        onlook,
        onback,
    }: {
        cards: CardState;
        rules: CardRules;
        busy?: boolean;
        /** The vote is on: only the cards that still can be played. */
        voting?: boolean;
        /** The card whose player is being chosen (the page shows only that then). */
        choosing?: number | null;
        nameOf: (id: string) => string;
        look: (id: string) => SeatLook;
        onplay: (id: number, target?: string) => Promise<boolean>;
        onlook: (id: number, target: string) => Promise<boolean>;
        onback: (play: number) => void;
    } = $props();

    const shown = $derived(
        voting ? cards.hand.filter((c) => !c.why && !c.automatic) : cards.hand,
    );
    let selected = $state<number | null>(null);
    let flash = $state('');
    const sel = $derived(cards.hand.find((c) => c.id === selected) ?? null);
    const target = $derived(cards.hand.find((c) => c.id === choosing) ?? null);
    const playable = $derived(cards.hand.filter((c) => !c.why && !c.automatic));
    const waiting = $derived(cards.hand.filter((c) => c.automatic));
    // Swap: the server shows one answer per card and round; then the choice is yes or not now.
    const seen = $derived(target?.look ?? null);
    let head: HTMLElement | undefined = $state();
    $effect(() => {
        if (choosing !== null) head?.focus({ preventScroll: false });
    });
    $effect(() => {
        // The card is gone (played in another tab, or the round went on).
        if (choosing !== null && !target) choosing = null;
    });

    async function play(id: number, to?: string) {
        if (busy) return;
        flash = '';
        if (await onplay(id, to)) {
            choosing = null;
            selected = null;
        }
    }
    function pick(t: { id: string; why: string | null }) {
        if (!target || busy) return;
        if (t.why) return void (flash = `${nameOf(t.id)}: ${t.why}.`);
        flash = '';
        if (target.card === 'swap' && rules.swap_preview)
            onlook(target.id, t.id);
        else play(target.id, t.id);
    }
</script>

{#if target}
    <h2 tabindex="-1" bind:this={head}>{CARD_NAMES[target.card]}</h2>
    {#if seen}
        <p class="quote">
            <small>{nameOf(seen.target)} wrote</small>{seen.text ??
                'No answer of their own this round.'}
        </p>
        <p class="line">
            Change names with {nameOf(seen.target)}? Votes on this answer then
            score for you, and votes on yours for {nameOf(seen.target)}.
        </p>
        <div class="row wrap">
            <button class="pill" type="button" onclick={() => (choosing = null)}
                >Not now</button
            >
            <button
                class="pill solid"
                class:wait={!!target.why || busy}
                type="button"
                aria-disabled={!!target.why || busy}
                onclick={() =>
                    target.why
                        ? (flash = `${target.why}.`)
                        : play(target.id, seen.target)}
                ><Icon name="swap" />Swap for {rules.costs.swap}</button
            >
        </div>
        <p class="note">
            You can look at one answer with this card each round.
        </p>
    {:else}
        <p class="line">
            {target.card === 'peek' ||
            (target.card === 'swap' && rules.swap_preview)
                ? 'Whose answer do you want to see?'
                : 'On whom?'}
            {cardText(target.card, rules)}
        </p>
        <div class="targets">
            {#each target.targets ?? [] as t (t.id)}
                <button
                    class="tgt"
                    type="button"
                    aria-disabled={!!t.why}
                    aria-label="{nameOf(t.id)}{t.why ? `: ${t.why}` : ''}"
                    onclick={() => pick(t)}
                >
                    <Orb colors={look(t.id).colors} seed={look(t.id).seed} />
                    <b>{nameOf(t.id)}</b>
                    {#if t.why}<small>{t.why}</small>{/if}
                </button>
            {/each}
        </div>
        {#if target.card !== 'peek'}<p class="note">
                One card per player per round, and not the same player two
                rounds in a row. A card played on a player stays played.
            </p>{/if}
        <button class="pill" type="button" onclick={() => (choosing = null)}
            ><Icon name="back" />Back</button
        >
    {/if}
    {#if flash}<p class="hint" role="alert">{flash}</p>{/if}
{:else}
    {#if cards.played.length}
        <ul class="facedown" aria-label="Cards you played this round">
            {#each cards.played as p (p.id)}
                <li class="fd">
                    <span class="cardback" aria-hidden="true"></span>
                    <span
                        >{CARD_NAMES[p.card]}{p.automatic
                            ? ' worked: somebody played a card on you'
                            : p.target
                              ? ` on ${nameOf(p.target)}`
                              : ''}</span
                    >
                    {#if p.can_take_back}<button
                            class="circ s"
                            type="button"
                            aria-label="Take back {CARD_NAMES[p.card]}"
                            title="Take back"
                            onclick={() => !busy && onback(p.id)}
                            ><Icon name="x" /></button
                        >{/if}
                </li>
            {/each}
        </ul>
        <p class="note">
            Face down: the others see that you played, not what. All cards turn
            over after the vote.
        </p>
    {/if}
    {#if voting && shown.length === 0}
        <!-- nothing left to play before the vote -->
    {:else if cards.hand.length === 0}
        <p class="hint" role="status">
            <b>No cards in your hand.</b> You draw one next round.
        </p>
    {:else}
        <h3>{voting ? 'Before you vote' : 'Your cards'}</h3>
        <div class="hand">
            {#each shown as c (c.id)}
                <CardFace
                    card={c.card}
                    {rules}
                    why={c.why}
                    note={c.automatic && !c.why ? 'Ready by itself' : ''}
                    pressed={selected === c.id}
                    onpick={() => (selected = selected === c.id ? null : c.id)}
                />
            {/each}
        </div>
        {#if sel}
            <div class="detail">
                {#if sel.automatic}
                    <p class="line">
                        {CARD_NAMES[sel.card]} works by itself when somebody plays
                        a card on you. It costs {rules.costs[sel.card]} energy then{sel.why
                            ? ': you do not have it now'
                            : ''}.
                    </p>
                {:else if sel.why}
                    <p class="line">{sel.why}.</p>
                {:else}
                    <p class="line">
                        {CARD_NAMES[sel.card]}: {cardText(sel.card, rules)}
                    </p>
                    <button
                        class="pill solid"
                        class:wait={busy}
                        type="button"
                        onclick={() =>
                            sel.targets ? (choosing = sel.id) : play(sel.id)}
                        ><Icon name="play" />{sel.targets
                            ? 'Choose a player'
                            : `Play for ${rules.costs[sel.card]}`}</button
                    >
                {/if}
            </div>
        {:else if !playable.length && !voting}
            <div class="hint nothing" role="status">
                <b
                    >{waiting.length === cards.hand.length
                        ? 'Nothing to play by hand.'
                        : 'Nothing to play right now.'}</b
                >
                <ul>
                    {#each cards.hand as c (c.id)}<li>
                            {CARD_NAMES[c.card]}: {c.why
                                ? c.why.charAt(0).toLowerCase() + c.why.slice(1)
                                : 'works by itself'}.
                        </li>{/each}
                </ul>
                {#if cards.energy.total < cards.energy.max}Next round you have {cards
                        .energy.total + 1} energy.{/if}
            </div>
        {/if}
    {/if}
{/if}
