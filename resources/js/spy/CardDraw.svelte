<script lang="ts">
    // The card drawn this round. The last place draws two and keeps one; a full hand lets one go.
    import CardFace from './CardFace.svelte';
    import { CARD_NAMES, type CardRules, type CardState } from './cards';
    import Gems from './Gems.svelte';
    import Icon from './Icon.svelte';

    let {
        cards,
        rules,
        busy = false,
        onchoose,
        ondone,
        nameOf,
    }: {
        cards: CardState;
        rules: CardRules;
        busy?: boolean;
        onchoose: (id: number) => void;
        ondone: () => void;
        nameOf: (id: string) => string;
    } = $props();

    const draw = $derived(cards.draw);
    let drop = $state<number | null>(null);
    let head: HTMLElement;
    $effect(() => head?.focus({ preventScroll: true }));
</script>

<h2 tabindex="-1" bind:this={head}>Round {cards.round}</h2>
{#each cards.news as n (n.kind + n.player + n.card)}
    <p class="hint" role="status">
        {n.kind === 'took'
            ? `Pickpocket: you took ${CARD_NAMES[n.card]} from ${nameOf(n.player)}.`
            : `Pickpocket: ${nameOf(n.player)} took ${CARD_NAMES[n.card]} from you.`}
    </p>
{/each}
<Gems {...cards.energy} />
{#if draw?.choose === 'keep'}
    <p class="line">
        {draw.last ? 'You are last: draw' : 'Draw'}
        {draw.cards.length}, keep 1.
    </p>
    <div class="hand">
        {#each draw.cards as c (c.id)}
            <CardFace
                card={c.card}
                {rules}
                onpick={() => !busy && onchoose(c.id)}
            />
        {/each}
    </div>
{:else if draw?.choose === 'drop'}
    <p class="line">
        You draw {draw.cards.map((c) => CARD_NAMES[c.card]).join(' and ')}. Your
        hand is full ({rules.hand_limit}). Let one go:
    </p>
    <div class="hand">
        {#each [...cards.hand, ...draw.cards] as c (c.id)}
            <CardFace
                card={c.card}
                {rules}
                pressed={drop === c.id}
                onpick={() => (drop = c.id)}
            />
        {/each}
    </div>
    <button
        class="pill solid"
        class:wait={drop === null || busy}
        type="button"
        aria-disabled={drop === null || busy}
        onclick={() => drop !== null && !busy && onchoose(drop)}
        ><Icon name="check" />Let it go</button
    >
{:else}
    {#if draw?.cards.length}
        <p class="line">
            {cards.round === 1 && draw.cards.length > 1
                ? 'Your first cards'
                : 'You draw'}
        </p>
        <div class="row wrap">
            {#each draw.cards as c (c.id)}<CardFace
                    card={c.card}
                    {rules}
                    big={draw.cards.length === 1}
                />{/each}
        </div>
    {/if}
    <button class="pill solid" type="button" onclick={ondone}
        ><Icon name="arrow" />To the question</button
    >
{/if}
