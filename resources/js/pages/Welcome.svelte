<script lang="ts">
    import RoomsTable from '@/components/RoomsTable.svelte';
    import { Button } from '@/components/ui/button/index';
    import * as Card from '@/components/ui/card/index';
    import * as Field from '@/components/ui/field/index';
    import Input from '@/components/ui/input/Input.svelte';
    import { type Room } from '@/types/models';
    import { Form } from '@inertiajs/svelte';

    interface Props {
        rooms: Room[];
    }

    let { rooms = [] }: Props = $props();
    let showRoom = $state(false);
</script>

<div class="px-16 py-12">
    <div class="flex justify-between w-full py-4">
        <h1 class="text-xl">Rooms</h1>
        {#if !showRoom}
            <Button class="ml-4" onclick={() => (showRoom = !showRoom)}
                >New Room</Button
            >
        {/if}
    </div>

    {#if showRoom}
        <Form
            disableWhileProcessing
            resetOnSuccess
            resetOnError
            action="/rooms"
            method="post"
        >
            <Card.Card class="p-4 my-4">
                <Card.CardTitle>New Room</Card.CardTitle>
                <Card.CardContent>
                    <Field.Group>
                        <Field.Field>
                            <Field.Label>Name</Field.Label>
                            <Input type="text" name="name">Name</Input>
                        </Field.Field>

                        <Field.Field orientation="horizontal">
                            <Button
                                variant="destroy"
                                onclick={() => (showRoom = !showRoom)}
                                >Cancel</Button
                            >
                            <Button type="submit">Create Room</Button>
                        </Field.Field>
                    </Field.Group>
                </Card.CardContent>
            </Card.Card>
        </Form>
    {/if}
    <RoomsTable {rooms} />
</div>
