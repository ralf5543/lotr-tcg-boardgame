import { describe, expect, it } from 'vitest';
import { parseAbilities } from '../../../scripts/convert/parsers';
import { getCardById } from '../cardsData';
import { applyAbilityEffect } from '../engine/abilities/applyAbilityEffect';
import {
    applyEventAbility,
    findEventAbilityForPhase,
} from '../engine/abilities/playEventAbility';
import { resolveWhenPlayed } from '../engine/abilities/whenPlayed';
import { getCalculatedStrength } from '../logic/stats/statCalculator';
import { getEffectiveResistance } from '../../utils/cardStats';
import {
    createCompanion,
    createGameState,
    createPlayerState,
    createSite,
} from './createGameState';

const INTIMIDATING_TEXT =
    '<keyword>Damage +1.</keyword> When you play this minion at a battleground site, spot an unbound companion to make that companion resistance –2 until the end of the turn.';

const MERRIER_TEXT =
    '<keyword>Toil 2.</keyword> (For each <symbol>shire</symbol> character you exert when playing this, its twilight cost is –2.) Spot 2 <symbol>shire</symbol> companions to remove 2 burdens.';

const PIKEMAN_TEXT =
    '<keyword>Damage +1.</keyword> While this minion is skirmishing an exhausted companion, this minion is strength +3 (or +5 if that companion has resistance 4 or less).';

