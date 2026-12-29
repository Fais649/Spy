<script lang="ts">
    // Start: the eye, a new room or a code, and how to play.
    import { page } from '@inertiajs/svelte';
    import { onMount } from 'svelte';
    import { ART } from '@/spy/dotArt';
    import DotArt from '@/spy/DotArt.svelte';
    import { fit } from '@/spy/fit';
    import HowToPlay from '@/spy/HowToPlay.svelte';
    import type { Matrix } from '@/spy/matrix';
    import Stage from '@/spy/Stage.svelte';

    const ALPHABET = /[^ACDEFGHJKLMNPQRTUVWXY34679]/;
    const NOTES: Record<string, string> = {
        'old-link': 'That link is from the old Spy. Rooms have codes now.',
        'no-room': 'No room with that code.',
    };

    let matrix: Matrix | null = $state(null);
    let code = $state('');
    let rules = $state(false);
    const csrf =
        document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')
            ?.content || '';
    const notice = $derived(
        NOTES[(page.props as any).notice as string] ?? null,
    );
    const nothing = () => {};

    $effect(() => {
        matrix?.show('eye', { open: 1 });
    });
    onMount(() => {
        document.title = 'Spy';
    });

    function typed(e: Event) {
        const el = e.currentTarget as HTMLInputElement;
        code = el.value
            .toUpperCase()
            .replace(/[^A-Z0-9]/g, '')
            .slice(0, 4);
        el.value = code;
        matrix?.pulse(0, 1, 0.4);
    }
    function join() {
        if (code.length === 4) {
            window.location.href = `/rooms/${code}`;
        }
    }
</script>

<main
    class="col front start-page"
    use:fit={{ on: true, onscale: nothing }}
>
        <Stage size="room" bind:matrix />
        <div class="side">
            <h1>Spy</h1>
            <p class="line">One answer is not human.</p>
            {#if notice}<p class="err" role="status">{notice}</p>{/if}
            <form method="post" action="/rooms">
                <input type="hidden" name="_token" value={csrf} />
                <button class="hb solid" type="submit"
                    ><DotArt art={ART.plus} pitch={2.8} r={0.43} />New room</button
                >
            </form>
            <div class="hb">
                <input
                    maxlength="4"
                    autocomplete="off"
                    autocapitalize="characters"
                    spellcheck="false"
                    enterkeyhint="go"
                    placeholder="code"
                    aria-label="Room code"
                    value={code}
                    oninput={typed}
                    onkeydown={(e) => e.key === 'Enter' && join()}
                />
                {#if code.length === 4}<button
                        type="button"
                        aria-label="Join room"
                        title="Join room"
                        onclick={join}
                        ><DotArt art={ART.arrow} pitch={3.2} r={0.43} /></button
                    >{/if}
            </div>
            {#if code.length === 4 && ALPHABET.test(code)}<p
                    class="note"
                    role="status"
                >
                    Codes never use 0 O 1 I 5 S 2 Z 8 B.
                </p>{/if}
            <button class="ht" type="button" onclick={() => (rules = true)}
                ><DotArt art={ART.question} pitch={2.4} r={0.43} />How to play</button
            >
        </div>
</main>
{#if rules}<HowToPlay onclose={() => (rules = false)} />{/if}
