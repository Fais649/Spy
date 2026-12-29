<script lang="ts">
    // A word or a small picture in dots, in the colour of the text around it. Without `label` it is decoration.
    import type { Bits } from './dotArt';

    let {
        art,
        pitch = 3,
        r = 0.46,
        label,
    }: {
        art: Bits;
        /** Pixels from dot to dot. */
        pitch?: number;
        /** Radius of a dot, as a part of that. */
        r?: number;
        label?: string;
    } = $props();

    const w = $derived(art[0]?.length ?? 0);
    const h = $derived(art.length);
    /** One path of circles: far fewer elements than a circle for every dot. */
    const d = $derived(
        art
            .flatMap((row, y) =>
                row.map((dot, x) =>
                    dot
                        ? `M${(x + 0.5 - r).toFixed(2)} ${y + 0.5}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`
                        : '',
                ),
            )
            .join(''),
    );
</script>

{#if w}<svg
        class="dots"
        viewBox="0 0 {w} {h}"
        width={w * pitch}
        height={h * pitch}
        fill="currentColor"
        role={label ? 'img' : undefined}
        aria-label={label}
        aria-hidden={label ? undefined : 'true'}><path {d} /></svg
    >{/if}
