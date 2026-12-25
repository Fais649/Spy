<script lang="ts">
    // Text entry on the centre axis; words counted as dots: five rings to fill, five more allowed.
    import Icon from './Icon.svelte';

    let {
        placeholder,
        label,
        value = $bindable(''),
        onsend,
        ontype,
        min = 5,
        max = 10,
    }: { placeholder: string; label: string; value?: string; onsend: (text: string) => void; ontype?: () => void; min?: number; max?: number } = $props();

    const words = $derived(value.trim() ? value.trim().split(/\s+/).length : 0);
    const ok = $derived(words >= min && words <= max);
    const said = $derived(words ? `${words} ${words === 1 ? 'word' : 'words'}${words < min ? `, at least ${min}` : words > max ? `, at most ${max}` : ''}` : '');
    function send() {
        if (ok) onsend(value.trim().replace(/\s+/g, ' '));
    }
</script>

<label class="field">
    <textarea
        rows="1"
        maxlength="160"
        {placeholder}
        aria-label={placeholder}
        aria-describedby="wc"
        bind:value
        oninput={() => ontype?.()}
        onkeydown={(e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                send();
            }
        }}
    ></textarea>
    <button class="circ s solid" type="button" aria-label={label} title={label} disabled={!ok} onclick={send}><Icon name="send" /></button>
</label>
<div class="words" class:too={words > max} id="wc">
    {#each Array.from({ length: max }) as _, i (i)}<i class:opt={i >= min} class:on={i < words}></i>{/each}
    <svg class="over" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
    <span class="sr" aria-live="polite">{said}</span>
</div>
