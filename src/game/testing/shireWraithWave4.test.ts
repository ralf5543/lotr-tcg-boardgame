import { describe, expect, it } from 'vitest';
import { parseAbilities } from '../../../scripts/convert/parsers';
import { getCardById } from '../cardsData';
import { applyAbilityEffect } from '../engine/abilities/applyAbilityEffect';
import {
    abilityMatchesTrigger,
    playerHasEligibleResponse,
} from '../engine/responseWindow';
import {
    createCompanion,
    createGameState,
    createMinion,
    createPlayerState,
    createSite,
} from './createGameState';

describe('Shire / Wraith deck vague 4 — parsers', () => {
    it('Inspiration : spot Magicien → révéler main → −3/−4 × compagnons', () => {
        const text =
            getCardById('11C36')?.i18n?.en?.gameText ||
            'Spot a Gandalf Wizard to reveal your hand and make a minion strength –3 for each companion in your hand (or –4 for each if the fellowship is at a battleground site).';
        expect(parseAbilities(text, 'Inspiration', '11C36')).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    cost: [
                        {
                            spot: [
                                {
                                    count: 1,
                                    target: [['GANDALF', 'WIZARD']],
                                },
                            ],
                        },
                    ],
                    effects: [
                        { type: 'REVEAL_HAND', whose: 'SELF' },
                        expect.objectContaining({
                            type: 'ADD_TEMP_STAT',
                            stat: 'STRENGTH',
                            value: -3,
                            valueIfAtSiteKeyword: {
                                keyword: 'BATTLEGROUND',
                                value: -4,
                            },
                            target: [['MINION']],
                            perCardsInHand: {
                                whose: 'OWNER',
                                match: [['COMPANION']],
                            },
                        }),
                    ],
                }),
            ])
        );
    });

    it('Moving This Way : spot Nazgûl + révéler Nazgûl sous pioche + piocher', () => {
        // gameText i18n est en **Shadow:** ; le convert lit le CSV <keyword>.
        const text =
            '<keyword>Shadow:</keyword> Spot a Nazgûl and reveal a Nazgûl from hand to place the revealed card beneath your draw deck and draw a card.';
        expect(parseAbilities(text, 'Moving This Way', '11S213')).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    phases: ['SHADOW'],
                    cost: [
                        {
                            spot: [
                                expect.objectContaining({
                                    count: 1,
                                    target: [['NAZGÛL']],
                                }),
                            ],
                        },
                    ],
                    effects: [
                        {
                            type: 'PUT_FROM_HAND_UNDER_DECK',
                            target: [['NAZGÛL']],
                        },
                        { type: 'DRAW', count: 1 },
                    ],
                }),
            ])
        );
        expect(getCardById('11S213')?.abilities?.[0]).toEqual(
            expect.objectContaining({
                phases: ['SHADOW'],
                effects: expect.arrayContaining([
                    {
                        type: 'PUT_FROM_HAND_UNDER_DECK',
                        target: [['NAZGÛL']],
                    },
                ]),
            })
        );
    });

    it('Hatred Stirred : perte combat acharné Wraith → remélanger Wraith', () => {
        const text =
            getCardById('11U210')?.i18n?.en?.gameText ||
            'Each time a companion loses a fierce skirmish involving a Wraith minion, you may shuffle a Wraith card from your discard pile into your draw deck.';
        expect(parseAbilities(text, 'Hatred Stirred', '11U210')).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    optional: true,
                    trigger: {
                        type: 'LOSES_SKIRMISH',
                        loser: [['COMPANION']],
                        involving: [['WRAITH', 'MINION']],
                        fierce: true,
                    },
                    effects: [
                        {
                            type: 'PLACE_FROM_DISCARD_ON_DECK',
                            position: 'SHUFFLE',
                            target: [['WRAITH']], // « card » est stopword
                        },
                    ],
                }),
            ])
        );
    });
});

