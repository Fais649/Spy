// A player's name: exactly three letters, A to Z, in capitals. The server decides (App\Game\Letters, Seats); the page
// asks for them, and shows nothing else, also when an older page in the room still sends a longer name.

export const LETTERS = 3;

/** What of a text can stand in a name while it is typed: the first letters from A to Z, as capitals. */
export const onlyLetters = (text: string | null | undefined) =>
    (text ?? '')
        .replace(/[^A-Za-z]/g, '')
        .slice(0, LETTERS)
        .toUpperCase();

/** The name in a saved or typed text; null when fewer than three letters are left: then the page asks. */
export function lettersOf(text: string | null | undefined): string | null {
    const letters = onlyLetters(text);

    return letters.length === LETTERS ? letters : null;
}

/** Three letters for somebody else, whatever their page sends. */
export const shownLetters = (text: string | null | undefined) =>
    `${onlyLetters(text)}GST`.slice(0, LETTERS);
