import { describe, expect, it } from 'vitest';
import { parseAbilities } from '../../../scripts/convert/parsers';
import { getCardById } from '../cardsData';
import { applyAbilityEffect } from '../engine/abilities/applyAbilityEffect';
import { getEffectiveKeywords } from '../engine/keywords/keywordUtils';
import { getCalculatedStrength } from '../logic/stats/statCalculator';
import {
    createCard,
    createCompanion,
    createGameState,
    createMinion,
    createPlayerState,
    createSite,
} from './createGameState';

describe('Rohan / Uruk deck vague 3 — parsers', () => {
    it('Rohirrim Mount : plaine → Defender +1 au porteur', () => {
        const text =
            getCardById('11U156')?.i18n?.en?.gameText ||
            'Bearer must be a <symbol>rohan</symbol> Man. At the start of each skirmish involving bearer, each minion skirmishing bearer must exert. While bearer is at a plains site, he or she is **defender +1.**';
        expect(parseAbilities(text, 'Rohirrim Mount', '11U156')).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    trigger: {
                        type: 'WHILE',
                        atSiteKeyword: 'PLAINS',
                    },
                    effects: [
                        expect.objectContaining({
                            type: 'MODIFY_KEYWORD',
                            keyword: 'DEFENDER +1',
                            target: 'BEARER',
                        }),
                    ],
                    source: 'ATTACHMENT',
                }),
            ])
        );
    });

    it("Rider's Spear : monté → Damage +1 au porteur", () => {
        const text =
            getCardById('11S153')?.i18n?.en?.gameText ||
            'Bearer must be a <symbol>rohan</symbol> Man. If bearer is mounted, bearer is **Damage +1.**';
        expect(parseAbilities(text, "Rider's Spear", '11S153')).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    trigger: {
                        type: 'WHILE',
                        bearing: { target: [['MOUNT']] },
                    },
                    effects: [
                        expect.objectContaining({
                            type: 'MODIFY_KEYWORD',
                            keyword: 'DAMAGE +1',
                            target: 'BEARER',
                        }),
                    ],
                    source: 'ATTACHMENT',
                }),
            ])
        );
    });

    it('Furor : +2 (ou +3 si compagnon épuisé)', () => {
        const text =
            getCardById('11S187')?.i18n?.en?.gameText ||
            'Make an <symbol>urukhai</symbol> minion strength +2 (or +3 if you can spot an exhausted companion).';
        expect(parseAbilities(text, 'Furor', '11S187')).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    effects: [
                        expect.objectContaining({
                            type: 'ADD_TEMP_STAT',
                            value: 2,
                            target: [['URUK-HAI', 'MINION']],
                            valueIfSpot: {
                                count: 1,
                                target: [['EXHAUSTED', 'COMPANION']],
                                value: 3,
                            },
                        }),
                    ],
                }),
            ])
        );
    });

    it('War Now Calls Us : affaiblir → +3 et Damage si rés. ≥5', () => {
        const text =
            getCardById('11S160')?.i18n?.en?.gameText ||
            'Exert a <symbol>rohan</symbol> companion to make him or her strength +3 (and damage +1 if he or she has resistance 5 or more).';
        expect(parseAbilities(text, 'War Now Calls Us', '11S160')).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    cost: [
                        {
                            exert: [
                                expect.objectContaining({
                                    count: 1,
                                    target: [['ROHAN', 'COMPANION']],
                                }),
                            ],
                        },
                    ],
                    effects: [
                        expect.objectContaining({
                            type: 'ADD_TEMP_STAT',
                            value: 3,
                            target: [['ROHAN', 'COMPANION']],
                        }),
                        expect.objectContaining({
                            type: 'ADD_TEMP_KEYWORD',
                            keyword: 'DAMAGE +1',
                            target: [['ROHAN', 'COMPANION']],
                            ifResistance: { min: 5 },
                        }),
                    ],
                }),
            ])
        );
    });
});

