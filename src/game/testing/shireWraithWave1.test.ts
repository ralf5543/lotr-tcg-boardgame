import { describe, expect, it } from 'vitest';
import { parseAbilities } from '../../../scripts/convert/parsers';
import { getCardById } from '../cardsData';
import { getEffectiveKeywords } from '../engine/keywords/keywordUtils';
import { getCalculatedStrength } from '../logic/stats/statCalculator';
import {
    createCompanion,
    createGameState,
    createPlayerState,
    createSite,
} from './createGameState';

describe('Shire / Wraith deck vague 1 — parsers', () => {
    it('Cantëa : forêt / résidence → +2 force et Acharné', () => {
        const text =
            getCardById('11S220')?.i18n?.en?.gameText ||
            'While Úlairë Cantëa is at a forest or dwelling site, he is strength +2 and <keyword>Fierce.</keyword>';
        expect(parseAbilities(text, 'Úlairë Cantëa', '11S220')).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    trigger: {
                        type: 'WHILE',
                        atSiteKeywords: ['FOREST', 'DWELLING'],
                    },
                    effects: [
                        expect.objectContaining({
                            type: 'MODIFY_STAT',
                            stat: 'STRENGTH',
                            value: 2,
                            target: 'SELF',
                        }),
                        expect.objectContaining({
                            type: 'MODIFY_KEYWORD',
                            keyword: 'FIERCE',
                            target: 'SELF',
                        }),
                    ],
                }),
            ])
        );
    });

    it('Lemenya : adversaires résist. ≤5 → −3 force', () => {
        const text =
            getCardById('11S221')?.i18n?.en?.gameText ||
            'Each character skirmishing Úlairë Lemenya who has resistance 5 or less is strength –3.';
        expect(parseAbilities(text, 'Úlairë Lemenya', '11S221')).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    trigger: { type: 'WHILE' },
                    effects: [
                        expect.objectContaining({
                            type: 'MODIFY_STAT',
                            stat: 'STRENGTH',
                            value: -3,
                            target: 'SKIRMISHING',
                            maxResistance: 5,
                        }),
                    ],
                }),
            ])
        );
    });

    it('G for Grand : Magicien Gandalf → compagnons résist. ≥6 +1', () => {
        const text =
            getCardById('11S32')?.i18n?.en?.gameText ||
            'While you can spot a <symbol>gandalf</symbol> Wizard, each companion who has resistance 6 or more is strength +1.';
        expect(parseAbilities(text, 'G for Grand', '11S32')).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    trigger: {
                        type: 'WHILE',
                        spot: [
                            {
                                count: 1,
                                target: [['GANDALF', 'WIZARD']],
                            },
                        ],
                    },
                    effects: [
                        expect.objectContaining({
                            type: 'MODIFY_STAT',
                            stat: 'STRENGTH',
                            value: 1,
                            target: [['COMPANION']],
                            minResistance: 6,
                        }),
                    ],
                }),
            ])
        );
    });
});

describe('Shire / Wraith deck vague 1 — runtime', () => {
    it('Cantëa : +2 et Acharné en forêt', () => {
        const cantea = {
            ...getCardById('11S220')!,
            instanceId: 'cantea',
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
                '0': createPlayerState('0', { currentSiteIndex: 0 }),
                '1': createPlayerState('1', { currentSiteIndex: 0 }),
            },
            battlefield: [cantea],
        });
        expect(getCalculatedStrength(G, cantea)).toBe(
            (Number(cantea.strength) || 0) + 2
        );
        const kws = getEffectiveKeywords(cantea, G).map((k) => k.key);
        expect(kws).toContain('FIERCE');
    });

    it('Lemenya : −3 sur compagnon résist. ≤5 au combat', () => {
        const lemenya = {
            ...getCardById('11S221')!,
            instanceId: 'lemenya',
        };
        const weak = createCompanion({
            id: 'weak',
            instanceId: 'weak',
            resistance: 4,
            strength: 6,
        });
        const hardy = createCompanion({
            id: 'hardy',
            instanceId: 'hardy',
            resistance: 7,
            strength: 6,
        });
        const GWeak = createGameState({
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [weak],
                    burdens: 0,
                }),
                '1': createPlayerState('1'),
            },
            battlefield: [lemenya],
            skirmishes: [
                {
                    id: 'sk-weak',
                    companionId: 'weak',
                    minionIds: ['lemenya'],
                },
            ],
            activeSkirmishId: 'sk-weak',
        });
        expect(getCalculatedStrength(GWeak, weak)).toBe(3);

        const GHardy = createGameState({
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [hardy],
                    burdens: 0,
                }),
                '1': createPlayerState('1'),
            },
            battlefield: [lemenya],
            skirmishes: [
                {
                    id: 'sk-hardy',
                    companionId: 'hardy',
                    minionIds: ['lemenya'],
                },
            ],
            activeSkirmishId: 'sk-hardy',
        });
        expect(getCalculatedStrength(GHardy, hardy)).toBe(6);
    });

    it('G for Grand : +1 aux compagnons résist. ≥6 si Magicien spoté', () => {
        const gForGrand = {
            ...getCardById('11S32')!,
            instanceId: 'gfg',
        };
        // Magicien sans passifs de région (évite le +2 de 11S33 en région 1).
        const wizard = createCompanion({
            id: 'wizard',
            instanceId: 'wizard',
            culture: 'GANDALF',
            race: 'WIZARD',
            title: 'Test Wizard',
            strength: 7,
            vitality: 4,
            resistance: 6,
        });
        const hardy = createCompanion({
            id: 'hardy',
            instanceId: 'hardy',
            culture: 'SHIRE',
            resistance: 6,
            strength: 3,
        });
        const soft = createCompanion({
            id: 'soft',
            instanceId: 'soft',
            culture: 'SHIRE',
            resistance: 5,
            strength: 3,
        });
        const G = createGameState({
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [wizard, hardy, soft],
                    supportArea: [gForGrand],
                    burdens: 0,
                }),
                '1': createPlayerState('1'),
            },
        });
        expect(getCalculatedStrength(G, hardy)).toBe(4);
        expect(getCalculatedStrength(G, soft)).toBe(3);
    });
});
