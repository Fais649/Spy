<script lang="ts">
    // The end of a round with cards: the show (every played card turns over and does what it does to the answers), then
    // who wrote what, who picked what and where the points come from. All of it is the server's result.
    import { onDestroy, onMount } from 'svelte';
    import type { RoundResult } from '@/services/api';
    import { game } from '@/stores/GameStore.svelte';
    import type { Card } from './card';
    import { reasonText, stepsOf } from './cards';
    import type { CardRules, PointReason } from './cards';
    import Icon from './Icon.svelte';
    import { lookFor } from './look';
    import Orb from './Orb.svelte';
    import { Reveal } from './reveal';
    import type { Table } from './table.svelte';

    let {
        result,
        rules,
        table,
        nameOf,
        hostName,
        onstep,
        onnext,
    }: {
        result: RoundResult;
        rules: CardRules;
        table: Table;
        nameOf: (id: string | null | undefined, you?: string) => string;
        hostName: string;
        /** What the orbs show: nothing during the show, then the points of the round, then all points. */
        onstep: (step: 'show' | 'gain' | 'total') => void;
        onnext: () => void;
    } = $props();

    let list: HTMLElement;
    let told: HTMLElement;
    let showing = $state(true);
    let points = $state(false);
    let reveal: Reveal | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let again = $state(false);

    const me = $derived(game.localPlayer.id);
    const noAi = $derived(!result.answers.some((a) => a.author_id === 'AI'));
    const played = $derived((result.cards?.plays.length ?? 0) > 0);
    /** Said instead of silently giving nothing. */
    const foundInDisguise = $derived(
        (result.cards?.reasons[me] ?? []).some((r) => r.kind === 'disguised'),
    );
    const summary = $derived(
        noAi
            ? 'No AI this round: the device writing its answer dropped out.'
            : `${result.found} of ${result.voters.length} found the AI.${foundInDisguise ? ' You did, but in Disguise that gives no point.' : ''}`,
    );
    /** Where a player's points come from; many votes on the same answer are one line. */
    function reasonsOf(id: string): string[] {
        const same: Record<string, PointReason[]> = {};

        for (const r of result.cards?.reasons[id] ?? []) {
            const key =
                r.kind === 'taken'
                    ? `${r.author} ${r.named} ${r.points}`
                    : `${r.kind} ${r.voter}`;
            (same[key] ??= []).push(r);
        }

        return Object.values(same).map((all) => {
            const [first] = all;
            const points = all.reduce((sum, r) => sum + r.points, 0);
            const who = (voter: string) =>
                all.length > 1 && voter === 'all'
                    ? `${all.length} players`
                    : nameOf(voter);
            const r = all.length > 1 ? { ...first, voter: 'all' } : first;

            return `${signed(points)}: ${reasonText(r, id, me, who)}`;
        });
    }
    const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
    const look = (id: string) => lookFor(id, game.palettes[id]);
    const steps = $derived(
        stepsOf(result.cards!, rules.names, me, (id) => nameOf(id)),
    );

    async function run(live: boolean) {
        showing = true;
        points = false;
        onstep('show');

        if (!live) {
            reveal!.skip();
        }

        await reveal!.run();

        if (!reveal) {
            return;
        }

        showing = false;
        list.scrollTo({ top: 0, behavior: 'smooth' });
        // eslint-disable-next-line svelte/no-dom-manipulating -- this line is written by the reveal
        told.textContent = played ? `${summary} Tap any card.` : summary;

        for (const card of reveal.cards.values()) {
            card.el.onclick = () => read(card);
        }

        if (live && !again) {
            onstep('gain');
            timer = setTimeout(() => onstep('total'), 1600);
        } else {
            onstep('total');
        }
    }
    /** A card on the table, large, with what it did. */
    function read(card: Card) {
        const beat = reveal?.beatOf(card);

        if (!beat || showing) {
            return;
        }

        const was = table.held;
        put();

        if (was === card) {
            return;
        }

        reveal!.tell(beat);
        table.hold(card);
        card.front.live(true);
    }
    function put() {
        if (!table.held) {
            return;
        }

        table.held.front.live(false);
        table.hold(null);
        // eslint-disable-next-line svelte/no-dom-manipulating -- this line is written by the reveal
        told.textContent = `${summary} Tap any card.`;
    }
    function replay() {
        put();
        clearTimeout(timer);
        again = true;

        for (const c of reveal!.cards.values()) {
            c.el.onclick = null;
        }

        reveal!.rewind();
        showing = true;
        points = false;
        onstep('show');
        timer = setTimeout(() => run(true), 350);
    }

    onMount(() => {
        reveal = new Reveal(table, result, rules, list, told);
        run(game.resultLive);
    });
    onDestroy(() => {
        clearTimeout(timer);
        reveal?.stop();
        reveal = null;
    });
</script>

<p class="told" bind:this={told} aria-hidden={showing ? 'true' : undefined}>
    {played ? 'All cards on the table.' : 'Who wrote what.'}
</p>
<ul
    class="answers show"
    class:done={!showing}
    hidden={points}
    bind:this={list}
></ul>
{#if points}
    <ul class="pts">
        {#each game.players as p (p.id)}
            <li>
                <Orb colors={look(p.id).colors} seed={look(p.id).seed} />
                <span
                    ><b>{nameOf(p.id)}</b>
                    {#each reasonsOf(p.id) as line (line)}<small>{line}</small
                        >{:else}<small>No points</small>{/each}</span
                >
                <span class="p">{signed(result.points[p.id] ?? 0)}</span>
            </li>
        {/each}
    </ul>
{/if}
<div class="row">
    {#if showing}
        <button class="pill" type="button" onclick={() => reveal?.skip()}
            >Skip</button
        >
    {:else}
        {#if played}<button
                class="circ"
                type="button"
                aria-label="Watch again"
                title="Watch again"
                onclick={replay}><Icon name="retry" /></button
            >{/if}
        <button
            class="pill"
            type="button"
            aria-pressed={points}
            onclick={() => (points = !points)}
            >{points ? 'Answers' : 'Points'}</button
        >
        {#if game.localPlayer.isHost}
            <button class="pill solid" type="button" onclick={onnext}
                >{game.winners.length ? 'The winner' : 'Next round'}</button
            >
        {:else}
            <span class="pill still" role="status">Waiting for {hostName}</span>
        {/if}
    {/if}
</div>
<div class="sr" aria-live="polite">
    {summary}
    {#each steps as s (s.key)}{s.text}
    {/each}
</div>
