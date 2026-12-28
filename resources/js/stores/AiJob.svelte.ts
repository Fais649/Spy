import { LARGE_MODEL, modelFor, SmallerModel } from '@/services/aiChoice';
import { ai, aiCapability } from '@/services/AiEngine';
import type { AiCapability, ModelLoadProgress } from '@/services/AiEngine';
import { AiTries } from '@/services/aiTries';
import { api } from '@/services/api';
import { CalmTime } from '@/spy/aiText';
import type { AiStatus } from '@/spy/aiText';

// This page's part in running the AI. It tells the server every few seconds what the device can do and how far it is,
// and hears which one device of the room has the job (see AiDevices on the server). Only that device loads the AI.
type State = 'idle' | 'loading' | 'starting' | 'ready' | 'failed';

/** Loading without any progress for this long has failed; the server waits a little longer before it moves the job. */
const STUCK_MS = 60_000;
/** Starting the engine shows no progress, so it gets more time. */
const START_MS = 240_000;

export interface AiJobHooks {
    /** The status of the room changed or my own state did. */
    changed: () => void;
    /** For the server's log. */
    log: (event: 'started' | 'ready' | 'failed', reason?: string) => void;
    /** The model the host picked, and whether that is known yet. */
    model: () => { id: string; known: boolean };
}

export class AiJob {
    status = $state<AiStatus | null>(null);
    can = $state<AiCapability | null>(null);
    state = $state<State>('idle');
    /** The device with the job cannot run the picked large model and uses the small one. */
    smaller = $state(false);
    /** When this device began to load (ms), for the log. */
    startedAt: number | null = null;

    private room = '';
    private hooks: AiJobHooks | null = null;
    /** Tells this page from another open page of the same player (a duplicated tab has the same player id). */
    private page = Math.random().toString(36).slice(2, 14);
    private tries = new AiTries(this.page);
    private looked: Promise<void> | null = null;
    private percent: number | null = null;
    private secondsLeft: number | null = null;
    private bytes = 0;
    private movedAt = 0;
    private failedTry = 0;
    /** The model that is loaded or loading here. */
    private model = '';
    /** The large model came whole but did not start here: the small one is used until the host picks again. */
    private broken: string | null = null;
    private difference = new SmallerModel();
    private run = 0;
    private asking = false;
    private lastAsk = 0;
    private timer: ReturnType<typeof setInterval> | null = null;

    start(room: string, hooks: AiJobHooks) {
        this.room = room;
        this.hooks = hooks;

        if (this.timer) {
            return;
        }

        this.timer = setInterval(() => this.tick(), 1000);
        // The AI's own thread keeps time also while this page is in the background, where timers nearly stop.
        ai.onTick = () => this.tick();
        window.addEventListener('pagehide', () => {
            this.tries.end();
            void api.aiClosing(this.room, this.page).catch(() => {});
        });
        window.addEventListener('pageshow', () => {
            this.noteTry();
            void this.report();
        });
        void this.report();
    }

    /** The model this device uses or would use: the picked one, or the small one when it cannot run that. */
    get using(): string {
        return this.state === 'idle' ? this.fitting() : this.model;
    }

    private fitting(): string {
        return modelFor(
            this.hooks?.model().id ?? '',
            this.can,
            (navigator as { deviceMemory?: number }).deviceMemory,
            this.broken ?? this.tries.crashed,
        );
    }

    get ready() {
        return this.status?.state === 'ready';
    }
    /** The AI's answer can still come soon: its device has the AI, or is about to. */
    get coming() {
        const s = this.status;

        // Not heard yet (this page has just loaded): it must not close the answers for everybody. The clock ends the wait.
        if (!s) {
            return true;
        }

        return (
            s.state === 'ready' ||
            s.state === 'starting' ||
            (s.state === 'loading' && (s.percent ?? 0) >= 90)
        );
    }

    /** A device has the job, maybe still loading: worth waiting for as long as the clock of the round runs. */
    get possible() {
        const state = this.status?.state;

        return state !== 'none' && state !== 'failed';
    }

    private tick() {
        const quiet = Date.now() - this.movedAt;

        if (
            (this.state === 'loading' && quiet > STUCK_MS) ||
            (this.state === 'starting' && quiet > START_MS)
        ) {
            this.fail('no progress');
        }

        const busy =
            this.state === 'loading' ||
            this.state === 'starting' ||
            this.status?.state !== 'ready';

        if (Date.now() - this.lastAsk >= (busy ? 2500 : 5000)) {
            void this.report();
        }
    }

