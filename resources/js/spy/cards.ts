// The ten cards as the page shows them. Costs, rarities and every rule come from the server (config/cards.php);
// here are only the words for them.

export type CardKey =
    | 'peek'
    | 'second'
    | 'shield'
    | 'double'
    | 'gag'
    | 'pickpocket'
    | 'swap'
    | 'mirror'
    | 'disguise'
    | 'frame';

/** What the page needs to know of config/cards.php (a page prop). */
export interface CardRules {
    costs: Record<CardKey, number>;
    rare: CardKey[];
    /** Rulesets that can be played with cards. */
    modes: string[];
    /** Points to win a game with cards starts with. */
    target: number;
    start_energy: number;
    max_energy: number;
    hand_limit: number;
    gag: { words: number; exact: boolean };
    /** Shield and Mirror work by themselves from the hand. */
    automatic: boolean;
    swap_preview: boolean;
}

export interface HandCard {
    id: number;
    card: CardKey;
    /** Why it cannot be played now (null: it can). */
    why: string | null;
    /** Works by itself: never played by hand. */
    automatic: boolean;
    /** The other players, each with the reason why not; null for cards that need nobody. */
    targets: { id: string; why: string | null }[] | null;
    /** Swap: the answer looked at with this card this round. */
    look: { target: string; text: string | null } | null;
}

/** My cards in the open round, as the server tells only me. */
export interface CardState {
    round: number;
    energy: { left: number; total: number; max: number };
    hand: HandCard[];
    draw: {
        last: boolean;
        cards: { id: number; card: CardKey }[];
        /** 'keep': pick one of the drawn cards; 'drop': the hand is too full; null: nothing to choose. */
        choose: 'keep' | 'drop' | null;
    } | null;
    played: {
        id: number;
        card: CardKey;
        target: string | null;
        can_take_back: boolean;
        /** Peek: what it showed (null text: no answer of their own). */
        peek: { text: string | null } | null;
        /** Shield or Mirror that worked by itself. */
        automatic: boolean;
    }[];
    /** How many cards each player has face down (never which). */
    counts: Record<string, number>;
    gag: { words: number; exact: boolean } | null;
    disguised: boolean;
    /** What happened to my hand after the last round (Pickpocket). */
    news: { kind: 'took' | 'lost'; player: string; card: CardKey }[];
    /** Second guess: the short window after everyone voted. Counts only for who played it. */
    second: {
        yours: boolean;
        seconds_left: number;
        counts: number[] | null;
        pick: number | null;
    } | null;
}

export interface PlayedCard {
    id: number;
    by: string;
    card: CardKey;
    target: string | null;
    automatic: boolean;
    status: 'ok' | 'stopped' | 'bounced' | 'bounced_stopped' | 'nothing';
    /** Why nothing happened. */
    reason: string | null;
    /** The play this Shield or Mirror acted on. */
    against: number | null;
    /** Second guess: the vote was changed. */
    changed: boolean;
}

export interface PointReason {
    points: number;
    kind: 'found' | 'double_right' | 'double_wrong' | 'taken' | 'self';
    voter: string;
    author: string | null;
    named: string | null;
}

/** What the cards did, with the result (everybody sees the same). */
export interface CardResult {
    plays: PlayedCard[];
    /** Swap: writer => the player whose name their answer carries. */
    names: Record<string, string>;
    /** Frame: name on the answer => who gets its points. */
    framed: Record<string, string>;
    gagged: string[];
    disguised: string[];
    reasons: Record<string, PointReason[]>;
}

export const CARD_NAMES: Record<CardKey, string> = {
    peek: 'Peek',
    second: 'Second guess',
    shield: 'Shield',
    double: 'Double or nothing',
    gag: 'Gag',
    pickpocket: 'Pickpocket',
    swap: 'Swap',
    mirror: 'Mirror',
    disguise: 'Disguise',
    frame: 'Frame',
};

