<script lang="ts">
    // Says that this device has lost the room, for as long as it has. A short gap (screen lock, change of network) stays
    // quiet: the connection comes back by itself and catches up.
    import { onMount } from 'svelte';
    import Icon from './Icon.svelte';

    let { lost = $bindable(false) }: { lost?: boolean } = $props();
    const connection = () => (window as any).Echo?.connector?.pusher;

    function again() {
        connection()?.connect();
    }
    onMount(() => {
        let timer: ReturnType<typeof setTimeout> | undefined;
        const look = () => {
            const state = connection()?.connection?.state;
            const ok = navigator.onLine && (!state || state === 'connected');
            clearTimeout(timer);

            if (ok) {
                lost = false;
            } else if (!lost) {
                timer = setTimeout(() => (lost = true), 2000);
            }
        };
        const c = connection()?.connection;
        c?.bind('state_change', look);
        addEventListener('online', look);
        addEventListener('offline', look);
        look();

        return () => {
            clearTimeout(timer);
            c?.unbind('state_change', look);
            removeEventListener('online', look);
            removeEventListener('offline', look);
        };
    });
</script>

{#if lost}
    <div class="lost" role="alert">
        <span>No connection. Trying again.</span>
        <button class="pill" type="button" onclick={again}
            ><Icon name="retry" />Try now</button
        >
    </div>
{/if}
