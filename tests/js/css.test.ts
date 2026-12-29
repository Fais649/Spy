import { readFileSync } from 'node:fs';
import { expect, test } from 'bun:test';

// All styles are global. The page before a game once had classes called `side` and `front`: the sides of a card have
// them too, and every card came out too wide.
test('the styles of the room and the start page do not reach the cards', () => {
    const css = readFileSync('resources/css/spy.css', 'utf8');
    const start = css.indexOf('The room before a game, and the start page');
    expect(start).toBeGreaterThan(0);
    const classes = (text: string) =>
        new Set(
            [...text.matchAll(/\.([a-z][\w-]*)/gi)].map((match) => match[1]),
        );
    const room = classes(css.slice(start).replace(/\/\*[\s\S]*?\*\//g, ''));
    const card = readFileSync('resources/js/spy/card.ts', 'utf8');
    const used = [...card.matchAll(/class(?:Name)?\s*=\s*["'`]([^"'`]+)/g)]
        .flatMap((match) => match[1].split(/\s+/))
        .filter((name) => /^[a-z][\w-]*$/i.test(name));
    expect(used).toContain('side');
    expect(used).toContain('front');
    expect(used.filter((name) => room.has(name))).toEqual([]);
});
