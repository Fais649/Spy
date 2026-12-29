// What the box in the room offers: the four settings, their options, and why one cannot be picked. What a pick does,
// and what the others hear of it, is in GameStore.
import type { ModelInfo } from '@/services/AiEngine';
import type { Ruleset, Settings } from '@/stores/GameStore.svelte';
import { numberArt, SETTING_ART } from './dotArt';
import type { Bits } from './dotArt';

export type SettingKey = 'model' | 'ruleset' | 'target' | 'cards';
export type Option = {
    id: string | number | boolean;
    art: Bits;
    label: string;
    /** One sentence about it. */
    text: string;
    /** Why it cannot be picked now, whoever wants to; null: it can. */
    why: string | null;
};
export type Setting = {
    key: SettingKey;
    name: string;
    options: Option[];
    /** Which option the room plays with. */
    selected: number;
    /** Who picks here instead of me, in words; null: I do. */
    who: string | null;
    /** The room cannot play this way right now. */
    note: string | null;
};

const RULESETS: { id: Ruleset; label: string; text: string }[] = [
    {
        id: 'one',
        label: 'One guesses',
        text: "The asker picks the AI's answer.",
    },
    { id: 'all', label: 'Everyone', text: "Everyone picks the AI's answer." },
    { id: 'auto', label: 'Nobody asks', text: 'A random question each round.' },
];
export const NEEDS_THREE = 'Everyone guesses needs 3 players.';

export function roomSettings({
    settings,
    models,
    targets,
    cardModes,
    canAll,
    host,
}: {
    settings: Settings;
    models: ModelInfo[];
    targets: number[];
    /** The ways to guess that have cards; null: this server has none. */
    cardModes: string[] | null;
    /** Enough players for Everyone. */
    canAll: boolean;
    /** Who picks, by name; null: I do. */
    host: string | null;
}): Setting[] {
    const cardsAllowed = !!cardModes?.includes(settings.ruleset);
    const who = (what: string) =>
        host === null ? null : `${host} picks ${what}.`;

    return [
        {
            key: 'model',
            name: 'AI model',
            options: models.map((m, i) => ({
                id: m.id,
                art: i === 0 ? SETTING_ART.small : SETTING_ART.large,
                label: m.size,
                text: `${i === 0 ? 'Small' : 'Large'}: ${m.name.replace(/ \(.*\)$/, '')}`,
                why: null,
            })),
            selected: Math.max(
                0,
                models.findIndex((m) => m.id === settings.model),
            ),
            who: who('the AI model'),
            note: null,
        },
        {
            key: 'ruleset',
            name: 'Who guesses',
            options: RULESETS.map((r) => ({
                ...r,
                art: SETTING_ART[r.id],
                why: r.id === 'all' && !canAll ? NEEDS_THREE : null,
            })),
            selected: RULESETS.findIndex((r) => r.id === settings.ruleset),
            who: who('who guesses'),
            note: settings.ruleset === 'all' && !canAll ? NEEDS_THREE : null,
        },
        {
            key: 'target',
            name: 'Points to win',
            options: targets.map((n) => ({
                id: n,
                art: numberArt(n),
                label: `First to ${n}`,
                text: `First to ${n} points wins.`,
                why: null,
            })),
            selected: Math.max(0, targets.indexOf(settings.target)),
            who: who('the points to win'),
            note: null,
        },
        {
            key: 'cards',
            name: 'Cards',
            options: [
                {
                    id: false,
                    art: SETTING_ART.noCards,
                    label: 'No cards',
                    text: 'Play without cards.',
                    why: null,
                },
                {
                    id: true,
                    art: SETTING_ART.cards,
                    label: 'Cards',
                    text: 'Play with cards.',
                    why: cardsAllowed
                        ? null
                        : cardModes === null
                          ? 'There are no cards here.'
                          : 'No cards in One guesses.',
                },
            ],
            selected: settings.cards && cardsAllowed ? 1 : 0,
            who: who('if you play with cards'),
            note: null,
        },
    ];
}
