<script lang="ts">
    // Starts the game, or says in one word what it waits for; the tip over it says it in full on hover, focus and tap.
    import { onDestroy } from 'svelte';
    import type { Snippet } from 'svelte';
    import { word } from './dotArt';
    import DotArt from './DotArt.svelte';
    import Tip from './Tip.svelte';

    let {
        text,
        ready,
        label,
        onpress,
        children,
    }: {
        /** START, WAITING or LOADING with the percentage. */
        text: string;
        ready: boolean;
        /** For screen readers: what the button does, and what it waits for. */
        label: string;
        onpress: () => void;
        /** The words of the tip. */
        children: Snippet;
    } = $props();

    let tapped = $state(false);
    let timer: ReturnType<typeof setTimeout> | undefined;
    onDestroy(() => clearTimeout(timer));
</script>

<div class="wt">
    <button
        class="startbtn"
        class:ready
        type="button"
        aria-disabled={!ready}
        aria-label={label}
        onclick={() => {
            onpress();

            if (!ready) {
                tapped = true;
                clearTimeout(timer);
                timer = setTimeout(() => (tapped = false), 2000);
            }
        }}><DotArt art={word(text)} /></button
    >
    {#if !ready}<Tip shown={tapped}>{@render children()}</Tip>{/if}
</div>
