import { describe, expect, it } from 'vitest';
import { parseAbilities } from '../../../scripts/convert/parsers';
import { getCardById } from '../cardsData';
import { abilityMeetsPlayRestrictions } from '../engine/abilities/abilityRestrictions';
import {
    createCompanion,
    createGameState,
    createMinion,
    createPlayerState,
    createSite,
} from './createGameState';

describe('Shadows deck vague 1 — parsers', () => {
    it('Ranger of Westernesse : when played may play next site', () => {
        expect(
            parseAbilities(
                '**Ranger.** When you play this companion, you may play the fellowship\'s next site.',
                'Ranger of Westernesse',
                '11S65'
            )
        ).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    trigger: { type: 'WHEN_PLAYED' },
                    optional: true,
                    effects: [
                        expect.objectContaining({
                            type: 'PLAY_NEXT_SITE',
                            from: 'SITES_DECK',
                        }),
                    ],
                }),
            ])
        );
    });

    it('Madril : Fellowship at forest → exert → play next site', () => {
        expect(
            parseAbilities(
                '**Ranger.**\n**Fellowship:** If Madril is at a forest site, exert him to play the fellowship\'s next site.',
                'Madril',
                '11C62'
            )
        ).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    phases: ['FELLOWSHIP'],
                    requiresAtSiteKeyword: 'FOREST',
                    cost: [
                        expect.objectContaining({
                            exert: [
                                expect.objectContaining({
                                    count: 1,
                                    target: 'SELF',
                                }),
                            ],
                        }),
                    ],
                    effects: [
                        expect.objectContaining({
                            type: 'PLAY_NEXT_SITE',
                            from: 'SITES_DECK',
                        }),
                    ],
                }),
            ])
        );
    });

    it('Unyielding Goblin : Skirmish at underground → exert → exert skirmishing', () => {
        expect(
            parseAbilities(
                '**Skirmish:** If this minion is at an underground site, exert it to exert a companion it is skirmishing.',
                'Unyielding Goblin',
                '11S142'
            )
        ).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    phases: ['SKIRMISH'],
                    requiresAtSiteKeyword: 'UNDERGROUND',
                    cost: [
                        expect.objectContaining({
                            exert: [
                                expect.objectContaining({
                                    count: 1,
                                    target: 'SELF',
                                }),
                            ],
                        }),
                    ],
                    effects: [
                        expect.objectContaining({
                            type: 'EXERT',
                            count: 1,
                            target: 'SKIRMISHING',
                        }),
                    ],
                }),
            ])
        );
    });
});

describe('Shadows deck vague 1 — requiresAtSiteKeyword', () => {
    it('Madril activable seulement sur une forêt', () => {
        const ability = {
            id: '11C62:test',
            phases: ['FELLOWSHIP'] as const,
            cost: [{ exert: [{ count: 1, target: 'SELF' as const }] }],
            requiresAtSiteKeyword: 'FOREST' as const,
            effects: [{ type: 'PLAY_NEXT_SITE' as const, from: 'SITES_DECK' as const }],
            source: 'SELF' as const,
        };
        const madril = createCompanion({
            id: '11C62',
            instanceId: 'madril-1',
            title: 'Madril',
            abilities: [ability],
        });
        const forest = createSite({
            id: '11S251',
            instanceId: 'forest-1',
            siteNumber: 1,
            keywords: ['FOREST'],
        });
        const river = createSite({
            id: '11S250',
            instanceId: 'river-1',
            siteNumber: 1,
            keywords: ['RIVER'],
        });

        const GForest = createGameState({
            path: [forest],
            currentSiteIndex: 0,
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [madril],
                    currentSiteIndex: 0,
                }),
            },
        });
        expect(abilityMeetsPlayRestrictions(GForest, madril, ability)).toBe(
            true
        );

        const GRiver = createGameState({
            path: [river],
            currentSiteIndex: 0,
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [madril],
                    currentSiteIndex: 0,
                }),
            },
        });
        expect(abilityMeetsPlayRestrictions(GRiver, madril, ability)).toBe(
            false
        );
    });

    it('Gobelin inflexible activable seulement en souterrain', () => {
        const ability = {
            id: '11S142:test',
            phases: ['SKIRMISH'] as const,
            cost: [{ exert: [{ count: 1, target: 'SELF' as const }] }],
            requiresAtSiteKeyword: 'UNDERGROUND' as const,
            effects: [
                {
                    type: 'EXERT' as const,
                    count: 1,
                    target: 'SKIRMISHING' as const,
                },
            ],
            source: 'SELF' as const,
        };
        const goblin = createMinion({
            id: '11S142',
            instanceId: 'gob-1',
            title: 'Unyielding Goblin',
            vitality: 3,
            abilities: [ability],
        });
        const underground = createSite({
            id: '11S232',
            instanceId: 'cave-1',
            siteNumber: 2,
            keywords: ['UNDERGROUND'],
        });
        const G = createGameState({
            path: [underground],
            currentSiteIndex: 0,
            battlefield: [goblin],
            players: {
                '0': createPlayerState('0', { currentSiteIndex: 0 }),
            },
        });
        expect(abilityMeetsPlayRestrictions(G, goblin, ability)).toBe(true);
    });
});

describe('Shadows deck vague 1 — données converties', () => {
    it('cartes converties portent les abilities', () => {
        const ranger = getCardById('11S65');
        expect(ranger?.abilities).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    trigger: { type: 'WHEN_PLAYED' },
                    optional: true,
                }),
            ])
        );

        const madril = getCardById('11C62');
        expect(madril?.abilities).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    phases: ['FELLOWSHIP'],
                    requiresAtSiteKeyword: 'FOREST',
                }),
            ])
        );

        const goblin = getCardById('11S142');
        expect(goblin?.abilities).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    phases: ['SKIRMISH'],
                    requiresAtSiteKeyword: 'UNDERGROUND',
                }),
            ])
        );
    });
});