export const gagText = (g: { words: number; exact: boolean }) =>
    g.exact ? `exactly ${g.words} words` : `at most ${g.words} words`;

export function cardText(card: CardKey, rules: CardRules): string {
    switch (card) {
        case 'peek':
            return 'See one answer before you write.';
        case 'second':
            return 'See the votes, change yours once.';
        case 'shield':
            return rules.automatic
                ? 'Works from your hand: stops a card played on you.'
                : 'Stops a card played on you.';
        case 'mirror':
            return rules.automatic
                ? 'Works from your hand: a card played on you hits its player.'
                : 'A card played on you hits its player.';
        case 'double':
            return 'Right: 2 points. Wrong: lose 1.';
        case 'gag':
            return `They answer in ${gagText(rules.gag)}.`;
        case 'pickpocket':
            return 'Take a random card from them.';
        case 'swap':
            return rules.swap_preview
                ? 'See their answer. Then your two answers may change names.'
                : 'Your answer and theirs change names.';
        case 'disguise':
            return "Your answer is the AI's answer.";
        case 'frame':
            return 'Votes on their answer score for you.';
    }
}

const GROUPS: [string, CardKey[]][] = [
    ['Shield and Mirror first', ['mirror', 'shield']],
    ['While writing', ['peek', 'gag', 'disguise']],
    ['Names', ['swap']],
    ['Points', ['frame']],
    ['Votes', ['second', 'double']],
    ['After the round', ['pickpocket']],
];

export interface Step {
    key: number;
    group: string;
    by: string;
    card: CardKey;
    target: string | null;
    defence: CardKey | null;
    text: string;
    nothing: boolean;
}

