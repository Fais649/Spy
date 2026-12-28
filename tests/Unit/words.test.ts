// Run with: bun test tests/Unit
import { expect, test } from 'bun:test';
import { aiTries, shapeAnswer } from '../../resources/js/spy/words';

const rule = { min: 5, max: 10, target: 6 };

/** A model that gives these texts one after another, and notes how it was asked. */
function model(...texts: string[]) {
    const asked: boolean[] = [];
    return {
        asked,
        say: async (_: unknown, again: boolean) => {
            asked.push(again);
            return texts[asked.length - 1] ?? 'tea';
        },
    };
}

test('three tries with WebGPU, two without', async () => {
    for (const [webgpu, tries] of [
        [true, 3],
        [false, 2],
    ] as const) {
        const m = model('tea', 'tea', 'tea', 'tea');
        const got = await shapeAnswer(m.say, rule, aiTries(webgpu), () => 0);
        expect(m.asked.length).toBe(tries);
        expect(got).toMatchObject({ tries, source: 'stored' });
    }
});

test('the first try is asked as before, only the others may vary', async () => {
    const m = model('tea', 'coffee', 'a cup of tea at night');
    const got = await shapeAnswer(m.say, rule, 3);
    expect(m.asked).toEqual([false, true, true]);
    expect(got).toEqual({
        text: 'a cup of tea at night',
        words: 6,
        tries: 3,
        source: 'model',
    });
});

test('a good first try is taken at once; a too long one is cut when the tries are used up', async () => {
    const good = model('a cup of tea at night');
    expect((await shapeAnswer(good.say, rule, 2)).tries).toBe(1);
    expect(good.asked).toEqual([false]);
    const long = 'one two three four five six seven eight nine ten eleven';
    const got = await shapeAnswer(model(long, long).say, rule, 2);
    expect(got).toMatchObject({ words: 10, source: 'cut' });
});