describe('Rohan / Uruk deck vague 3 — runtime', () => {
    it('Mount : Defender +1 en plaine seulement', () => {
        const mount = {
            ...getCardById('11U156')!,
            instanceId: 'mount',
        };
        const eowyn = createCompanion({
            id: '11S146',
            instanceId: 'eowyn',
            culture: 'ROHAN',
            race: 'MAN',
            strength: 6,
            attachments: [mount],
        });
        const plains = createSite({
            id: 'plains',
            siteNumber: 1,
            keywords: ['PLAINS'],
        });
        const forest = createSite({
            id: 'forest',
            siteNumber: 1,
            keywords: ['FOREST'],
        });
        const GPlains = createGameState({
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [eowyn],
                    currentSiteIndex: 0,
                }),
                '1': createPlayerState('1'),
            },
            path: [plains],
            currentSiteIndex: 0,
        });
        expect(
            getEffectiveKeywords(eowyn, GPlains).some(
                (k) => k.key === 'DEFENDER'
            )
        ).toBe(true);

        const GForest = createGameState({
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [eowyn],
                    currentSiteIndex: 0,
                }),
                '1': createPlayerState('1'),
            },
            path: [forest],
            currentSiteIndex: 0,
        });
        expect(
            getEffectiveKeywords(eowyn, GForest).some(
                (k) => k.key === 'DEFENDER'
            )
        ).toBe(false);
    });

    it("Spear : Damage +1 seulement si le porteur a une monture", () => {
        const spear = {
            ...getCardById('11S153')!,
            instanceId: 'spear',
        };
        const mount = createCard({
            id: '11U156',
            instanceId: 'mount',
            kind: 'FREE_PEOPLE',
            type: 'POSSESSION',
            subtype: 'MOUNT',
        });
        const eowyn = createCompanion({
            id: '11S146',
            instanceId: 'eowyn',
            culture: 'ROHAN',
            race: 'MAN',
            strength: 6,
            attachments: [spear],
        });
        const G = createGameState({
            players: {
                '0': createPlayerState('0', { fellowshipArea: [eowyn] }),
                '1': createPlayerState('1'),
            },
        });
        expect(
            getEffectiveKeywords(eowyn, G).some((k) => k.key === 'DAMAGE')
        ).toBe(false);

        eowyn.attachments = [spear, mount];
        expect(
            getEffectiveKeywords(eowyn, G).some((k) => k.key === 'DAMAGE')
        ).toBe(true);
    });

    it('Furor : +3 si un compagnon est épuisé', () => {
        const furor = getCardById('11S187')!;
        const ability = furor.abilities![0]!;
        const uruk = createMinion({
            id: '11S183',
            instanceId: 'uruk',
            culture: 'URUK-HAI',
            strength: 10,
            vitality: 2,
        });
        const exhausted = createCompanion({
            id: 'ex',
            instanceId: 'ex',
            vitality: 2,
            wounds: 1,
        });
        const G = createGameState({
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [exhausted],
                }),
                '1': createPlayerState('1'),
            },
            battlefield: [uruk],
        });
        const event = { ...furor, instanceId: 'furor-ev' };
        expect(
            applyAbilityEffect(G, event, ability, uruk.instanceId!)
        ).toBe(true);
        expect(getCalculatedStrength(G, uruk)).toBe(13);
    });

    it('War Now : +3 toujours ; Damage seulement si rés. ≥5', () => {
        const war = getCardById('11S160')!;
        const ability = war.abilities![0]!;
        const highRes = createCompanion({
            id: '11S146',
            instanceId: 'high',
            culture: 'ROHAN',
            resistance: 6,
            strength: 6,
        });
        const lowRes = createCompanion({
            id: '11C148',
            instanceId: 'low',
            culture: 'ROHAN',
            resistance: 4,
            strength: 5,
        });
        const GHigh = createGameState({
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [highRes],
                    burdens: 0,
                }),
                '1': createPlayerState('1'),
            },
        });
        const evHigh = { ...war, instanceId: 'war-h' };
        expect(
            applyAbilityEffect(GHigh, evHigh, ability, highRes.instanceId!)
        ).toBe(true);
        expect(getCalculatedStrength(GHigh, highRes)).toBe(9);
        expect(
            getEffectiveKeywords(highRes, GHigh).some((k) => k.key === 'DAMAGE')
        ).toBe(true);

        const GLow = createGameState({
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [lowRes],
                    burdens: 0,
                }),
                '1': createPlayerState('1'),
            },
        });
        const evLow = { ...war, instanceId: 'war-l' };
        expect(
            applyAbilityEffect(GLow, evLow, ability, lowRes.instanceId!)
        ).toBe(true);
        expect(getCalculatedStrength(GLow, lowRes)).toBe(8);
        expect(
            getEffectiveKeywords(lowRes, GLow).some((k) => k.key === 'DAMAGE')
        ).toBe(false);
    });
});