describe('Starter Black Rider Saruman — vague 1', () => {
    it('11U189 Intimidating Uruk : when-played battleground → unbound −2 résist.', () => {
        expect(
            parseAbilities(INTIMIDATING_TEXT, 'Intimidating Uruk', '11U189')
        ).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    trigger: {
                        type: 'WHEN_PLAYED',
                        atSiteKeyword: 'BATTLEGROUND',
                    },
                    optional: false,
                    effects: [
                        expect.objectContaining({
                            type: 'ADD_TEMP_STAT',
                            stat: 'RESISTANCE',
                            value: -2,
                            target: [['UNBOUND', 'COMPANION']],
                            expiresAtPhase: 'TURN_END',
                        }),
                    ],
                }),
            ])
        );

        const card = getCardById('11U189')!;
        const ability = card.abilities!.find(
            (a) => a.trigger?.type === 'WHEN_PLAYED'
        )!;
        expect(ability.optional).toBe(false);

        const uruk = { ...card, instanceId: 'intim' };
        const unbound = createCompanion({
            id: 'maggot',
            instanceId: 'maggot',
            culture: 'SHIRE',
            race: 'HOBBIT',
            resistance: 6,
        });
        const G = createGameState({
            path: [
                createSite({
                    id: 'bg',
                    siteNumber: 1,
                    keywords: ['BATTLEGROUND'],
                }),
            ],
            currentSiteIndex: 0,
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [unbound],
                    currentSiteIndex: 0,
                    burdens: 0,
                }),
                '1': createPlayerState('1', { currentSiteIndex: 0 }),
            },
            battlefield: [uruk],
        });
        expect(applyAbilityEffect(G, uruk, ability, 'maggot')).toBe(true);
        expect(getEffectiveResistance(unbound, 0, G)).toBe(4);
    });

    it('11U189 : pas de toaster hors champ de bataille', () => {
        const uruk = {
            ...getCardById('11U189')!,
            instanceId: 'intim',
        };
        const unbound = createCompanion({
            id: 'maggot',
            instanceId: 'maggot',
            resistance: 6,
        });
        const G = createGameState({
            path: [
                createSite({
                    id: 'forest',
                    siteNumber: 1,
                    keywords: ['FOREST'],
                }),
            ],
            currentSiteIndex: 0,
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [unbound],
                    currentSiteIndex: 0,
                }),
                '1': createPlayerState('1', { currentSiteIndex: 0 }),
            },
            battlefield: [uruk],
        });
        resolveWhenPlayed(G, uruk, { playerId: '1', phase: 'shadow' });
        expect(G.pendingWhenPlayed).toBeUndefined();
    });

    it('11U189 : battleground + unbound → toaster de désignation', () => {
        const uruk = {
            ...getCardById('11U189')!,
            instanceId: 'intim',
        };
        const unbound = createCompanion({
            id: 'maggot',
            instanceId: 'maggot',
            resistance: 6,
        });
        const G = createGameState({
            path: [
                createSite({
                    id: 'bg',
                    siteNumber: 1,
                    keywords: ['BATTLEGROUND'],
                }),
            ],
            currentSiteIndex: 0,
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [unbound],
                    currentSiteIndex: 0,
                }),
                '1': createPlayerState('1', { currentSiteIndex: 0 }),
            },
            battlefield: [uruk],
        });
        resolveWhenPlayed(G, uruk, { playerId: '1', phase: 'shadow' });
        expect(G.pendingWhenPlayed).toEqual(
            expect.objectContaining({
                playerId: '1',
                sourceInstanceId: 'intim',
                abilityId: uruk.abilities!.find(
                    (a) => a.trigger?.type === 'WHEN_PLAYED'
                )!.id,
            })
        );
    });

    it('11C169 The More, The Merrier : spot 2 Shire → −2 fardeaux', () => {
        expect(
            parseAbilities(MERRIER_TEXT, 'The More, The Merrier', '11C169')
        ).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    cost: [
                        {
                            spot: [
                                {
                                    count: 2,
                                    target: [['SHIRE', 'COMPANION']],
                                },
                            ],
                        },
                    ],
                    effects: [{ type: 'REMOVE_BURDENS', count: 2 }],
                }),
            ])
        );

        const event = {
            ...getCardById('11C169')!,
            instanceId: 'merrier',
        };
        expect(findEventAbilityForPhase(event, 'fellowship')).toBeTruthy();

        const maggot = createCompanion({
            id: '11U163',
            instanceId: 'maggot',
            culture: 'SHIRE',
            race: 'HOBBIT',
        });
        const merry = createCompanion({
            id: '11C168',
            instanceId: 'merry',
            culture: 'SHIRE',
            race: 'HOBBIT',
        });
        const G = createGameState({
            phase: 'fellowship',
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [maggot, merry],
                    hand: [event],
                    burdens: 3,
                }),
                '1': createPlayerState('1'),
            },
        });
        expect(applyEventAbility(G, event, 'fellowship')).toBe(true);
        expect(G.players['0']!.burdens).toBe(1);
    });

    it('12C153 Uruk Pikeman : exhausted → +3 ; résist. ≤4 → +5', () => {
        expect(
            parseAbilities(PIKEMAN_TEXT, 'Uruk Pikeman', '12C153')
        ).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    trigger: {
                        type: 'WHILE',
                        skirmishing: {
                            target: [['EXHAUSTED', 'COMPANION']],
                        },
                    },
                    effects: [
                        expect.objectContaining({
                            type: 'MODIFY_STAT',
                            stat: 'STRENGTH',
                            value: 3,
                            target: 'SELF',
                        }),
                    ],
                }),
                expect.objectContaining({
                    trigger: {
                        type: 'WHILE',
                        skirmishing: {
                            target: [['EXHAUSTED', 'COMPANION']],
                            resistanceAtMost: 4,
                        },
                    },
                    effects: [
                        expect.objectContaining({
                            type: 'MODIFY_STAT',
                            stat: 'STRENGTH',
                            value: 2,
                            target: 'SELF',
                        }),
                    ],
                }),
            ])
        );

        const pikeman = {
            ...getCardById('12C153')!,
            instanceId: 'pike',
        };
        const base = Number(pikeman.strength) || 0;

        const highRes = createCompanion({
            id: 'aragorn',
            instanceId: 'aragorn',
            vitality: 4,
            wounds: 3,
            resistance: 7,
        });
        const atHigh = createGameState({
            phase: 'skirmish',
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [highRes],
                }),
                '1': createPlayerState('1'),
            },
            battlefield: [pikeman],
            skirmishes: [
                {
                    id: 'sk-high',
                    companionId: 'aragorn',
                    minionIds: ['pike'],
                },
            ],
            activeSkirmishId: 'sk-high',
        });
        expect(getCalculatedStrength(atHigh, pikeman)).toBe(base + 3);

        const lowRes = createCompanion({
            id: 'merry',
            instanceId: 'merry',
            culture: 'SHIRE',
            vitality: 3,
            wounds: 2,
            resistance: 4,
        });
        const atLow = createGameState({
            phase: 'skirmish',
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [lowRes],
                    burdens: 0,
                }),
                '1': createPlayerState('1'),
            },
            battlefield: [pikeman],
            skirmishes: [
                {
                    id: 'sk-low',
                    companionId: 'merry',
                    minionIds: ['pike'],
                },
            ],
            activeSkirmishId: 'sk-low',
        });
        expect(getCalculatedStrength(atLow, pikeman)).toBe(base + 5);
    });
});
