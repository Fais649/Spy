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
    }: {
        placeholder: string;
        label: string;
        value?: string;
        onsend: (text: string) => void;
        ontype?: () => void;
        min?: number;
        max?: number;
    } = $props();

    const words = $derived(value.trim() ? value.trim().split(/\s+/).length : 0);
    const ok = $derived(words >= min && words <= max);
    const said = $derived(
        words
            ? `${words} ${words === 1 ? 'word' : 'words'}${words < min ? `, at least ${min}` : words > max ? `, at most ${max}` : ''}`
            : '',
    );
    // A tap on Send with too few or too many words says what is missing instead of doing nothing.
    let tried = $state(false);
    const hint = $derived(
        !tried || ok
            ? ''
            : words < min
              ? words === 0
                  ? `Write at least ${min} words.`
                  : `${min - words} more ${min - words === 1 ? 'word' : 'words'}: at least ${min}.`
              : `${words - max} ${words - max === 1 ? 'word' : 'words'} too many: at most ${max}.`,
    );
    function send() {
        if (ok) {
            tried = false;
            onsend(value.trim().replace(/\s+/g, ' '));
        } else tried = true;
    }
</script>

{#if hint}<p class="hint" role="alert">{hint}</p>{/if}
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
    <button
        class="circ s solid"
        type="button"
        aria-label={label}
        title={label}
        class:wait={!ok}
        aria-disabled={!ok}
        onclick={send}><Icon name="send" /></button
    >
</label>
<div class="words" class:too={words > max} id="wc">
    {#each Array.from({ length: max }) as _, i (i)}<i
            class:opt={i >= min}
            class:on={i < words}
        ></i>{/each}
    <svg
        class="over"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg
    >
    <span class="sr" aria-live="polite">{said}</span>
</div>
