// Which AI model: the one the host picked, kept on this device, and what a device takes when it cannot run that one.
import type { AiCapability } from '@/services/AiEngine';

export const SMALL_MODEL = 'smollm2-360m-instruct';
export const LARGE_MODEL = 'gemma-3-1b-it';

const KEY = 'spyAiModel';

/** What this device's player picked last as the host; the small one when nothing (or an unknown model) is kept. */
export function keptModel(): string {
    try {
        return localStorage.getItem(KEY) === LARGE_MODEL
            ? LARGE_MODEL
            : SMALL_MODEL;
    } catch {
        return SMALL_MODEL;
    }
}

export function keepModel(id: string): void {
    try {
        localStorage.setItem(KEY, id);
    } catch {
        /* no storage: the choice lasts until the page closes */
    }
}

/**
 * The model this device loads when `wanted` is picked. The large one needs WebGPU (without it one answer takes longer
 * than a round) and 4 GB of memory, as far as the browser tells it; `broken`: it did not start here.
 */
export function modelFor(
    wanted: string,
    can: AiCapability | null,
    memory: number | undefined,
    broken: string | null = null,
): string {
    const large =
        wanted === LARGE_MODEL &&
        can === 'webgpu' &&
        (memory ?? 8) >= 4 &&
        broken !== LARGE_MODEL;

    return large ? LARGE_MODEL : SMALL_MODEL;
}

/** The room's pages hear of a new choice at different moments: only a difference that stays this long is told. */
const SETTLED_MS = 8000;

/** Whether the device with the job uses the small model although the large one is picked. */
export class SmallerModel {
    private since: number | null = null;

    /** `mine`: it is this device, which knows at once. */
    add(
        wanted: string,
        used: string | null | undefined,
        mine: boolean,
        at: number,
    ): boolean {
        if (wanted !== LARGE_MODEL || used !== SMALL_MODEL) {
            this.since = null;

            return false;
        }

        this.since ??= at;

        return mine || at - this.since >= SETTLED_MS;
    }
}
