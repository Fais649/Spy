// Remembers in the browser that this page is loading the large model. A page that crashes cannot take its note back, so
// the next page finds it and takes the small model: with the kept choice it would crash again and again.

const TRY = 'spyAiTry:';
const CRASHED = 'spyAiCrashed';

type Notes = Pick<
    Storage,
    'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'
>;
/** The browser's locks: a page holds one as long as it lives, also while it hangs, and loses it when it crashes. */
type Locks = Pick<LockManager, 'request' | 'query'>;

export class AiTries {
    constructor(
        private page: string,
        private notes: () => Notes = () => localStorage,
        private locks: Locks | undefined = globalThis.navigator?.locks,
    ) {}

    /** Once, before this page loads any model: a note whose page no longer lives was left by a crash. */
    async look(): Promise<void> {
        const alive = await this.living();
        this.safely((notes) => {
            const left = Array.from({ length: notes.length }, (_, i) =>
                notes.key(i),
            ).filter((key) => key?.startsWith(TRY)) as string[];

            for (const key of left) {
                if (alive.has(key)) {
                    continue;
                }

                notes.setItem(CRASHED, notes.getItem(key) ?? '');
                notes.removeItem(key);
            }
        });
    }

    /** The model that crashed this device last, until the host picks it again by hand. */
    get crashed(): string | null {
        return this.safely((notes) => notes.getItem(CRASHED)) || null;
    }

    begin(model: string): void {
        this.safely((notes) => notes.setItem(TRY + this.page, model));
    }

    /** Ready, failed in the normal way, stopped, or the page is left. */
    end(): void {
        this.safely((notes) => notes.removeItem(TRY + this.page));
    }

    pickedAgain(): void {
        this.safely((notes) => notes.removeItem(CRASHED));
    }

    /** The other open pages of this browser; none when it cannot say (then a note counts as a crash). */
    private async living(): Promise<Set<string>> {
        try {
            const locks = this.locks!;
            await new Promise<void>((held, refused) => {
                // Held until the page is gone: this promise never ends.
                locks
                    .request(TRY + this.page, () => {
                        held();

                        return new Promise<never>(() => {});
                    })
                    .catch(refused);
            });

            return new Set(
                (await locks.query()).held?.map((lock) => lock.name ?? ''),
            );
        } catch {
            return new Set();
        }
    }

    private safely<T>(use: (notes: Notes) => T): T | null {
        try {
            return use(this.notes());
        } catch {
            return null; // no storage: then no choice is kept either
        }
    }
}
