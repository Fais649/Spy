// Disguise and the own right guess, in the words of the result. Run: bun test tests/js
import { expect, test } from 'bun:test';
import {
    reasonText,
    stepsOf,
    type CardKey,
    type CardResult,
    type PointReason,
} from '../../resources/js/spy/cards';

const reason = (kind: PointReason['kind'], points: number): PointReason => ({
    kind,
    points,
    voter: 'ann',
    author: null,
    named: null,
});
const words = (reasons: PointReason[], me: string) =>
    stepsOf(
        {
            plays: [
                {
                    id: 1,
                    by: 'ann',
                    card: 'disguise',
                    target: null,
                    automatic: false,
                    status: 'ok',
                    reason: null,
                    against: null,
                    changed: false,
                },
            ],
            names: {},
            framed: {},
            gagged: [],
            disguised: ['ann'],
            reasons: { ann: reasons },
        } as CardResult,
        { disguise: 'Disguise' } as Record<CardKey, string>,
        me,
        () => 'Ann',
    )
        .map((s) => s.text)
        .join(' ');

test('the points say why there are none', () => {
    expect(reasonText(reason('disguised', 0), 'ann', 'bob', () => 'Ann')).toBe(
        'found the AI, but no point: disguised',
    );
});

test('the step says it only when the guess was right', () => {
    expect(words([reason('disguised', 0)], 'bob')).toContain(
        'Ann found the AI, but got no point for it in Disguise.',
    );
    expect(words([reason('disguised', 0)], 'ann')).toContain(
        'You found the AI, but got no point',
    );
    expect(words([reason('taken', 1)], 'bob')).not.toContain('no point');
});
