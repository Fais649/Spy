<script lang="ts">
    // How far the room's one AI device is, in words, and "Try again" when it failed. Used in the lobby above the start
    // button and on the results while the next round waits. Everything there is to show is in aiJob.status (AiStatus in
    // aiText.ts: device, state, percent, seconds_left, before, why); the sentences are aiLine() there. The circle of the
    // lobby shows the same (matrix.ts, `fill`).
    import { aiJob } from '@/stores/AiJob.svelte';
    import { aiLine, smallerLine } from './aiText';
    import Icon from './Icon.svelte';
    import type { Look } from './look';
    import Orb from './Orb.svelte';

    let {
        me,
        nameOf,
        look,
    }: {
        me: string;
        nameOf: (id: string) => string;
        look: (id: string) => Look;
    } = $props();

    const ai = $derived(aiJob.status);
    const words = $derived(aiLine(ai, me, nameOf));
    const failed = $derived(ai?.state === 'failed');
    const loads = $derived(ai?.state === 'loading' || ai?.state === 'starting');
    let retrying = $state(false);

    async function retry() {
        retrying = true;
        await aiJob.retry();
        retrying = false;
    }
</script>

{#if words}
    <div class="aistate" class:bad={failed}>
        <p>
            {#if loads && ai?.device}<Orb
                    colors={look(ai.device).colors}
                    seed={look(ai.device).seed}
                />{/if}{words}
        </p>
        {#if aiJob.smaller}<p class="note">
                {smallerLine(ai, me, nameOf)}
            </p>{/if}
        {#if loads && ai?.device !== me}<p class="note">
                You have nothing to load.
            </p>{/if}
        {#if failed}
            <button
                class="pill solid"
                type="button"
                disabled={retrying}
                onclick={retry}><Icon name="retry" />Try again</button
            >
        {/if}
    </div>
{/if}
