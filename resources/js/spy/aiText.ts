// What the lobby says about loading the AI, in words, and the calm time left. Everybody in the room reads the same.

/** What the server tells every page about the one device that runs the AI (see AiDevices on the server). */
export interface AiStatus {
    /** The player whose device has the job; null when no device can do it. */
    device: string | null;
    /** none: no device here can run the AI. failed: every device that could has failed. */
    state: 'none' | 'loading' | 'starting' | 'ready' | 'failed';
    percent: number | null;
    seconds_left: number | null;
    /** Whose device had the job before, when it moved, and why it moved. */
    before: string | null;
    why: 'gone' | 'failed' | null;
    /** Goes up with every "Try again". */
    try: number;
    /** This page has the job. */
    yours: boolean;
}

/**
 * Seconds left for a download, made to be read: nothing until there is something to go by, then whole minutes that
 * change only when the estimate has been clearly somewhere else for some seconds.
 */
export class CalmTime {
    private samples: { at: number; bytes: number }[] = [];
    private first: number | null = null;
    private shown: number | null = null;
    private offSince: number | null = null;

    /** Bytes loaded so far at this moment (ms). Returns 30 for "less than a minute", else a multiple of 60, or null. */
    add(bytes: number, total: number, at: number): number | null {
        this.first ??= at;
        const last = this.samples.at(-1);

        if (!last || at - last.at >= 500) {
            this.samples.push({ at, bytes });
        }

        // The speed of the last 20 s: one short pause does not count much.
        while (this.samples.length > 2 && at - this.samples[1].at > 20_000) {
            this.samples.shift();
        }

        const from = this.samples[0];

        if (at - this.first < 5000 || bytes <= from.bytes) {
            return this.shown;
        }

        const left =
            ((total - bytes) * (at - from.at)) / (bytes - from.bytes) / 1000;
        const minutes = left / 60;
        const now = this.shown === null ? null : this.shown / 60;
        const near = minutes < 0.75 ? 0.5 : Math.round(minutes);
        const up = now !== null && minutes > now * 1.25 + 0.6;
        const down = now !== null && minutes < now - (now > 1 ? 0.7 : 0.4);

        if (now === null) {
            this.shown = near * 60;
        } else if (!up && !(down && near < now)) {
            this.offSince = null;
        } else if (at - (this.offSince ??= at) >= (up ? 8000 : 3000)) {
            this.shown = near * 60;
            this.offSince = null;
        }

        return this.shown;
    }
}

export function timeWords(seconds: number | null): string {
    if (seconds === null) {
        return '';
    }

    if (seconds < 60) {
        return 'less than a minute';
    }

    const minutes = Math.round(seconds / 60);

    if (minutes > 60) {
        return 'more than an hour';
    }

    return `about ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`;
}

/** The sentences about the AI for the lobby; empty when there is nothing to say yet. `name` gives a player's name. */
export function aiLine(
    status: AiStatus | null,
    me: string,
    name: (id: string) => string,
): string {
    if (!status) {
        return '';
    }

    const mine = status.device === me;
    const where = mine
        ? 'this computer'
        : status.device
          ? `${name(status.device)}'s computer`
          : '';
    // Said while it matters: until the new device is ready.
    let moved = '';

    if (status.before && status.device && status.state !== 'ready') {
        const old =
            status.before === me
                ? 'this computer'
                : `${name(status.before)}'s computer`;
        moved =
            status.why === 'failed'
                ? `The AI could not load on ${old}. Now ${where} loads it. `
                : `${old[0].toUpperCase()}${old.slice(1)} is gone. Now ${where} loads the AI. `;
    }

    switch (status.state) {
        case 'none':
            return 'The AI needs a computer: someone has to join from one. Phones play without it.';
        case 'failed':
            return 'The AI could not load. Try again, or let someone join from another computer.';
        case 'ready':
            return 'The AI is ready.';
        case 'starting':
            return `${moved}The AI is loaded and starts now.`;
        case 'loading': {
            if (status.percent === null) {
                return `${moved || (mine ? '' : `On ${where}: `)}${moved || mine ? 'Loading' : 'loading'} the AI…`;
            }

            const time = timeWords(status.seconds_left);

            return `${moved}Loading the AI${moved || mine ? '' : ` on ${where}`}: ${status.percent} %${time ? `, ${time}` : ''}`;
        }
    }
}
