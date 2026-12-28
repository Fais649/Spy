<script lang="ts">
    // Energy: full, used this round, or still locked (later rounds).
    let { left, total, max }: { left: number; total: number; max: number; next?: number } =
        $props();
    const locked = $derived(max - total);
</script>

<div
    class="gems"
    role="img"
    aria-label="Energy: {left} of {total} left{locked
        ? `, ${locked} more in later rounds`
        : ''}"
>
    <div class="gemrow" aria-hidden="true">
        {#each Array.from({ length: max }) as _, i (i)}<i
                class="gem {i < left ? 'full' : i < total ? 'used' : 'locked'}"
            ></i>{/each}
    </div>
    <small aria-hidden="true"
        >Energy {left} of {total}{locked
            ? ` · ${locked} more in later rounds`
            : ''}</small
    >
</div>
