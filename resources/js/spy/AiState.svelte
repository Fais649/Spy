<script lang="ts">
    // How far the room's one AI device is, in words, and "Try again" when it failed. Used in the lobby above the start
    // button and on the results while the next round waits. Everything there is to show is in aiJob.status (AiStatus in
    // aiText.ts: device, state, percent, seconds_left, before, why); the sentences are aiLine() there. Needs nothing
    // from the page but the names, so it can be replaced as a whole.
    import { aiJob } from '@/stores/AiJob.svelte';
    import { aiLine } from './aiText';
    import Icon from './Icon.svelte';

    let { me, nameOf }: { me: string; nameOf: (id: string) => string } =
        $props();

    const words = $derived(aiLine(aiJob.status, me, nameOf));
    const failed = $derived(aiJob.status?.state === 'failed');
    let retrying = $state(false);

    async function retry() {
        retrying = true;
        await aiJob.retry();
        retrying = false;
    }
</script>

{#if words}
    <div class="aistate" class:bad={failed}>
        <p>{words}</p>
        {#if failed}
            <button
                class="pill"
                type="button"
                disabled={retrying}
                onclick={retry}><Icon name="retry" />Try again</button
            >
        {/if}
    </div>
{/if}