describe('Shire / Wraith deck vague 4 — runtime', () => {
    it('Inspiration : −4 × compagnons en main sur champ de bataille', () => {
        const event = {
            ...getCardById('11C36')!,
            instanceId: 'insp',
        };
        const ability = event.abilities![0]!;
        const gandalf = createCompanion({
            id: '11S33',
            instanceId: 'gandalf',
            culture: 'GANDALF',
            race: 'WIZARD',
        });
        const minion = createMinion({
            id: 'tolda',
            instanceId: 'tolda',
            strength: 10,
        });
        const companionInHand = createCompanion({
            id: 'merry',
            instanceId: 'merry-hand',
        });
        const battleground = createSite({
            id: 'site1',
            instanceId: 'site1',
            keywords: ['BATTLEGROUND'],
            siteNumber: 1,
        });
        const path = Array(9).fill(null) as ReturnType<typeof createSite>[];
        path[0] = battleground;
        const G = createGameState({
            phase: 'skirmish',
            path,
            currentSiteIndex: 0,
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [gandalf],
                    hand: [companionInHand, event],
                }),
                '1': createPlayerState('1'),
            },
            battlefield: [minion],
        });
        const ok = applyAbilityEffect(G, event, ability, ['tolda']);
        expect(ok).toBe(true);
        const mod = G.tempModifiers?.find(
            (m) => m.targetCardId === 'tolda' && m.stat === 'STRENGTH'
        );
        // 1 compagnon en main × −4 (champ de bataille).
        expect(mod?.value).toBe(-4);
    });

    it('Hatred Stirred : éligible seulement en salve acharnée', () => {
        const hatred = {
            ...getCardById('11U210')!,
            instanceId: 'hatred',
        };
        const ability = hatred.abilities![0]!;
        const companion = createCompanion({
            id: 'gandalf',
            instanceId: 'gandalf',
        });
        const wraith = {
            ...getCardById('11S225')!,
            instanceId: 'tolda',
        };
        const discardWraith = {
            ...getCardById('11S215')!,
            instanceId: 'riders',
        };
        const base = {
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [companion],
                }),
                '1': createPlayerState('1', {
                    supportArea: [hatred],
                    discard: [discardWraith],
                }),
            },
            battlefield: [wraith],
            skirmishes: [
                {
                    id: 'sk',
                    companionId: 'gandalf',
                    minionIds: ['tolda'],
                },
            ],
            pendingEvent: {
                type: 'LOSES_SKIRMISH' as const,
                loserIds: ['gandalf'],
                skirmishId: 'sk',
            },
        };

        const fierce = createGameState({
            ...base,
            isFierceAssignment: true,
        });
        expect(
            abilityMatchesTrigger(ability, fierce.pendingEvent!, hatred, fierce)
        ).toBe(true);
        expect(playerHasEligibleResponse(fierce, '1')).toBe(true);

        const normal = createGameState({
            ...base,
            isFierceAssignment: false,
        });
        expect(
            abilityMatchesTrigger(ability, normal.pendingEvent!, hatred, normal)
        ).toBe(false);
    });

    it('Moving This Way : Nazgûl de la main sous la pioche puis pioche', () => {
        const moving = {
            ...getCardById('11S213')!,
            instanceId: 'moving',
        };
        const ability = moving.abilities![0]!;
        const tolda = {
            ...getCardById('11S225')!,
            instanceId: 'tolda',
        };
        const nelya = {
            ...getCardById('11S222')!,
            instanceId: 'nelya',
        };
        const filler = {
            ...getCardById('11S209')!,
            instanceId: 'filler',
        };
        const G = createGameState({
            phase: 'shadow',
            players: {
                '0': createPlayerState('0'),
                '1': createPlayerState('1', {
                    supportArea: [moving],
                    hand: [nelya],
                    deck: [filler],
                }),
            },
            battlefield: [tolda],
        });
        const ok = applyAbilityEffect(G, moving, ability, ['nelya']);
        expect(ok).toBe(true);
        const shadow = G.players['1']!;
        expect(shadow.hand.map((c) => c.instanceId)).toEqual(['filler']);
        expect(shadow.deck.map((c) => c.instanceId)).toEqual(['nelya']);
    });
});