    /** Tells the server how it stands here and takes over what it says. */
    async report(retry = false): Promise<void> {
        if (!this.hooks || (this.asking && !retry)) {
            return;
        }

        this.asking = true;
        this.lastAsk = Date.now();

        try {
            this.can ??= await aiCapability();
            await (this.looked ??= this.tries.look());
            const said = this.state;
            const status = await api.ai(this.room, {
                page: this.page,
                can: this.can,
                state: said,
                model: this.using,
                try: this.failedTry,
                percent: this.percent,
                seconds_left: this.secondsLeft,
                bytes: this.bytes,
                ...(retry ? { retry: true } : {}),
            });
            this.status = status;
            this.follow(status);
            this.compare();
        } catch {
            /* offline or the server restarts: the next report says it again */
        } finally {
            this.asking = false;
        }

        this.hooks.changed();
    }

    /** Somebody pressed "Try again". */
    async retry(): Promise<void> {
        await this.report(true);
    }

    /** The host picked this model by hand: a device where it crashed or did not start may try it once more. */
    pickedByHand(model: string) {
        if (model === LARGE_MODEL) {
            this.tries.pickedAgain();
            this.modelChanged();
        }
    }

    /** The host picked another model: the device with the job loads that one. */
    modelChanged() {
        this.broken = null;

        if (this.state !== 'idle' && this.model !== this.fitting()) {
            this.stop();
        }

        this.compare();

        void this.report();
    }

    private follow(status: AiStatus) {
        if (!status.yours) {
            // The job went to another device, or another page of mine has it: no second download.
            if (this.state === 'loading' || this.state === 'starting') {
                this.stop();
            }

            return;
        }

        if (this.state === 'failed' && status.try > this.failedTry) {
            this.state = 'idle';
        }

        if (this.state === 'idle' && this.hooks?.model().known) {
            void this.load(status.try);
        }
    }

    /** The large model can crash the whole page: noted from here until it is ready or has failed. */
    private noteTry() {
        if (
            this.model === LARGE_MODEL &&
            (this.state === 'loading' || this.state === 'starting')
        ) {
            this.tries.begin(this.model);
        }
    }

    private stop() {
        this.run++;
        this.tries.end();
        ai.cancel();
        this.state = 'idle';
        this.percent = this.secondsLeft = null;
        this.bytes = 0;
    }

    private async load(attempt: number) {
        const run = ++this.run;
        const time = new CalmTime();
        this.model = this.fitting();
        this.failedTry = attempt;
        this.state = 'loading';
        this.percent = this.secondsLeft = null;
        this.bytes = 0;
        this.movedAt = this.startedAt = Date.now();
        this.noteTry();
        this.hooks!.log('started');
        ai.setProgressCallback((p: ModelLoadProgress) => {
            if (run !== this.run || p.status !== 'loading') {
                return;
            }

            if (p.loaded > this.bytes || p.starting) {
                this.movedAt = Date.now();
            }

            this.bytes = Math.max(this.bytes, Math.round(p.loaded));

            if (p.starting) {
                this.state = 'starting';

                return this.showMine();
            }

            if (!p.total || !p.loaded) {
                return;
            }

            this.percent = Math.min(
                99,
                Math.floor((this.bytes / p.total) * 100),
            );
            this.secondsLeft = time.add(this.bytes, p.total, Date.now());
            this.showMine();
        });

        try {
            await ai.load(this.model);

            if (run !== this.run) {
                return;
            }

            this.state = 'ready';
            this.tries.end();
            this.hooks!.log('ready');
        } catch (e) {
            if (run !== this.run) {
                return;
            }

            console.error('[AiJob] the AI did not load', e);
            this.fail(e instanceof Error ? e.message : String(e));

            return;
        }

        void this.reportSoon();
    }

    private fail(reason: string) {
        // The large model is here but does not start: this device cannot run it. The small one, before the job moves on.
        if (this.state === 'starting' && this.model === LARGE_MODEL) {
            this.hooks?.log('failed', reason);
            this.broken = this.model;
            this.stop();
            void this.load(this.failedTry);
            this.compare();
            this.showMine();
            void this.reportSoon();

            return;
        }

        this.run++;
        this.tries.end();
        ai.cancel();
        this.state = 'failed';
        this.percent = this.secondsLeft = null;
        this.hooks?.log('failed', reason);
        void this.reportSoon();
    }

    /** At once, also when a report is on its way (that one still carries the old state). */
    private async reportSoon() {
        while (this.asking) {
            await new Promise((r) => setTimeout(r, 100));
        }

        await this.report();
    }

    private compare() {
        this.smaller = this.difference.add(
            this.hooks?.model().id ?? '',
            this.status?.yours ? this.using : this.status?.model,
            !!this.status?.yours,
            Date.now(),
        );
    }

    /** The loading device sees its own numbers at once, the others with their next report. */
    private showMine() {
        if (!this.status?.yours) {
            return;
        }

        this.status.state = this.state === 'starting' ? 'starting' : 'loading';
        this.status.percent = this.percent;
        this.status.seconds_left = this.secondsLeft;
    }
}

export const aiJob = new AiJob();
