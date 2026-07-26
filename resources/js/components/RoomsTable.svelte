<script lang="ts">
    import { Button } from '@/components/ui/button/index';
    import { buttonVariants } from '@/components/ui/button';
    import * as Table from '@/components/ui/table/index';
    import { Link } from '@inertiajs/svelte';
    import { ChevronDown, ChevronUp } from 'lucide-svelte';
    import { type Room } from '@/types/models';

    interface Props {
        rooms: Room[];
    }

    let { rooms = [] }: Props = $props();
    type SortKey = keyof Room;
    type SortOrder = 'asc' | 'desc';

    let sortKey = $state<SortKey>('id');
    let sortOrder = $state<SortOrder>('desc');

    function toggleSort(key: SortKey) {
        if (sortKey == key) {
            sortOrder = sortOrder == 'asc' ? 'desc' : 'asc';
            return;
        }

        sortKey = key;
        sortOrder = 'asc';
    }

    let sortedRooms = $derived(
        [...rooms].sort((a, b) => {
            const valA = a[sortKey] ?? 0;
            const valB = b[sortKey] ?? 0;
            if (valA > valB) return sortOrder === 'asc' ? 1 : -1;
            if (valB > valA) return sortOrder === 'asc' ? -1 : 1;
            return 0;
        }),
    );
</script>

{#snippet sortHead(sKey: SortKey, label: string)}
    <Table.Head>
        <Button
            class="text-xl"
            variant="ghost"
            onclick={() => toggleSort(sKey)}
        >
            {label}
            {#if sortOrder == 'asc'}
                <ChevronDown
                    class={sortKey == sKey ? 'opacity-50' : 'opacity-0'}
                />
            {:else}
                <ChevronUp
                    class={sortKey == sKey ? 'opacity-50' : 'opacity-0'}
                />
            {/if}
        </Button>
    </Table.Head>
{/snippet}

<div class="border-2 rounded-lg p-2">
    <Table.Root>
        <Table.Header>
            {@render sortHead('id', '_id')}
            {@render sortHead('name', '_name')}
            {@render sortHead('user_count', '_players')}
        </Table.Header>
        <Table.Body>
            {#each sortedRooms as room}
                <Table.Row>
                    <Table.Cell>{room.id}</Table.Cell>
                    <Table.Cell>{room.name}</Table.Cell>
                    <Table.Cell>{room.user_count ?? 0}</Table.Cell>
                    <Table.Cell class="text-right">
                        <Link
                            href={`/rooms/${room.slug}`}
                            class={buttonVariants({ variant: 'outline' })}
                        >
                            Join
                        </Link>
                    </Table.Cell>
                </Table.Row>
            {/each}
        </Table.Body>
    </Table.Root>
</div>
