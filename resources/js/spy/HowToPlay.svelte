<script lang="ts">
    // The game in four steps. They must stay true for all three ways to guess (app/Game/Scoring.php).
    import { onMount } from 'svelte';
    import { ART, word } from './dotArt';
    import DotArt from './DotArt.svelte';

    let { onclose }: { onclose: () => void } = $props();
    let dialog: HTMLDialogElement;
    const STEPS = [
        ['Get a question', 'Drawn at random or written by a player.'],
        [
            'Write an answer',
            'The AI secretly writes one too. The asker does not.',
        ],
        [
            'Spot the AI',
            'Pick the answer that is not human. In One guesses, only the asker picks.',
        ],
        [
            'Score',
            '1 point for finding the AI, and 1 for each player who picks your answer.',
        ],
    ];
    onMount(() => dialog.showModal());
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -- Escape closes a dialog by itself -->
<dialog
    class="rules"
    bind:this={dialog}
    {onclose}
    aria-labelledby="rules-title"
    onclick={(e) => e.target === dialog && dialog.close()}
>
    <div>
        <h2 id="rules-title">How to play</h2>
        <button
            class="ib"
            type="button"
            aria-label="Close"
            title="Close"
            onclick={() => dialog.close()}
            ><DotArt art={ART.close} pitch={3.2} r={0.43} /></button
        >
        <ol>
            {#each STEPS as [title, text], i (title)}
                <li>
                    <span><DotArt art={word(String(i + 1))} pitch={3.4} /></span
                    ><span><b>{title}</b>{text}</span>
                </li>
            {/each}
        </ol>
    </div>
</dialog>
