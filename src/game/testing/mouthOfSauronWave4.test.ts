import { describe, expect, it } from 'vitest';
import {
    expandEventAlternatePlayAbilities,
    parseAbilities,
    parseClassAndPhases,
} from '../../../scripts/convert/parsers';
import { getCardById } from '../cardsData';
import { canPlayCard } from '../engine/canPlayCard';
import { canPayAbilityCost } from '../engine/abilities/payAbilityCost';
import {
    applyEventAbility,
    findEventAbilityForPhase,
} from '../engine/abilities/playEventAbility';
import { getCostDesignationCandidates } from '../engine/abilities/designation';
import {
    createGameState,
    createPlayerState,
    createSite,
} from './createGameState';
import type { Ability, CardState } from '../types';

const FOR_THE_MARK_TEXT =
    'Spot a <symbol>rohan</symbol> Man to discard a possession from play. You may exert a <symbol>rohan</symbol> Man who has resistance 3 or more to play this event during the maneuver phase.';

describe('Starter Mouth of Sauron — vague 4 (12C114 For the Mark)', () => {
    it('parse : Class = Regroup seulement ; exception Manœuvre en ability', () => {
        const { phases } = parseClassAndPhases(
            'Regroup',
            FOR_THE_MARK_TEXT,
            'EVENT'
        );
        expect(phases).toEqual(['REGROUP']);

        const abilities = parseAbilities(
            FOR_THE_MARK_TEXT,
            'For the Mark',
            '12C114'
        ) as Record<string, unknown>[];
        expandEventAlternatePlayAbilities(
            FOR_THE_MARK_TEXT,
            abilities,
            phases,
            'For the Mark',
            '12C114'
        );

        expect(abilities).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    id: '12C114:0',
                    phases: ['REGROUP'],
                    cost: [
                        {
                            spot: [
                                {
                                    count: 1,
                                    target: [['ROHAN', 'MAN']],
                                },
                            ],
                        },
                    ],
                    effects: [
                        expect.objectContaining({
                            type: 'DISCARD',
                            target: [['POSSESSION']],
                        }),
                    ],
                }),
                expect.objectContaining({
                    id: '12C114:1',
                    phases: ['MANEUVER'],
                    cost: [
                        expect.objectContaining({
                            spot: [
                                {
                                    count: 1,
                                    target: [['ROHAN', 'MAN']],
                                },
                            ],
                            exert: [
                                expect.objectContaining({
                                    count: 1,
                                    target: [['ROHAN', 'MAN']],
                                    minResistance: 3,
                                }),
                            ],
                        }),
                    ],
                    text: expect.stringMatching(
                        /exert.*resistance 3 or more.*maneuver phase/i
                    ),
                }),
            ])
        );
        expect(abilities.some((a) => String(a.id).includes('alt-phase'))).toBe(
            false
        );
    });

    it('cartes.json : bandeau Regroup seul ; jouable en Manœuvre via exception', () => {
        const card = getCardById('12C114')!;
        expect(card.phases).toEqual(['REGROUP']);
        expect(card.abilities?.length).toBeGreaterThanOrEqual(2);
        const regroup = findEventAbilityForPhase(card, 'REGROUP');
        const maneuver = findEventAbilityForPhase(card, 'MANEUVER');
        expect(regroup?.cost?.[0]?.exert).toBeUndefined();
        expect(maneuver?.cost?.[0]?.exert?.[0]).toMatchObject({
            minResistance: 3,
            target: [['ROHAN', 'MAN']],
        });
        expect(maneuver?.id).not.toMatch(/alt-phase/);
    });

    it('Manœuvre : jouable avec Homme Rohan résist. ≥3 ; halo sur candidats', () => {
        const card = {
            ...getCardById('12C114')!,
            instanceId: 'mark',
        } as CardState;
        const eomer = {
            ...getCardById('11U145')!,
            instanceId: 'eomer',
        };
        const sword = {
            ...getCardById('11S166')!,
            instanceId: 'sword',
        };
        const merry = {
            ...getCardById('11C168')!,
            instanceId: 'merry',
            attachments: [sword],
        };

        const G = createGameState({
            currentSiteIndex: 0,
            path: [
                createSite({ id: '11S241', siteNumber: 1 }),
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
                    hand: [card],
                    fellowshipArea: [
                        {
                            ...getCardById('11S164')!,
                            instanceId: 'frodo',
                            keywords: ['RING-BEARER', 'RING-BOUND'],
                        },
                        eomer,
                        merry,
                    ],
                    currentSiteIndex: 0,
                }),
                '1': createPlayerState('1', { currentSiteIndex: 0 }),
            },
            fpPlayerId: '0',
        });

        const ability = findEventAbilityForPhase(card, 'MANEUVER', G)!;
        expect(ability.phases).toContain('MANEUVER');
        expect(canPayAbilityCost(G, card, ability.cost)).toBe(true);

        const costCandidates = getCostDesignationCandidates(
            G,
            card,
            ability as Ability,
            '0'
        );
        expect(costCandidates.map((c) => c.instanceId)).toEqual(['eomer']);

        expect(
            canPlayCard(card, {
                G,
                ctx: { phase: 'maneuver' },
                playerID: '0',
            }).valid
        ).toBe(true);

        expect(
            applyEventAbility(G, card, 'maneuver', ['eomer', 'sword'])
        ).toBe(true);
        expect(eomer.wounds || 0).toBeGreaterThanOrEqual(1);
        expect(merry.attachments?.length || 0).toBe(0);
    });

    it('Manœuvre : refus si aucun Homme Rohan résist. ≥3', () => {
        const card = {
            ...getCardById('12C114')!,
            instanceId: 'mark',
        } as CardState;
        const eomer = {
            ...getCardById('11U145')!,
            instanceId: 'eomer',
        };

        const G = createGameState({
            currentSiteIndex: 0,
            path: [
                createSite({ id: '11S241', siteNumber: 1 }),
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
                    hand: [card],
                    fellowshipArea: [eomer],
                    burdens: 10, // résist. Éomer 7 − 10 < 3
                    currentSiteIndex: 0,
                }),
                '1': createPlayerState('1', { currentSiteIndex: 0 }),
            },
            fpPlayerId: '0',
        });

        const ability = findEventAbilityForPhase(card, 'MANEUVER', G)!;
        expect(canPayAbilityCost(G, card, ability.cost)).toBe(false);
        expect(
            canPlayCard(card, {
                G,
                ctx: { phase: 'maneuver' },
                playerID: '0',
            }).valid
        ).toBe(false);
    });
});
