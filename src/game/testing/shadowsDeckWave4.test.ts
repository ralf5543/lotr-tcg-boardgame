import { describe, expect, it } from 'vitest';
import { parseAbilities } from '../../../scripts/convert/parsers';
import { getCardById } from '../cardsData';
import { enforceWhileSelfDiscards } from '../engine/abilities/enforceWhileDiscard';
import { notifyBoardCardsChanged } from '../logic/boardPassives';
import {
    getWhileKeywordRaws,
    getWhileStrengthBonus,
} from '../logic/stats/mechanics/whileModifier';
import {
    createCard,
    createCompanion,
    createGameState,
    createMinion,
    createPlayerState,
    createSite,
} from './createGameState';

describe('Shadows deck vague 4 — parsers', () => {
    it('Marauding Orcs : défausse si cannot spot another orc', () => {
        expect(
            parseAbilities(
                'When you cannot spot another <symbol>orc</symbol> minion, discard this minion from play.',
                'Marauding Orcs',
                '11S126'
            )
        ).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    trigger: {
                        type: 'WHILE',
                        cannotSpot: [
                            {
                                count: 1,
                                target: [['ORC', 'MINION']],
                                excludeSource: true,
                            },
                        ],
                    },
                    effects: [
                        expect.objectContaining({
                            type: 'DISCARD',
                            target: 'SELF',
                        }),
                    ],
                }),
            ])
        );
    });

    it('Frenzied Orc : −2 sur escarmoucheurs (site / spot 6)', () => {
        const abs = parseAbilities(
            'While this minion is at an underground site, each character skirmishing it is strength –2. While you can spot 6 companions, each character skirmishing an <symbol>orc</symbol> minion is strength –2.',
            'Frenzied Orc',
            '11C122'
        );
        expect(abs).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    trigger: {
                        type: 'WHILE',
                        atSiteKeyword: 'UNDERGROUND',
                    },
                    effects: [
                        expect.objectContaining({
                            type: 'MODIFY_STAT',
                            stat: 'STRENGTH',
                            value: -2,
                            target: 'SKIRMISHING',
                        }),
                    ],
                }),
                expect.objectContaining({
                    trigger: {
                        type: 'WHILE',
                        spot: [
                            {
                                count: 6,
                                target: [['COMPANION']],
                            },
                        ],
                    },
                    effects: [
                        expect.objectContaining({
                            type: 'MODIFY_STAT',
                            value: -2,
                            onlyIfSkirmishing: [['ORC', 'MINION']],
                        }),
                    ],
                }),
            ])
        );
    });

    it('Armor of the Citadel : défenseur +1 si battleground + non blessé', () => {
        expect(
            parseAbilities(
                'Bearer must be a <symbol>gondor</symbol> Man. Each minion skirmishing bearer loses all damage bonuses. While bearer is at a battleground site and unwounded, he or she is <keyword>defender +1.</keyword>',
                'Armor of the Citadel',
                '11U55'
            )
        ).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    trigger: {
                        type: 'WHILE',
                        atSiteKeyword: 'BATTLEGROUND',
                        unwounded: true,
                    },
                    effects: [
                        expect.objectContaining({
                            type: 'MODIFY_KEYWORD',
                            keyword: 'DEFENDER +1',
                            target: 'BEARER',
                        }),
                    ],
                }),
            ])
        );
    });
});

