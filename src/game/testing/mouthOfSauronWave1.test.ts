import { describe, expect, it } from 'vitest';
import { parseAbilities } from '../../../scripts/convert/parsers';
import { getCardById } from '../cardsData';
import { abilityMeetsPlayRestrictions } from '../engine/abilities/abilityRestrictions';
import { applyAbilityEffect } from '../engine/abilities/applyAbilityEffect';
import { abilityHasLegalEffectTarget } from '../engine/abilities/designation';
import { getEffectiveStrength } from '../../utils/cardStats';
import {
    createGameState,
    createPlayerState,
    createSite,
} from './createGameState';
import type { Ability } from '../types';

describe('Starter Mouth of Sauron — vague 1', () => {
    it('12S113 Éored Warrior : battleground|plains → +3 force', () => {
        const parsed = parseAbilities(
            'While this companion is at a battleground or plains site, he is strength +3.',
            'Éored Warrior',
            '12S113'
        );
        expect(parsed).toEqual([
            expect.objectContaining({
                trigger: {
                    type: 'WHILE',
                    atSiteKeywords: ['BATTLEGROUND', 'PLAINS'],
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
        ]);

        const card = getCardById('12S113')!;
        expect(card.abilities?.[0]).toMatchObject(parsed![0]!);

        const warrior = {
            ...card,
            instanceId: 'eored',
            abilities: card.abilities,
        };
        const plains = createSite({
            id: '11S253',
            siteNumber: 1,
            keywords: ['PLAINS'],
        });
        const forest = createSite({
            id: '11S228',
            siteNumber: 1,
            keywords: ['FOREST'],
        });

        const atPlains = createGameState({
            currentSiteIndex: 0,
            path: [plains, null, null, null, null, null, null, null, null],
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [warrior],
                    currentSiteIndex: 0,
                }),
                '1': createPlayerState('1'),
            },
        });
        expect(getEffectiveStrength(warrior, atPlains)).toBe(8);

        const atForest = createGameState({
            currentSiteIndex: 0,
            path: [forest, null, null, null, null, null, null, null, null],
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [warrior],
                    currentSiteIndex: 0,
                }),
                '1': createPlayerState('1'),
            },
        });
        expect(getEffectiveStrength(warrior, atForest)).toBe(5);
    });

    it('12S73 Bouche de Sauron : Manœuvre — affaiblir → situation|possession Hommes depuis pioche', () => {
        const text =
            '<keyword>Maneuver:</keyword> Exert The Mouth of Sauron to play a <symbol>men</symbol> condition or <symbol>men</symbol> possession from your draw deck.';
        const parsed = parseAbilities(text, 'The Mouth of Sauron', '12S73');
        expect(parsed?.[0]).toMatchObject({
            phases: ['MANEUVER'],
            cost: [{ exert: [{ count: 1, target: 'SELF' }] }],
            effects: [
                {
                    type: 'PLAY_FROM_DECK_OR_DISCARD',
                    from: 'DECK',
                    target: [
                        ['MEN', 'CONDITION'],
                        ['MEN', 'POSSESSION'],
                    ],
                },
            ],
        });
        expect(getCardById('12S73')?.abilities?.[0]).toMatchObject(
            parsed![0]!
        );
    });

    it('12U117 Léofric : Combat — si affecté, affaiblir → événement combat Rohan depuis pioche', () => {
        const text =
            '<keyword>Skirmish:</keyword> If Léofric is in a skirmish, exert him to play a <symbol>rohan</symbol> skirmish event from your draw deck.';
        const parsed = parseAbilities(text, 'Léofric', '12U117');
        expect(parsed?.[0]).toMatchObject({
            phases: ['SKIRMISH'],
            requiresAssigned: true,
            cost: [{ exert: [{ count: 1, target: 'SELF' }] }],
            effects: [
                {
                    type: 'PLAY_FROM_DECK_OR_DISCARD',
                    from: 'DECK',
                    target: [['ROHAN', 'SKIRMISH', 'EVENT']],
                },
            ],
        });

        const leofric = {
            ...getCardById('12U117')!,
            instanceId: 'leofric',
        };
        const minion = {
            ...getCardById('12S73')!,
            instanceId: 'mouth',
            // 0 blessure : Rally Cry reste jouable (+0) et ne doit pas bloquer Léofric.
            wounds: 0,
        };
        const rally = {
            ...getCardById('11S150')!,
            instanceId: 'rally',
        };
        const G = createGameState({
            skirmishes: [
                {
                    id: 'sk',
                    companionId: 'leofric',
                    minionIds: ['mouth'],
                },
            ],
            activeSkirmishId: 'sk',
            actionWindow: {
                isOpen: true,
                activePlayerId: '0',
                canPass: true,
                passesCount: 0,
                title: '',
                message: '',
            },
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [leofric],
                    deck: [rally],
                }),
                '1': createPlayerState('1'),
            },
            battlefield: [minion],
        });
        expect(
            abilityMeetsPlayRestrictions(G, leofric, parsed![0]! as never)
        ).toBe(true);
        // Phase capacité = combat + Rally Cry jouable même à +0 blessure.
        expect(
            abilityHasLegalEffectTarget(G, leofric, parsed![0]! as never)
        ).toBe(true);

        const GOut = createGameState({
            skirmishes: [
                {
                    id: 'sk',
                    companionId: 'other',
                    minionIds: ['mouth'],
                },
            ],
            activeSkirmishId: 'sk',
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [leofric],
                    deck: [rally],
                }),
                '1': createPlayerState('1'),
            },
            battlefield: [minion],
        });
        expect(
            abilityMeetsPlayRestrictions(GOut, leofric, parsed![0]! as never)
        ).toBe(false);
    });

    it('12U117 Léofric : joue Rally Cry depuis la pioche (événement → effet → défausse)', () => {
        const leofric = {
            ...getCardById('12U117')!,
            instanceId: 'leofric',
        };
        const ability = leofric.abilities![0] as Ability;
        const minion = {
            ...getCardById('12S73')!,
            instanceId: 'mouth',
            wounds: 2,
        };
        const rally = {
            ...getCardById('11S150')!,
            instanceId: 'rally',
        };
        const G = createGameState({
            twilightPool: 0,
            skirmishes: [
                {
                    id: 'sk',
                    companionId: 'leofric',
                    minionIds: ['mouth'],
                },
            ],
            activeSkirmishId: 'sk',
            actionWindow: {
                isOpen: true,
                activePlayerId: '0',
                canPass: true,
                passesCount: 0,
                title: '',
                message: '',
            },
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [leofric],
                    deck: [rally],
                    discard: [],
                }),
                '1': createPlayerState('1'),
            },
            battlefield: [minion],
        });

        expect(
            applyAbilityEffect(G, leofric, ability, ['rally', 'leofric'])
        ).toBe(true);

        expect(G.players['0']?.deck).toHaveLength(0);
        expect(
            G.players['0']?.discard?.some(
                (c) => c && (c.instanceId === 'rally' || c.id === '11S150')
            )
        ).toBe(true);
        // Crépuscule de l’événement (1).
        expect(G.twilightPool).toBe(1);
        // +2 par blessure du séide au combat → +4.
        expect(getEffectiveStrength(leofric, G)).toBe(10);
    });

    it('12U117 Léofric : joue War Now Calls Us (coût + effet partagés)', () => {
        const leofric = {
            ...getCardById('12U117')!,
            instanceId: 'leofric',
            wounds: 0,
        };
        const ability = leofric.abilities![0] as Ability;
        const minion = {
            ...getCardById('12S73')!,
            instanceId: 'mouth',
            wounds: 0,
        };
        const warNow = {
            ...getCardById('11S160')!,
            instanceId: 'war',
        };
        const G = createGameState({
            twilightPool: 2,
            skirmishes: [
                {
                    id: 'sk',
                    companionId: 'leofric',
                    minionIds: ['mouth'],
                },
            ],
            activeSkirmishId: 'sk',
            actionWindow: {
                isOpen: true,
                activePlayerId: '0',
                canPass: true,
                passesCount: 0,
                title: '',
                message: '',
            },
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [leofric],
                    deck: [warNow],
                    discard: [],
                }),
                '1': createPlayerState('1'),
            },
            battlefield: [minion],
        });

        expect(
            applyAbilityEffect(G, leofric, ability, ['war', 'leofric'])
        ).toBe(true);

        expect(G.players['0']?.deck).toHaveLength(0);
        expect(
            G.players['0']?.discard?.some(
                (c) => c && (c.instanceId === 'war' || c.id === '11S160')
            )
        ).toBe(true);
        // Coût 0 crépuscule ; Léofric affaibli (+1 blessure) et force +3.
        expect(G.twilightPool).toBe(2);
        expect(leofric.wounds).toBe(1);
        expect(getEffectiveStrength(leofric, G)).toBe(9);
    });
});
