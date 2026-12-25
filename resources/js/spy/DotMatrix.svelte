<script lang="ts">
    // The living material: one round dot matrix. The parent drives it through `matrix` (show, pulse, gaze …).
    import { onDestroy, onMount } from 'svelte';
    import { Matrix, destroyMatrix } from './matrix';

    let { matrix = $bindable(null), n = 31 }: { matrix?: Matrix | null; n?: number } = $props();
    let canvas: HTMLCanvasElement;

    onMount(() => {
        matrix = new Matrix(canvas, { n });
    });
    onDestroy(() => {
        if (matrix) destroyMatrix(matrix);
    });
</script>

<div class="matrix"><canvas bind:this={canvas} aria-hidden="true"></canvas></div>
