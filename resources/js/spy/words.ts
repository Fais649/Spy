// Answer lengths, for people and the AI alike. One counting rule everywhere: words are runs of non-space characters.
//
// The word limit (5 to 10 words) is a server setting (SPY_WORD_LIMIT, off by default). On: people's entry asks for
// 5 to 10 words and the AI's answer is held to the same range. Off: no limit on the page, and the AI keeps to the
// lengths people used in this game, so it does not stand out by length.

export const WORD_MIN = 5;
export const WORD_MAX = 10;
/** Off: the AI never writes more than this, whatever people wrote. */
export const AI_HARD_MAX = 15;
/** Off, first round (no answers yet): short, like most people answer a party question. */
export const FIRST_ROUND = { min: 2, max: 8 };

export function countWords(text: string): number {
    const t = text.trim();

    return t ? t.split(/\s+/).length : 0;
}

export function cutWords(text: string, n: number): string {
    return text.trim().split(/\s+/).slice(0, n).join(' ');
}

/** Words a cut answer should not end on (it would read as broken off). */
const DANGLING =
    /^(a|an|the|and|or|but|with|of|to|at|in|on|for|from|by|like|my|your|their|our|his|her|its|that|which|who|is|are|was|i|i'm|i'd|making|being|so|very|just|it|be|have|had|about|into|some|when|if|than)$/i;

/** Cut to at most `max` words, then drop words that would leave it hanging, keeping at least `min`. */
export function cutAnswer(text: string, max: number, min = 1): string {
    const words = text.trim().split(/\s+/).slice(0, max);
    while (
        words.length > min &&
        DANGLING.test(words.at(-1)!.replace(/[^\w']/g, ''))
    )
        words.pop();

    return words.join(' ').replace(/[,;:\-–]+$/, '');
}

export interface LengthRule {
    min: number;
    max: number;
    /** The length to ask the model for. */
    target: number;
}

/** The length the AI should keep to this round. */
export function lengthRule(
    limit: boolean,
    humanLengths: number[],
    rand: () => number = Math.random,
): LengthRule {
    const pick = (lo: number, hi: number) =>
        lo + Math.floor(rand() * (hi - lo + 1));

    if (limit) {
        return { min: WORD_MIN, max: WORD_MAX, target: pick(6, 9) };
    }

    const seen = humanLengths
        .filter((n) => n > 0)
        .map((n) => Math.min(n, AI_HARD_MAX));

    if (seen.length === 0) {
        return { ...FIRST_ROUND, target: pick(3, 6) };
    }

    return {
        min: Math.min(...seen),
        max: Math.max(...seen),
        target: seen[Math.floor(rand() * seen.length)],
    };
}

/** Stored answers for when the model keeps missing the length (2 to 10 words, so some fit any range). */
export const STORED_ANSWERS = [
    'no idea',
    'honestly, snacks',
    'probably a long nap',
    'something with way too much cheese',
    'my couch and a very old blanket',
    'i would panic and then make tea',
    'whatever my grandma would say, honestly that one',
    'asking for a friend who is definitely me',
    'i refuse to answer that without coffee first, sorry',
    'the same thing i always say when nobody is listening',
];

/** The model's text as one plain line: first line, no quotes or labels, spaces collapsed. */
export function cleanAnswer(raw: string): string {
    let t = (raw || '').trim().split(/\n/)[0] ?? '';
    t = t.replace(/^(answer|me)\s*:\s*/i, '');
    t = t.replace(/^["'“”‘’`]+|["'“”‘’`]+$/g, '');
    // A quote the model opened and never closed.
    if ((t.match(/["“”]/g) ?? []).length % 2) t = t.replace(/["“”]/g, '');

    return t.replace(/\s+/g, ' ').trim();
}

export interface Shaped {
    text: string;
    words: number;
    tries: number;
    /** 'model' as written, 'cut' to the upper bound, 'stored' a stored answer. */
    source: 'model' | 'cut' | 'stored';
}

/**
 * How often to ask for the right length. On the processor (no WebGPU) one try takes 12 to 19 seconds, and the third
 * rarely helps.
 */
export const aiTries = (webgpu: boolean): number => (webgpu ? 3 : 2);

/**
 * Asks the model up to `attempts` times for an answer within the rule's range; then cuts the best one down to the
 * upper bound, or (if every try was too short or empty) takes a stored answer that fits.
 */
export async function shapeAnswer(
    generate: (rule: LengthRule, again: boolean) => Promise<string>,
    rule: LengthRule,
    attempts = 3,
    rand: () => number = Math.random,
): Promise<Shaped> {
    let best = '';

    for (let i = 1; i <= attempts; i++) {
        let text = '';

        try {
            text = cleanAnswer(await generate(rule, i > 1));
        } catch {
            text = '';
        }

        const n = countWords(text);

        if (n >= rule.min && n <= rule.max) {
            return { text, words: n, tries: i, source: 'model' };
        }

        // Keep the try that is easiest to fix: a long one can be cut, a short one cannot grow.
        if (n > countWords(best)) {
            best = text;
        }
    }

    if (countWords(best) > rule.max) {
        const text = cutAnswer(best, rule.max, rule.min);

        return {
            text,
            words: countWords(text),
            tries: attempts,
            source: 'cut',
        };
    }

    const fits = STORED_ANSWERS.filter((s) => {
        const n = countWords(s);

        return n >= rule.min && n <= rule.max;
    });
    const text = fits.length
        ? fits[Math.floor(rand() * fits.length)]
        : cutWords(STORED_ANSWERS[STORED_ANSWERS.length - 1], rule.max);

    return { text, words: countWords(text), tries: attempts, source: 'stored' };
}
