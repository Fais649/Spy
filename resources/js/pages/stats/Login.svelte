<script lang="ts">
    // The analytics page's door: its own password, nothing else on it.
    import { page, router } from '@inertiajs/svelte';
    import Icon from '@/spy/Icon.svelte';

    let { closed = false }: { closed?: boolean } = $props();
    let password = $state('');
    let busy = $state(false);
    const error = $derived(
        (page.props.errors as Record<string, string> | undefined)?.password ??
            ((page.props.errors as Record<string, string> | undefined)
                ?.message as string | undefined),
    );

    function send() {
        if (!password || busy) return;
        busy = true;
        router.post(
            '/stats/login',
            { password },
            {
                onFinish: () => {
                    busy = false;
                    password = '';
                },
            },
        );
    }
</script>

<svelte:head><title>Spy · stats</title></svelte:head>

<main class="col">
    <h2>Spy stats</h2>
    {#if closed}
        <p class="line">This page is closed: no password is set.</p>
    {:else}
        <p class="line">Password</p>
        <form
            class="field"
            style="max-width:320px"
            onsubmit={(e) => {
                e.preventDefault();
                send();
            }}
        >
            <input
                type="password"
                aria-label="Password"
                autocomplete="current-password"
                bind:value={password}
            />
            <button
                class="circ s solid"
                class:wait={!password}
                type="submit"
                aria-label="Open the stats"
                title="Open"><Icon name="arrow" /></button
            >
        </form>
        {#if error}<p class="err" role="alert">
                {error.includes('Too many')
                    ? 'Too many tries. Wait a minute.'
                    : error}
            </p>{/if}
    {/if}
</main>
