import { describe, expect, it } from 'vitest';
import { parseAbilities } from '../../../scripts/convert/parsers';
import { getCardById } from '../cardsData';
import { applyAbilityEffect } from '../engine/abilities/applyAbilityEffect';
import { getCalculatedStrength } from '../logic/stats/statCalculator';
import {
    createCompanion,
    createGameState,
    createMinion,
    createPlayerState,
    createSite,
} from './createGameState';

describe('Starter Shadow Legolas vague 2 — parsers', () => {
    it('Blade of Lindon : forêt / rivière → séides au combat −1', () => {
        const text =
            getCardById('11U16')?.i18n?.en?.gameText ||
            'Bearer must be an Elf. While bearer is at a forest or river site, each minion he or she is skirmishing is strength –1.';
        expect(parseAbilities(text, 'Blade of Lindon', '11U16')).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    trigger: {
                        type: 'WHILE',
                        atSiteKeywords: ['FOREST', 'RIVER'],
                    },
                    effects: [
                        {
                            type: 'MODIFY_STAT',
                            stat: 'STRENGTH',
                            value: -1,
                            target: 'SKIRMISHING',
                        },
                    ],
                    source: 'ATTACHMENT',
                }),
            ])
        );
    });

    it('Farewell to Lórien : spot Elfe → soigne compagnons résist. ≥5', () => {
        const text =
            getCardById('11C19')?.i18n?.en?.gameText ||
            'Spot an Elf to heal each companion who has resistance 5 or more.';
        expect(parseAbilities(text, 'Farewell to Lórien', '11C19')).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    cost: [
                        {
                            spot: [
                                {
                                    count: 1,
                                    target: [['ELF']],
                                },
                            ],
                        },
                    ],
                    effects: [
                        {
                            type: 'HEAL',
                            count: 1,
                            all: true,
                            minResistance: 5,
                            target: [['COMPANION']],
                        },
                    ],
                }),
            ])
        );
    });

    it("Lady's Blessing : Elfe +2 (ou +3 en rivière)", () => {
        const text =
            getCardById('11S20')?.i18n?.en?.gameText ||
            'Make an Elf strength +2 (or +3 at a river site).';
        expect(parseAbilities(text, "The Lady's Blessing", '11S20')).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    effects: [
                        expect.objectContaining({
                            type: 'ADD_TEMP_STAT',
                            stat: 'STRENGTH',
                            value: 2,
                            target: [['ELF']],
                            valueIfAtSiteKeyword: {
                                keyword: 'RIVER',
                                value: 3,
                            },
                        }),
                    ],
                }),
            ])
        );
    });
});

describe('Starter Shadow Legolas vague 2 — runtime', () => {
    it('Blade of Lindon : −1 sur séide au combat en forêt', () => {
        const blade = {
            ...getCardById('11U16')!,
            instanceId: 'blade',
        };
        const legolas = {
            ...getCardById('11S21')!,
            instanceId: 'legolas',
            attachments: [blade],
        };
        const minion = createMinion({
            id: 'orc',
            instanceId: 'orc',
            strength: 8,
        });
        const forest = createSite({
            id: 'forest',
            siteNumber: 1,
            keywords: ['FOREST'],
        });
        const G = createGameState({
            currentSiteIndex: 0,
            path: [
                forest,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
            ],
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [legolas],
                    currentSiteIndex: 0,
                }),
                '1': createPlayerState('1', { currentSiteIndex: 0 }),
            },
            battlefield: [minion],
            skirmishes: [
                {
                    id: 'sk1',
                    companionId: 'legolas',
                    minionIds: ['orc'],
                },
            ],
            activeSkirmishId: 'sk1',
        });
        expect(getCalculatedStrength(G, minion)).toBe(7);
    });

    it('Farewell to Lórien : soigne les compagnons résist. ≥5 blessés', () => {
        const event = {
            ...getCardById('11C19')!,
            instanceId: 'farewell',
        };
        const ability = event.abilities![0]!;
        const hardy = createCompanion({
            id: 'hardy',
            instanceId: 'hardy',
            resistance: 6,
            wounds: 2,
        });
        const soft = createCompanion({
            id: 'soft',
            instanceId: 'soft',
            resistance: 4,
            wounds: 2,
        });
        const elf = createCompanion({
            id: 'elf',
            instanceId: 'elf',
            race: 'ELF',
            culture: 'ELVEN',
            resistance: 6,
            wounds: 0,
        });
        const G = createGameState({
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [hardy, soft, elf],
                    burdens: 0,
                }),
                '1': createPlayerState('1'),
            },
        });
        expect(applyAbilityEffect(G, event, ability)).toBe(true);
        expect(hardy.wounds).toBe(1);
        expect(soft.wounds).toBe(2);
    });

    it("Lady's Blessing : +3 en rivière, +2 sinon", () => {
        const event = {
            ...getCardById('11S20')!,
            instanceId: 'blessing',
        };
        const ability = event.abilities![0]!;
        const elf = createCompanion({
            id: 'elf',
            instanceId: 'elf',
            race: 'ELF',
            culture: 'ELVEN',
            strength: 6,
        });
        const river = createSite({
            id: 'river',
            siteNumber: 1,
            keywords: ['RIVER'],
        });
        const GRiver = createGameState({
            currentSiteIndex: 0,
            path: [
                river,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
            ],
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [elf],
                    currentSiteIndex: 0,
                }),
                '1': createPlayerState('1', { currentSiteIndex: 0 }),
            },
        });
        expect(applyAbilityEffect(GRiver, event, ability, ['elf'])).toBe(
            true
        );
        expect(getCalculatedStrength(GRiver, elf)).toBe(9);

        const plains = createSite({
            id: 'plains',
            siteNumber: 1,
            keywords: ['PLAINS'],
        });
        const elf2 = createCompanion({
            id: 'elf2',
            instanceId: 'elf2',
            race: 'ELF',
            culture: 'ELVEN',
            strength: 6,
        });
        const GPlains = createGameState({
            currentSiteIndex: 0,
            path: [
                plains,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
            ],
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [elf2],
                    currentSiteIndex: 0,
                }),
                '1': createPlayerState('1', { currentSiteIndex: 0 }),
            },
        });
        expect(
            applyAbilityEffect(GPlains, event, ability, ['elf2'])
        ).toBe(true);
        expect(getCalculatedStrength(GPlains, elf2)).toBe(8);
    });
});
