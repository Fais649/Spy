<script lang="ts">
    // The circle in the middle of a room before a game: how many are here, the code, and how to share it. All of it is
    // the button that shares.
    import { onDestroy } from 'svelte';
    import { ART, word } from './dotArt';
    import DotArt from './DotArt.svelte';
    import Tip from './Tip.svelte';

    let {
        code,
        players,
        places,
    }: { code: string; players: number; places: number } = $props();

    /** What has just been done with the link, for about two seconds. */
    let done = $state<'copied' | 'shared' | 'failed' | null>(null);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const url = $derived(`${location.origin}/rooms/${code}`);
    const letters = $derived(word(code));
    const spelled = $derived(code.split('').join(' '));

    function say(what: typeof done, ms = 1800) {
        done = what;
        clearTimeout(timer);
        timer = setTimeout(() => (done = null), ms);
    }
    async function share() {
        try {
            if (navigator.share && matchMedia('(pointer: coarse)').matches) {
                await navigator.share({ title: 'Spy', url });
                say('shared');
            } else {
                await navigator.clipboard.writeText(url);
                say('copied');
            }
        } catch (e) {
            // Closing the share sheet is no error.
            if ((e as Error)?.name !== 'AbortError') {
                say('failed', 6000);
            }
        }
    }
    onDestroy(() => clearTimeout(timer));
</script>

<button
    class="hub"
    type="button"
    aria-label="Share invite link for room {spelled}. {players} of {places} players are here."
    onclick={share}
>
    <span class="here"
        ><DotArt art={word(`${players}/${places}`)} pitch={2.2} /></span
    >
    <DotArt
        art={letters}
        pitch={Math.min(92 / 15, 120 / letters[0].length)}
        r={0.43}
    />
    <span class="do"
        ><DotArt
            art={done && done !== 'failed' ? ART.tick : ART.share}
            pitch={4}
            r={0.43}
        /></span
    >
</button>
<Tip below shown={done !== null}>
    {#if done === 'failed'}<b>That did not work</b>Send this address: {url}
    {:else if done}<b>Link {done}</b>Send it to your friends
    {:else}<b>Invite players</b>Share the link to room {code}{/if}
</Tip>
<span class="sr" role="status"
    >{done === 'failed'
        ? `That did not work. Send this address: ${url}`
        : done
          ? `Link ${done}`
          : ''}</span
>
