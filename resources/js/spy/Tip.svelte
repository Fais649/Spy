<script lang="ts">
    // The small box of words over or under a button. It shows on hover and keyboard focus of the button right before it
    // (spy.css), and for two seconds after a tap (`shown`). Its words belong to the button's own label or description.
    import type { Snippet } from 'svelte';

    let {
        shown = false,
        below = false,
        id,
        children,
    }: {
        shown?: boolean;
        below?: boolean;
        id?: string;
        children: Snippet;
    } = $props();
</script>

<div class="tip" class:shown class:below {id} role="tooltip">
    {@render children()}
</div>