/** One step per played card, in the order the cards act. `me` reads as "you". */
export function stepsOf(
    result: CardResult,
    me: string,
    nameOf: (id: string) => string,
): Step[] {
    const nm = (id: string | null) =>
        id === null ? 'someone' : id === me ? 'you' : nameOf(id);
    const Nm = (id: string | null) => (id === me ? 'You' : nm(id));
    const poss = (id: string | null) => (id === me ? 'your' : `${nm(id)}'s`);
    const Poss = (id: string | null) => (id === me ? 'Your' : `${nm(id)}'s`);
    const byId = new Map(result.plays.map((p) => [p.id, p]));
    const steps: Step[] = [];

    for (const [group, cards] of GROUPS)
        for (const card of cards)
            for (const p of result.plays.filter((x) => x.card === card)) {
                const name = CARD_NAMES[card];
                const step = (
                    text: string,
                    extra: Partial<Step> = {},
                ): void => {
                    steps.push({
                        key: p.id,
                        group,
                        by: p.by,
                        card,
                        target: p.target,
                        defence: null,
                        text,
                        nothing: p.status === 'nothing',
                        ...extra,
                    });
                };

                if (card === 'mirror' || card === 'shield') {
                    const hit =
                        p.against === null ? undefined : byId.get(p.against);
                    if (!hit) {
                        step(
                            `${Nm(p.by)} played ${name}. Nobody played a card on ${nm(p.by)}: it did nothing.`,
                            { nothing: true },
                        );
                        continue;
                    }
                    const what = CARD_NAMES[hit.card];
                    const back = card === 'shield' && hit.by === p.by;
                    step(
                        card === 'mirror'
                            ? `${Nm(hit.by)} played ${what} on ${nm(p.by)}. ${Poss(p.by)} Mirror sent it back to ${nm(hit.by)}.${hit.card === 'swap' && hit.status === 'bounced' ? ' Swap is the same both ways: the two answers still change names.' : ''}`
                            : back
                              ? `${Poss(hit.target)} Mirror sent ${what} back to ${nm(p.by)}, and ${poss(p.by)} Shield stopped it.`
                              : `${Nm(hit.by)} played ${what} on ${nm(p.by)}. ${Poss(p.by)} Shield stopped it.`,
                        {
                            by: hit.by,
                            card: hit.card,
                            target: hit.target,
                            defence: card,
                        },
                    );
                    continue;
                }

                const on = p.target ? ` on ${nm(p.target)}` : '';
                if (p.status === 'stopped' || p.status === 'bounced_stopped') {
                    step(
                        `${Nm(p.by)} played ${name}${on}. Stopped (see above): no effect.`,
                        { nothing: true },
                    );
                    continue;
                }
                if (p.status === 'nothing') {
                    step(
                        `${Nm(p.by)} played ${name}${on}. ${p.reason ?? 'It did nothing.'}`,
                    );
                    continue;
                }
                const bounced = p.status === 'bounced';
                const hit = bounced ? p.by : p.target;
                switch (card) {
                    case 'peek':
                        step(
                            `${Nm(p.by)} played Peek and looked at ${poss(p.target)} answer before writing.`,
                        );
                        break;
                    case 'gag':
                        step(
                            result.disguised.includes(hit ?? '')
                                ? `${Nm(p.by)} played Gag${on}. ${Nm(hit)} wore a Disguise, so the answer stayed the AI's word for word.`
                                : `${Nm(p.by)} played Gag${on}${bounced ? ', sent back by Mirror' : ''}. ${Nm(hit)} had to be short.`,
                        );
                        break;
                    case 'disguise':
                        step(
                            `${Nm(p.by)} played Disguise: ${poss(p.by)} answer was the AI's, word for word.`,
                        );
                        break;
                    case 'swap':
                        step(
                            `${Nm(p.by)} played Swap${on}. The two answers changed names: votes on one score for the other.`,
                        );
                        break;
                    case 'frame':
                        step(
                            bounced
                                ? `${Nm(p.by)} played Frame${on}. Mirror turned it round: votes on ${poss(p.by)} answer score for ${nm(p.target)}.`
                                : `${Nm(p.by)} played Frame${on}: votes on ${poss(p.target)} answer score for ${nm(p.by)}.`,
                        );
                        break;
                    case 'second':
                        step(
                            `${Nm(p.by)} played Second guess, saw the votes and ${p.changed ? 'changed' : 'kept'} ${p.by === me ? 'your' : 'their'} own.`,
                        );
                        break;
                    case 'double':
                        step(
                            `${Nm(p.by)} played Double or nothing: right is 2 points, wrong costs 1.`,
                        );
                        break;
                    case 'pickpocket':
                        step(
                            bounced
                                ? `${Nm(p.by)} played Pickpocket${on}. Mirror turned it round: ${nm(p.target)} took a random card from ${nm(p.by)}.`
                                : `${Nm(p.by)} took a random card from ${nm(p.target)}.`,
                        );
                        break;
                }
            }

    return steps;
}

/** Why a player got points, one line each. */
export function reasonText(
    r: PointReason,
    owner: string,
    me: string,
    nameOf: (id: string) => string,
): string {
    const nm = (id: string | null) =>
        id === null ? 'someone' : id === me ? 'you' : nameOf(id);
    const poss = (id: string | null) => (id === me ? 'your' : `${nm(id)}'s`);
    const voter = r.voter === me ? 'You' : nm(r.voter);
    switch (r.kind) {
        case 'found':
            return 'found the AI';
        case 'double_right':
            return 'found the AI with Double or nothing';
        case 'double_wrong':
            return 'Double or nothing, wrong pick';
        case 'self':
            return `no point for ${owner === me ? 'your' : 'their'} own vote`;
        case 'taken': {
            const how: string[] = [];
            if (r.named !== r.author)
                how.push(`written by ${nm(r.author)}, Swap`);
            if (r.named !== owner) how.push('Frame');
            return `${voter} took ${poss(r.named)} answer for the AI${how.length ? ` (${how.join('; ')})` : ''}`;
        }
    }
}
