<script lang="ts">
    // One card: icon, name, one short line, its cost. A button when it can be tapped, else a plain picture of it.
    import {
        CARD_NAMES,
        cardText,
        type CardKey,
        type CardRules,
    } from './cards';
    import Icon from './Icon.svelte';

    let {
        card,
        rules,
        why = null,
        note = '',
        pressed = false,
        big = false,
        onpick,
    }: {
        card: CardKey;
        rules: CardRules;
        why?: string | null;
        note?: string;
        pressed?: boolean;
        big?: boolean;
        onpick?: () => void;
    } = $props();

    const rare = $derived(rules.rare.includes(card));
    const text = $derived(cardText(card, rules));
    const tag = $derived(why ?? (note || (rare ? 'Rare' : '')));
    const label = $derived(
        `${CARD_NAMES[card]}, costs ${rules.costs[card]}${rare ? ', rare' : ''}. ${text}${why ? ` ${why}.` : note ? ` ${note}.` : ''}`,
    );
</script>

{#snippet face()}
    <span class="top"
        ><Icon name={card} /><span class="nm">{CARD_NAMES[card]}</span></span
    >
    <span class="tx">{text}</span>
    {#if tag}<span class="tag">{tag}</span>{/if}
    <span class="cost" aria-hidden="true">{rules.costs[card]}</span>
{/snippet}

{#if onpick}
    <button
        type="button"
        class="card"
        class:rare
        class:off={!!why}
        class:big
        aria-pressed={pressed}
        aria-label={label}
        onclick={onpick}>{@render face()}</button
    >
{:else}
    <div
        class="card"
        class:rare
        class:off={!!why}
        class:big
        role="img"
        aria-label={label}
    >
        {@render face()}
    </div>
{/if}
