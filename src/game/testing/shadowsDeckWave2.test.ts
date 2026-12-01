import { describe, expect, it } from 'vitest';
import { parseAbilities } from '../../../scripts/convert/parsers';
import { getCardById } from '../cardsData';
import { siteHasKeyword } from '../logic/sites';
import {
    createGameState,
    createMinion,
    createPlayerState,
    createSite,
} from './createGameState';

describe('Shadows deck vague 2 — parsers', () => {
    it('Skulking Goblin : current site gains underground', () => {
        expect(
            parseAbilities(
                "The fellowship's current site gains underground.",
                'Skulking Goblin',
                '11S138'
            )
        ).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    trigger: { type: 'WHILE' },
                    effects: [
                        expect.objectContaining({
                            type: 'GRANT_SITE_KEYWORD',
                            keyword: 'UNDERGROUND',
                            currentSite: true,
                        }),
                    ],
                }),
            ])
        );
    });

    it('Orc Hammer : when played may exert a companion', () => {
        expect(
            parseAbilities(
                'Bearer must be an <symbol>orc</symbol> Orc. \nWhen you play this possession, you may exert a companion.',
                'Orc Hammer',
                '11S130'
            )
        ).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    trigger: { type: 'WHEN_PLAYED' },
                    optional: true,
                    effects: [
                        expect.objectContaining({
                            type: 'EXERT',
                            target: [['COMPANION']],
                        }),
                    ],
                }),
            ])
        );
    });

    it('Conquered Halls : +1 per underground site spotted', () => {
        expect(
            parseAbilities(
                'Make an <symbol>orc</symbol> minion strength +1 for each underground site you can spot.',
                'Conquered Halls',
                '11S112'
            )
        ).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    effects: [
                        expect.objectContaining({
                            type: 'ADD_TEMP_STAT',
                            stat: 'STRENGTH',
                            value: 1,
                            perSpotSiteKeyword: {
                                keyword: 'UNDERGROUND',
                            },
                        }),
                    ],
                }),
            ])
        );
    });
});

describe('Shadows deck vague 2 — GRANT currentSite', () => {
    it('ne confère underground qu’au site courant', () => {
        const ability = {
            id: '11S138:test',
            phases: [] as string[],
            trigger: { type: 'WHILE' as const },
            cost: [],
            effects: [
                {
                    type: 'GRANT_SITE_KEYWORD' as const,
                    keyword: 'UNDERGROUND' as const,
                    currentSite: true,
                },
            ],
            source: 'SELF' as const,
        };
        const goblin = createMinion({
            id: '11S138',
            instanceId: 'skulk-1',
            title: 'Skulking Goblin',
            abilities: [ability],
        });
        const river = createSite({
            id: '11S250',
            instanceId: 'river-1',
            siteNumber: 1,
            keywords: ['RIVER'],
        });
        const cave = createSite({
            id: '11S232',
            instanceId: 'cave-1',
            siteNumber: 2,
            keywords: [],
        });
        const G = createGameState({
            path: [river, cave],
            currentSiteIndex: 0,
            battlefield: [goblin],
            players: {
                '0': createPlayerState('0', { currentSiteIndex: 0 }),
            },
        });
        expect(siteHasKeyword(river, 'UNDERGROUND', G)).toBe(true);
        expect(siteHasKeyword(cave, 'UNDERGROUND', G)).toBe(false);
    });
});

describe('Shadows deck vague 2 — données converties', () => {
    it('cartes converties portent les abilities', () => {
        expect(getCardById('11S138')?.abilities).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    effects: [
                        expect.objectContaining({
                            type: 'GRANT_SITE_KEYWORD',
                            currentSite: true,
                        }),
                    ],
                }),
            ])
        );
        expect(getCardById('11S130')?.abilities).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    trigger: { type: 'WHEN_PLAYED' },
                    optional: true,
                }),
            ])
        );
        expect(getCardById('11S112')?.abilities).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    effects: [
                        expect.objectContaining({
                            perSpotSiteKeyword: {
                                keyword: 'UNDERGROUND',
                            },
                        }),
                    ],
                }),
            ])
        );
    });
});
