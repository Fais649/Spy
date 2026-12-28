<script lang="ts">
    // Start: the eye, an empty table, a new room or a code.
    import { page } from '@inertiajs/svelte';
    import { onMount } from 'svelte';
    import Icon from '@/spy/Icon.svelte';
    import type { Matrix } from '@/spy/matrix';
    import { angleAt, MAX_PLAYERS } from '@/spy/seats';
    import type { SeatView } from '@/spy/seats';
    import Stage from '@/spy/Stage.svelte';

    const ALPHABET = /[^ACDEFGHJKLMNPQRTUVWXY34679]/;
    const NOTES: Record<string, string> = {
        'old-link': 'That link is from the old Spy. Rooms have codes now.',
        'no-room': 'No room with that code.',
    };

    let matrix: Matrix | null = $state(null);
    let code = $state('');
    let form: HTMLFormElement;
    const csrf =
        document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')
            ?.content || '';
    const notice = $derived(
        NOTES[(page.props as any).notice as string] ?? null,
    );
    const seats: SeatView[] = Array.from({ length: MAX_PLAYERS }, (_, i) => ({
        key: `e${i}`,
        angle: angleAt(i, MAX_PLAYERS),
        state: 'empty',
        label: 'free seat',
    }));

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

<main class="col">
    <Stage {seats} spin bind:matrix />
    <div class="panel">
        <h1>Spy</h1>
        <p class="line">One answer is not human.</p>
        {#if notice}<p class="err" role="status">{notice}</p>{/if}
        <form bind:this={form} method="post" action="/rooms">
            <input type="hidden" name="_token" value={csrf} />
            <button class="pill solid wide" type="submit"
                ><Icon name="plus" />New room</button
            >
        </form>
        <div class="row">
            <label class="field code wide">
                <input
                    maxlength="4"
                    autocomplete="off"
                    autocapitalize="characters"
                    spellcheck="false"
                    placeholder="code"
                    aria-label="Room code"
                    value={code}
                    oninput={typed}
                    onkeydown={(e) => e.key === 'Enter' && join()}
                />
                <button
                    class="circ s solid"
                    type="button"
                    aria-label="Join room"
                    title="Join room"
                    disabled={code.length < 4}
                    onclick={join}><Icon name="arrow" /></button
                >
            </label>
        </div>
        {#if code.length === 4 && ALPHABET.test(code)}<p class="note">
                Codes never use 0 O 1 I 5 S 2 Z 8 B.
            </p>{/if}
    </div>
</main>
