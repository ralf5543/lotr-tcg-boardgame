import { describe, expect, it } from 'vitest';
import { parseAbilities } from '../../../scripts/convert/parsers';
import { getCardById } from '../cardsData';
import {
    getEffectiveKeywords,
    getKeywordValue,
} from '../engine/keywords/keywordUtils';
import { getCalculatedStrength } from '../logic/stats/statCalculator';
import { getEffectiveResistance } from '../../utils/cardStats';
import {
    createCompanion,
    createGameState,
    createPlayerState,
    createSite,
} from './createGameState';

describe('Starter Shadow Legolas vague 1 — parsers', () => {
    it('Legolas : champ de bataille ou forêt → +2 force et +2 résist.', () => {
        const text =
            getCardById('11S21')?.i18n?.en?.gameText ||
            'While Legolas is at a battleground or forest site, he is strength +2 and resistance +2.';
        expect(parseAbilities(text, 'Legolas', '11S21')).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    trigger: {
                        type: 'WHILE',
                        atSiteKeywords: ['BATTLEGROUND', 'FOREST'],
                    },
                    effects: [
                        {
                            type: 'MODIFY_STAT',
                            stat: 'STRENGTH',
                            value: 2,
                            target: 'SELF',
                        },
                        {
                            type: 'MODIFY_STAT',
                            stat: 'RESISTANCE',
                            value: 2,
                            target: 'SELF',
                        },
                    ],
                }),
            ])
        );
    });

    it('Farin : champ de bataille ou souterrain → rassembleur', () => {
        const text =
            getCardById('11C7')?.i18n?.en?.gameText ||
            'While Farin is at a battleground or underground site, he gains muster.';
        expect(parseAbilities(text, 'Farin', '11C7')).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    trigger: {
                        type: 'WHILE',
                        atSiteKeywords: ['BATTLEGROUND', 'UNDERGROUND'],
                    },
                    effects: [
                        {
                            type: 'MODIFY_KEYWORD',
                            keyword: 'MUSTER',
                            target: 'SELF',
                        },
                    ],
                }),
            ])
        );
    });

    it('Elven Scout : spot un autre Elfe → rassembleur', () => {
        const text =
            getCardById('11S18')?.i18n?.en?.gameText ||
            'While you can spot another Elf, this companion has muster.';
        expect(parseAbilities(text, 'Elven Scout', '11S18')).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    trigger: {
                        type: 'WHILE',
                        spot: [
                            {
                                count: 1,
                                target: [['ELF']],
                                excludeSource: true,
                            },
                        ],
                    },
                    effects: [
                        {
                            type: 'MODIFY_KEYWORD',
                            keyword: 'MUSTER',
                            target: 'SELF',
                        },
                    ],
                }),
            ])
        );
    });
});

describe('Starter Shadow Legolas vague 1 — runtime', () => {
    it('Legolas : +2/+2 sur forêt', () => {
        const legolas = {
            ...getCardById('11S21')!,
            instanceId: 'legolas',
        };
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
        });
        expect(getCalculatedStrength(G, legolas)).toBe(
            (Number(legolas.strength) || 0) + 2
        );
        expect(getEffectiveResistance(legolas, 0, G)).toBe(
            (Number(legolas.resistance) || 0) + 2
        );
    });

    it('Farin : rassembleur sur souterrain', () => {
        const farin = {
            ...getCardById('11C7')!,
            instanceId: 'farin',
        };
        const cave = createSite({
            id: 'cave',
            siteNumber: 1,
            keywords: ['UNDERGROUND'],
        });
        const G = createGameState({
            currentSiteIndex: 0,
            path: [
                cave,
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
                    fellowshipArea: [farin],
                    currentSiteIndex: 0,
                }),
                '1': createPlayerState('1', { currentSiteIndex: 0 }),
            },
        });
        expect(getKeywordValue(farin, 'MUSTER', G)).toBeGreaterThanOrEqual(0);
        expect(
            getEffectiveKeywords(farin, G).map((k) => k.key)
        ).toContain('MUSTER');
    });

    it('Elven Scout : rassembleur seulement avec un autre Elfe', () => {
        const scout = {
            ...getCardById('11S18')!,
            instanceId: 'scout',
        };
        const alone = createGameState({
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [scout],
                }),
                '1': createPlayerState('1'),
            },
        });
        expect(getKeywordValue(scout, 'MUSTER', alone)).toBe(-1);

        const otherElf = createCompanion({
            id: 'other-elf',
            instanceId: 'other-elf',
            race: 'ELF',
            culture: 'ELVEN',
        });
        const withElf = createGameState({
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [scout, otherElf],
                }),
                '1': createPlayerState('1'),
            },
        });
        expect(
            getKeywordValue(scout, 'MUSTER', withElf)
        ).toBeGreaterThanOrEqual(0);
    });
});
