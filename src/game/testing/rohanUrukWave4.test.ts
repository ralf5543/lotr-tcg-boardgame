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
} from './createGameState';
import { createEngineClient } from './createEngineClient';

describe('Rohan / Uruk deck vague 4 — parsers', () => {
    it('Hrothlac : Response empêcher blessure Rohan rés. ≥4', () => {
        const card = getCardById('11C148')!;
        expect(card.abilities).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    phases: ['RESPONSE'],
                    trigger: {
                        type: 'ABOUT_TO_WOUND',
                        target: [['ROHAN', 'COMPANION']],
                        minResistance: 4,
                    },
                    cost: [
                        {
                            exert: [{ count: 1, target: 'SELF' }],
                        },
                    ],
                    effects: [{ type: 'PREVENT_WOUND' }],
                }),
            ])
        );
        expect(
            parseAbilities(
                '<keyword>Response:</keyword> If a <symbol>rohan</symbol> companion who has resistance 4 or more is about to take a wound, exert Hrothlac to prevent that.',
                'Hrothlac',
                '11C148'
            )
        ).toEqual(expect.arrayContaining([expect.objectContaining({
            trigger: expect.objectContaining({ minResistance: 4 }),
        })]));
    });

    it('Rally Cry : +2 par blessure sur séides escarmouchés (rés. ≥4)', () => {
        const card = getCardById('11S150')!;
        expect(card.abilities).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    effects: [
                        expect.objectContaining({
                            type: 'ADD_TEMP_STAT',
                            value: 2,
                            target: [['ROHAN', 'MAN']],
                            targetMinResistance: 4,
                            perWoundOnSkirmishing: true,
                        }),
                    ],
                }),
            ])
        );
    });

    it('Rush of Steeds : condition Ombre → affaiblir ; Response renvoyer séide', () => {
        const abs = getCardById('11C157')!.abilities || [];
        expect(abs).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    optional: true,
                    trigger: {
                        type: 'YOU_PLAY',
                        played: [['SHADOW', 'CONDITION']],
                        anyCamp: true,
                    },
                    effects: [
                        expect.objectContaining({
                            type: 'EXERT',
                            target: [['MINION']],
                        }),
                    ],
                }),
                expect.objectContaining({
                    phases: ['RESPONSE'],
                    trigger: {
                        type: 'ABOUT_TO_USE_ABILITY',
                        sourceTarget: [['MINION']],
                        requiresExertCost: true,
                    },
                    effects: expect.arrayContaining([
                        expect.objectContaining({
                            type: 'RETURN_TO_HAND',
                            target: 'PENDING_ABILITY_SOURCE',
                        }),
                        { type: 'CANCEL_ABILITY_EFFECT' },
                    ]),
                }),
            ])
        );
    });
});

