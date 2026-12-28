<script lang="ts">
    // How often the AI is caught, per question, for Fais. Caught = guesses that picked the AI's answer, out of all
    // guesses. Test games never count. Texts from players and browsers are shown as text (Svelte escapes them).
    import { router } from '@inertiajs/svelte';
    import Icon from '@/spy/Icon.svelte';

    type Totals = {
        plays: number;
        guesses: number;
        caught: number;
        rate: number | null;
    };
    type Q = Totals & {
        key: string;
        question: string;
        typed: boolean;
        enough: boolean;
        answers: {
            text: string | null;
            words: number | null;
            model: string | null;
            mode: string;
            caught: number;
            guesses: number;
            day: string;
        }[];
    };
    let {
        total,
        modes,
        days,
        questions,
        minPlays,
        cards,
        kinds,
        playedCards,
        viaProxy = false,
    }: {
        total: Totals;
        modes: (Totals & { mode: string })[];
        days: (Totals & { day: string })[];
        questions: Q[];
        minPlays: number;
        /** This page shows rounds with cards (else those without); the two are never mixed in one rate. */
        cards: boolean;
        kinds: { without: Totals; with: Totals };
        playedCards: (Totals & { card: string; name: string; times: number })[];
        viaProxy?: boolean;
    } = $props();

    const MODE: Record<string, string> = {
        one: 'One guesses',
        all: 'Everyone guesses',
        auto: 'Nobody asks',
    };
    let most = $state(true);
    const ranked = $derived(
        questions
            .filter((q) => q.enough)
            .sort((a, b) =>
                most
                    ? (b.rate ?? 0) - (a.rate ?? 0) || b.plays - a.plays
                    : (a.rate ?? 0) - (b.rate ?? 0) || b.plays - a.plays,
            ),
    );
    const few = $derived(
        questions.filter((q) => !q.enough).sort((a, b) => b.plays - a.plays),
    );
    const pct = (r: number | null) => (r === null ? 'no guesses' : `${r}%`);
</script>

<svelte:head><title>Spy · stats</title></svelte:head>

<main class="col stats">
    <div class="row" style="width:100%;justify-content:space-between">
        <h2>Spy stats</h2>
        {#if !viaProxy}<button
                class="circ s"
                type="button"
                aria-label="Log out"
                title="Log out"
                onclick={() => router.post('/stats/logout')}
                ><Icon name="leave" /></button
            >{/if}
    </div>
    <p class="note">
        Caught = guesses that picked the AI's answer, out of all guesses. Test
        games do not count. A question needs {minPlays} plays before it gets a rate.
    </p>

    <div class="seg" role="group" aria-label="Rounds with or without cards">
        {#each [false, true] as on (on)}
            {@const k = on ? kinds.with : kinds.without}
            <button
                type="button"
                aria-pressed={cards === on}
                onclick={() => router.get('/stats', on ? { cards: 1 } : {})}
                >{on ? 'With cards' : 'Without cards'}: {pct(k.rate)} ({k.plays})</button
            >
        {/each}
    </div>

    <section class="box">
        <h3>{cards ? 'Rounds with cards' : 'Rounds without cards'}</h3>
        <p class="big">{pct(total.rate)}</p>
        <p class="note">
            {total.caught} of {total.guesses} guesses caught the AI, in {total.plays}
            {total.plays === 1 ? 'round' : 'rounds'}.
        </p>
        <ul class="rows">
            {#each modes as m (m.mode)}
                <li>
                    <span>{MODE[m.mode] ?? m.mode}</span>
                    <span class="bar"><i style="width:{m.rate ?? 0}%"></i></span
                    >
                    <b>{pct(m.rate)}</b>
                    <small>{m.caught}/{m.guesses} · {m.plays} rounds</small>
                </li>
            {/each}
        </ul>
    </section>

    {#if cards}
        <section class="box">
            <h3>Cards played</h3>
            <ul class="rows">
                {#each playedCards as c (c.card)}
                    <li>
                        <span>{c.name}</span>
                        <span class="bar"
                            ><i style="width:{c.rate ?? 0}%"></i></span
                        >
                        <b>{c.times}×</b>
                        <small
                            >in {c.plays}
                            {c.plays === 1 ? 'round' : 'rounds'} · AI caught there:
                            {pct(c.rate)}</small
                        >
                    </li>
                {:else}
                    <li><span class="note">No card played yet.</span></li>
                {/each}
            </ul>
        </section>
    {/if}

    <section class="box">
        <h3>Over time</h3>
        <ul class="rows">
            {#each days as d (d.day)}
                <li>
                    <span>{d.day}</span>
                    <span class="bar"><i style="width:{d.rate ?? 0}%"></i></span
                    >
                    <b>{pct(d.rate)}</b>
                    <small>{d.caught}/{d.guesses} · {d.plays} rounds</small>
                </li>
            {:else}
                <li><span class="note">No rounds yet.</span></li>
            {/each}
        </ul>
    </section>

    <section class="box">
        <h3>Per question</h3>
        <div class="seg" role="group" aria-label="Sort the questions">
            <button
                type="button"
                aria-pressed={most}
                onclick={() => (most = true)}>Caught most</button
            >
            <button
                type="button"
                aria-pressed={!most}
                onclick={() => (most = false)}>Caught least</button
            >
        </div>
        <ol class="qs">
            {#each ranked as q (q.key)}
                <li>
                    <details>
                        <summary>
                            <span class="qt"
                                >{q.question}{#if q.typed}<small>
                                        (typed)</small
                                    >{/if}</span
                            >
                            <b>{pct(q.rate)}</b>
                            <small
                                >caught {q.caught} of {q.guesses} guesses · played
                                {q.plays}×</small
                            >
                        </summary>
                        {@render answers(q)}
                    </details>
                </li>
            {:else}
                <li class="note">No question has {minPlays} plays yet.</li>
            {/each}
        </ol>
        {#if few.length}
            <h3>Too few to say (under {minPlays} plays)</h3>
            <ul class="qs">
                {#each few as q (q.key)}
                    <li>
                        <details>
                            <summary>
                                <span class="qt"
                                    >{q.question}{#if q.typed}<small>
                                            (typed)</small
                                        >{/if}</span
                                >
                                <b class="few">too few to say</b>
                                <small
                                    >played {q.plays}× · caught {q.caught} of {q.guesses}</small
                                >
                            </summary>
                            {@render answers(q)}
                        </details>
                    </li>
                {/each}
            </ul>
        {/if}
    </section>
</main>

{#snippet answers(q: Q)}
    <ul class="ai">
        {#each q.answers as a, i (i)}
            <li>
                <span>{a.text ?? '(no AI answer)'}</span>
                <small
                    >{a.words ?? 0} words · {a.model ?? 'no model'} · {MODE[
                        a.mode
                    ] ?? a.mode} · caught {a.caught}/{a.guesses} · {a.day}</small
                >
            </li>
        {/each}
    </ul>
{/snippet}
