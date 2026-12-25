<script lang="ts">
    import { ICONS } from './look';

    let { name, dots = 0 }: { name?: string; dots?: number } = $props();
    const grid = $derived(dots === 2 ? [8, 16] : [6, 12, 18]);
</script>

{#if dots}
    <svg viewBox="0 0 24 24" aria-hidden="true">
        {#each grid as y (y)}{#each grid as x (x)}<circle cx={x} cy={y} r={dots === 2 ? 2.6 : 2} fill="currentColor" />{/each}{/each}
    </svg>
{:else}
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true">
        <path d={ICONS[name ?? 'x']} />
    </svg>
{/if}