describe('Shadows deck vague 4 — runtime', () => {
    const maraudingDiscardAbility = {
        id: '11S126:test',
        phases: [] as string[],
        trigger: {
            type: 'WHILE' as const,
            cannotSpot: [
                {
                    count: 1,
                    target: [['ORC', 'MINION']] as string[][],
                    excludeSource: true,
                },
            ],
        },
        cost: [],
        effects: [
            { type: 'DISCARD' as const, count: 1, target: 'SELF' as const },
        ],
        source: 'SELF' as const,
    };

    it('cannotSpot + excludeSource défausse Marauding sans autre Orque', () => {
        const marauding = createMinion({
            id: '11S126',
            instanceId: 'maraud-1',
            culture: 'ORC',
            race: 'ORC',
            abilities: [maraudingDiscardAbility],
        });
        const G = createGameState({
            players: {
                '0': createPlayerState('0'),
                '1': createPlayerState('1'),
            },
            battlefield: [marauding],
        });
        enforceWhileSelfDiscards(G);
        expect(G.battlefield.some((c) => c.instanceId === 'maraud-1')).toBe(
            false
        );
    });

    it('après mort des autres Orques (isDead), Maraudeurs se défaussent', () => {
        const marauding = createMinion({
            id: '11S126',
            instanceId: 'maraud-1',
            culture: 'ORC',
            race: 'ORC',
            abilities: [maraudingDiscardAbility],
        });
        const buddy = createMinion({
            id: '11S142',
            instanceId: 'buddy-1',
            culture: 'ORC',
            race: 'ORC',
            isDead: true,
        });
        const G = createGameState({
            players: {
                '0': createPlayerState('0'),
                '1': createPlayerState('1'),
            },
            battlefield: [marauding, buddy],
        });
        // Via le registre plateau (comme applyWound / cleanup).
        notifyBoardCardsChanged(G);
        expect(G.battlefield.some((c) => c.instanceId === 'maraud-1')).toBe(
            false
        );
        expect(G.battlefield.some((c) => c.instanceId === 'buddy-1')).toBe(
            true
        );
    });

    it('Frenzied : −2 sur le personnage qui l’escarmouche (souterrain)', () => {
        const ability = {
            id: '11C122:ug',
            phases: [] as string[],
            trigger: {
                type: 'WHILE' as const,
                atSiteKeyword: 'UNDERGROUND' as const,
            },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT' as const,
                    stat: 'STRENGTH' as const,
                    value: -2,
                    target: 'SKIRMISHING' as const,
                },
            ],
            source: 'SELF' as const,
        };
        const frenzied = createMinion({
            id: '11C122',
            instanceId: 'frenzy-1',
            culture: 'ORC',
            race: 'ORC',
            abilities: [ability],
        });
        const aragorn = createCompanion({
            id: '11S53',
            instanceId: 'ara-1',
            culture: 'GONDOR',
        });
        const G = createGameState({
            path: [
                createSite({
                    id: '12U186',
                    instanceId: 'bridge-1',
                    siteNumber: 1,
                    keywords: ['BATTLEGROUND', 'UNDERGROUND'],
                }),
            ],
            currentSiteIndex: 0,
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [aragorn],
                    currentSiteIndex: 0,
                }),
                '1': createPlayerState('1', { currentSiteIndex: 0 }),
            },
            battlefield: [frenzied],
            skirmishes: [
                {
                    id: 'sk-1',
                    companionId: 'ara-1',
                    minionIds: ['frenzy-1'],
                },
            ],
            activeSkirmishId: 'sk-1',
        });
        expect(getWhileStrengthBonus(G, aragorn)).toBe(-2);
    });

    it('Armure : DEFENDER +1 si battleground et non blessé', () => {
        const armorAbility = {
            id: '11U55:def',
            phases: [] as string[],
            trigger: {
                type: 'WHILE' as const,
                atSiteKeyword: 'BATTLEGROUND' as const,
                unwounded: true,
            },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_KEYWORD' as const,
                    keyword: 'DEFENDER +1',
                    target: 'BEARER' as const,
                },
            ],
            source: 'ATTACHMENT' as const,
        };
        const armor = createCard({
            id: '11U55',
            instanceId: 'armor-1',
            type: 'POSSESSION',
            kind: 'FREE_PEOPLE',
            abilities: [armorAbility],
        });
        const aragorn = createCompanion({
            id: '11S53',
            instanceId: 'ara-1',
            culture: 'GONDOR',
            wounds: 0,
            attachments: [armor],
        });
        const G = createGameState({
            path: [
                createSite({
                    id: '12U186',
                    instanceId: 'bridge-1',
                    siteNumber: 1,
                    keywords: ['BATTLEGROUND', 'UNDERGROUND'],
                }),
            ],
            currentSiteIndex: 0,
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [aragorn],
                    currentSiteIndex: 0,
                }),
            },
        });
        const kws = getWhileKeywordRaws(G, aragorn);
        expect(kws.some((k) => /DEFENDER\s*\+\s*1/i.test(String(k)))).toBe(
            true
        );
    });
});

describe('Shadows deck vague 4 — données converties', () => {
    it('cartes converties portent les abilities', () => {
        expect(getCardById('11S126')?.abilities).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    trigger: expect.objectContaining({
                        cannotSpot: expect.any(Array),
                    }),
                }),
            ])
        );
        expect(getCardById('11C122')?.abilities).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    effects: [
                        expect.objectContaining({ target: 'SKIRMISHING' }),
                    ],
                }),
            ])
        );
        expect(getCardById('11U55')?.abilities).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    trigger: expect.objectContaining({
                        unwounded: true,
                        atSiteKeyword: 'BATTLEGROUND',
                    }),
                }),
            ])
        );
    });
});