describe('Rohan / Uruk deck vague 4 — runtime', () => {
    it('Hrothlac : une Response = une blessure (pas le lot)', () => {
        const ability = getCardById('11C148')!.abilities![0]!;
        const engine = createEngineClient({
            startPhase: 'skirmish',
            playerID: '0',
            G: {
                twilightPool: 0,
                activeSkirmishId: 'sk',
                skirmishes: [
                    {
                        id: 'sk',
                        companionId: 'eowyn',
                        minionIds: ['guard'],
                    },
                ],
                players: {
                    '0': createPlayerState('0', {
                        fellowshipArea: [
                            createCompanion({
                                id: '11S164',
                                instanceId: 'frodo',
                                keywords: ['RING-BEARER', 'RING-BOUND'],
                                vitality: 4,
                                resistance: 10,
                            }),
                            createCompanion({
                                id: '11S146',
                                instanceId: 'eowyn',
                                culture: 'ROHAN',
                                race: 'MAN',
                                vitality: 3,
                                strength: 6,
                                resistance: 6,
                            }),
                            createCompanion({
                                id: '11C148',
                                instanceId: 'hrothlac',
                                culture: 'ROHAN',
                                race: 'MAN',
                                vitality: 3,
                                resistance: 6,
                                abilities: [ability],
                            }),
                        ],
                    }),
                    '1': createPlayerState('1'),
                },
            },
        });

        engine.moves.applyWound('eowyn', 2);
        expect(engine.getG().pendingEvent).toEqual({
            type: 'ABOUT_TO_WOUND',
            targetId: 'eowyn',
            remaining: 2,
        });
        expect(engine.getG().gameResult).toBeUndefined();

        engine.moves.activateAbility('hrothlac', ability.id);
        const mid = engine.getG();
        expect(mid.pendingEvent).toEqual({
            type: 'ABOUT_TO_WOUND',
            targetId: 'eowyn',
            remaining: 1,
        });
        expect(mid.responseWindow?.isOpen).toBe(true);
        expect(
            mid.players['0']?.fellowshipArea.find(
                (c) => c.instanceId === 'hrothlac'
            )?.wounds
        ).toBe(1);
        expect(
            mid.players['0']?.fellowshipArea.find(
                (c) => c.instanceId === 'eowyn'
            )?.wounds || 0
        ).toBe(0);

        engine.moves.activateAbility('hrothlac', ability.id);
        const end = engine.getG();
        expect(end.pendingEvent).toBeUndefined();
        expect(end.responseWindow).toBeUndefined();
        expect(
            end.players['0']?.fellowshipArea.find(
                (c) => c.instanceId === 'hrothlac'
            )?.wounds
        ).toBe(2);
        expect(
            end.players['0']?.fellowshipArea.find(
                (c) => c.instanceId === 'eowyn'
            )?.wounds || 0
        ).toBe(0);
    });

    it('Hrothlac : après résolution d’escarmouche Damage +1, 1 activate ≠ 2 blessures', () => {
        const ability = getCardById('11C148')!.abilities![0]!;
        const engine = createEngineClient({
            startPhase: 'skirmish',
            playerID: '0',
            G: {
                twilightPool: 0,
                activeSkirmishId: 'sk',
                skirmishes: [
                    {
                        id: 'sk',
                        companionId: 'eowyn',
                        minionIds: ['uruk'],
                    },
                ],
                battlefield: [
                    createMinion({
                        id: '11S183',
                        instanceId: 'uruk',
                        strength: 10,
                        vitality: 3,
                        keywords: ['DAMAGE +1'],
                    }),
                ],
                players: {
                    '0': createPlayerState('0', {
                        fellowshipArea: [
                            createCompanion({
                                id: '11S164',
                                instanceId: 'frodo',
                                keywords: ['RING-BEARER', 'RING-BOUND'],
                                vitality: 4,
                                resistance: 10,
                            }),
                            createCompanion({
                                id: '11S146',
                                instanceId: 'eowyn',
                                culture: 'ROHAN',
                                race: 'MAN',
                                vitality: 3,
                                strength: 6,
                                resistance: 6,
                            }),
                            createCompanion({
                                id: '11C148',
                                instanceId: 'hrothlac',
                                culture: 'ROHAN',
                                race: 'MAN',
                                vitality: 3,
                                resistance: 6,
                                abilities: [ability],
                            }),
                        ],
                    }),
                    '1': createPlayerState('1'),
                },
            },
        });

        engine.moves.resolveActiveSkirmish?.();
        const opened = engine.getG();
        expect(opened.pendingEvent).toEqual({
            type: 'ABOUT_TO_WOUND',
            targetId: 'eowyn',
            remaining: 2,
        });

        engine.moves.activateAbility('hrothlac', ability.id);
        const mid = engine.getG();
        expect(mid.pendingEvent).toMatchObject({
            type: 'ABOUT_TO_WOUND',
            remaining: 1,
        });
        expect(
            mid.players['0']?.fellowshipArea.find(
                (c) => c.instanceId === 'hrothlac'
            )?.wounds
        ).toBe(1);
    });

    it('Rally Cry : +2 × blessures sur séides en face', () => {
        const rally = getCardById('11S150')!;
        const ability = rally.abilities![0]!;
        const eowyn = createCompanion({
            id: '11S146',
            instanceId: 'eowyn',
            culture: 'ROHAN',
            race: 'MAN',
            resistance: 6,
            strength: 6,
        });
        const uruk = createMinion({
            id: '11S183',
            instanceId: 'uruk',
            wounds: 2,
            strength: 10,
        });
        const G = createGameState({
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [eowyn],
                    burdens: 0,
                }),
                '1': createPlayerState('1'),
            },
            battlefield: [uruk],
            skirmishes: [
                {
                    id: 'sk',
                    companionId: eowyn.instanceId!,
                    minionIds: [uruk.instanceId!],
                },
            ],
            activeSkirmishId: 'sk',
        });
        const event = { ...rally, instanceId: 'rally' };
        expect(
            applyAbilityEffect(G, event, ability, eowyn.instanceId!)
        ).toBe(true);
        expect(getCalculatedStrength(G, eowyn)).toBe(10); // 6 + 2*2
    });

    it('Élan : Response renvoie le séide (PENDING_ABILITY_SOURCE) et annule', () => {
        const rushAbs = getCardById('11C157')!.abilities || [];
        const rushResponse = rushAbs.find((ab) =>
            (ab.effects || []).some((e) => e.type === 'CANCEL_ABILITY_EFFECT')
        )!;
        const guardCard = getCardById('17C126')!;
        const guardAbility = (guardCard.abilities || []).find((ab) =>
            (ab.phases || []).includes('SKIRMISH')
        )!;

        const engine = createEngineClient({
            startPhase: 'skirmish',
            playerID: '1',
            G: {
                twilightPool: 8,
                activeSkirmishId: 'sk',
                skirmishes: [
                    {
                        id: 'sk',
                        companionId: 'eowyn',
                        minionIds: ['uruk'],
                    },
                ],
                battlefield: [
                    createMinion({
                        id: '11S183',
                        instanceId: 'uruk',
                        culture: 'URUK-HAI',
                        keywords: ['HUNTER 1'],
                        strength: 10,
                        vitality: 3,
                    }),
                    {
                        ...createMinion({
                            id: '17C126',
                            instanceId: 'guard',
                            culture: 'URUK-HAI',
                            keywords: ['FIERCE', 'HUNTER 1'],
                            strength: 9,
                            vitality: 3,
                        }),
                        abilities: [guardAbility],
                    },
                ],
                players: {
                    '0': createPlayerState('0', {
                        fellowshipArea: [
                            createCompanion({
                                id: '11S164',
                                instanceId: 'frodo',
                                keywords: ['RING-BEARER', 'RING-BOUND'],
                                vitality: 4,
                                resistance: 10,
                            }),
                            createCompanion({
                                id: '11S146',
                                instanceId: 'eowyn',
                                culture: 'ROHAN',
                                vitality: 3,
                                strength: 6,
                                resistance: 6,
                            }),
                        ],
                        supportArea: [
                            {
                                ...getCardById('11C157')!,
                                instanceId: 'rush',
                                abilities: rushAbs,
                            },
                        ],
                    }),
                    '1': createPlayerState('1'),
                },
            },
        });

        // Ombre : active le Guard (coût exert) → fenêtre Response.
        engine.moves.activateAbility('guard', guardAbility.id, 'uruk');
        expect(engine.getG().pendingEvent?.type).toBe('ABOUT_TO_USE_ABILITY');
        expect(engine.getG().responseWindow?.isOpen).toBe(true);
        expect(
            engine.getG().battlefield.find((c) => c.instanceId === 'guard')
                ?.wounds
        ).toBe(1);

        // FP : Élan — défausse + renvoie le Guard + annule l’effet.
        engine.updatePlayerID('0');
        engine.moves.activateAbility('rush', rushResponse.id);

        const end = engine.getG();
        expect(end.pendingEvent).toBeUndefined();
        expect(end.responseWindow).toBeUndefined();
        expect(
            end.battlefield.some((c) => c.instanceId === 'guard')
        ).toBe(false);
        expect(
            end.players['0']?.supportArea?.some((c) => c.instanceId === 'rush')
        ).toBe(false);
        const returned = end.players['1']?.hand?.find(
            (c) => c.instanceId === 'guard'
        );
        expect(returned).toBeTruthy();
        expect(returned?.wounds || 0).toBe(0);
        // Buff Guard jamais appliqué.
        expect(
            (end.tempModifiers || []).some(
                (m) => m.targetCardId === 'uruk' || m.sourceCardId === 'guard'
            )
        ).toBe(false);
    });
});
