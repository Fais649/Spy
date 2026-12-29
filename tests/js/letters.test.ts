// Names of three letters. Run: bun test tests/js
import { describe, expect, test } from 'bun:test';
import {
    lettersOf,
    onlyLetters,
    shownLetters,
} from '../../resources/js/spy/letters';

describe('letters', () => {
    test('typing keeps the first three letters from A to Z, as capitals', () => {
        expect(onlyLetters('f')).toBe('F');
        expect(onlyLetters('f4 a-iz')).toBe('FAI');
        expect(onlyLetters('ß')).toBe('');
    });
    test('a saved longer name gives its first three letters', () => {
        expect(lettersOf('Christina Müller')).toBe('CHR');
        expect(lettersOf('J. R. Tolkien')).toBe('JRT');
        expect(lettersOf('Özgür')).toBe('ZGR');
    });
    test('with fewer than three left the page asks', () => {
        for (const name of [
            '',
            null,
            undefined,
            'Jo',
            'محمد',
            '李小龙',
            '123',
        ]) {
            expect(lettersOf(name)).toBeNull();
        }
    });
    test('other players always show three letters, whatever their page sends', () => {
        expect(shownLetters('Christina')).toBe('CHR');
        expect(shownLetters('Jo')).toBe('JOG');
        expect(shownLetters('محمد')).toBe('GST');
    });
});
