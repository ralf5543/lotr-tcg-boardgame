import { describe, expect, it } from 'vitest';
import { getCardById } from '../cardsData';
import { applyAbilityEffect } from '../engine/abilities/applyAbilityEffect';
import { forEachInPlayCard } from '../engine/abilities/resolveCostTarget';
import { getCalculatedStrength } from '../logic/stats/statCalculator';
import { isCardActive } from '../logic/activeCards';
import type { Ability } from '../types';
import {
    createCard,
    createCompanion,
    createGameState,
    createMinion,
    createPlayerState,
} from './createGameState';

describe('cartes actives / inactives (CR)', () => {
    it('soutien FP du joueur Ombre = inactif ; soutien Ombre du joueur Ombre = actif', () => {
        const fpCond = createCard({
            id: 'fp-cond',
            instanceId: 'fp-cond',
            kind: 'FREE_PEOPLE',
            type: 'CONDITION',
        });
        const shadowCond = createCard({
            id: 'sh-cond',
            instanceId: 'sh-cond',
            kind: 'SHADOW',
            type: 'CONDITION',
        });
        const G = createGameState({
            fpPlayerId: '0',
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [createCompanion({ id: 'frodo' })],
                    supportArea: [
                        createCard({
                            id: 'my-fp',
                            instanceId: 'my-fp',
                            kind: 'FREE_PEOPLE',
                            type: 'CONDITION',
                        }),
                        createCard({
                            id: 'my-shadow-left',
                            instanceId: 'my-shadow-left',
                            kind: 'SHADOW',
                            type: 'CONDITION',
                        }),
                    ],
                }),
                '1': createPlayerState('1', {
                    fellowshipArea: [
                        createCompanion({ id: 'dormant-comp' }),
                    ],
                    supportArea: [fpCond, shadowCond],
                }),
            },
        });

        expect(isCardActive(G, fpCond)).toBe(false);
        expect(isCardActive(G, shadowCond)).toBe(true);
        expect(
            isCardActive(G, G.players['0']!.supportArea![0]!)
        ).toBe(true);
        expect(
            isCardActive(G, G.players['0']!.supportArea![1]!)
        ).toBe(false);

        const seen: string[] = [];
        forEachInPlayCard(G, (c) => {
            seen.push(c.instanceId || c.id);
        });
        expect(seen).toContain('my-fp');
        expect(seen).toContain('sh-cond');
        expect(seen).not.toContain('fp-cond');
        expect(seen).not.toContain('my-shadow-left');
        expect(seen).not.toContain('dormant-comp');
    });

    it('WHILE FP adverse n’applique pas de bonus à la compagnie active', () => {
        const whileAbility: Ability = {
            id: 'buff:0',
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'STRENGTH',
                    value: 3,
                    target: [['COMPANION']],
                },
            ],
            source: 'SELF',
        };
        const enemyBuff = createCard({
            id: 'enemy-buff',
            instanceId: 'enemy-buff',
            kind: 'FREE_PEOPLE',
            type: 'CONDITION',
            abilities: [whileAbility],
        });
        const frodo = createCompanion({
            id: 'frodo',
            instanceId: 'frodo',
            strength: 3,
        });
        const G = createGameState({
            fpPlayerId: '0',
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [frodo],
                }),
                '1': createPlayerState('1', {
                    supportArea: [enemyBuff],
                }),
            },
        });

        expect(getCalculatedStrength(G, frodo)).toBe(3);
    });

    it('Sleep, Caradhras : défausse seulement les situations actives', () => {
        const ability: Ability = {
            id: '1C84:0',
            phases: ['FELLOWSHIP'],
            cost: [],
            effects: [
                { type: 'DISCARD_ALL', target: [['CONDITION']] },
            ],
            source: 'SELF',
        };
        const event = createCard({
            id: '1C84',
            kind: 'FREE_PEOPLE',
            type: 'EVENT',
            abilities: [ability],
        });
        const myFp = createCard({
            id: 'my-fp',
            instanceId: 'my-fp',
            kind: 'FREE_PEOPLE',
            type: 'CONDITION',
        });
        const myShadow = createCard({
            id: 'my-sh',
            instanceId: 'my-sh',
            kind: 'SHADOW',
            type: 'CONDITION',
        });
        const theirFp = createCard({
            id: 'their-fp',
            instanceId: 'their-fp',
            kind: 'FREE_PEOPLE',
            type: 'CONDITION',
        });
        const theirShadow = createCard({
            id: 'their-sh',
            instanceId: 'their-sh',
            kind: 'SHADOW',
            type: 'CONDITION',
        });
        const G = createGameState({
            fpPlayerId: '0',
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [
                        createCompanion({ id: 'gandalf', title: 'Gandalf' }),
                    ],
                    supportArea: [myFp, myShadow],
                    discard: [],
                }),
                '1': createPlayerState('1', {
                    supportArea: [theirFp, theirShadow],
                    discard: [],
                }),
            },
        });

        applyAbilityEffect(G, event, ability);

        const fpSupport = G.players['0']!.supportArea || [];
        const shSupport = G.players['1']!.supportArea || [];
        expect(fpSupport.map((c) => c.instanceId)).toEqual(['my-sh']);
        expect(shSupport.map((c) => c.instanceId)).toEqual(['their-fp']);
    });

    it('séide / attachement Ombre sur compagnon FP restent actifs', () => {
        const tip = createCard({
            id: 'tip',
            instanceId: 'tip',
            kind: 'SHADOW',
            type: 'CONDITION',
        });
        const frodo = createCompanion({
            id: 'frodo',
            instanceId: 'frodo',
            attachments: [tip],
        });
        const orc = createMinion({ id: 'orc', instanceId: 'orc' });
        const G = createGameState({
            fpPlayerId: '0',
            battlefield: [orc],
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [frodo],
                }),
                '1': createPlayerState('1'),
            },
        });

        expect(isCardActive(G, tip)).toBe(true);
        expect(isCardActive(G, orc)).toBe(true);
    });

    it('Sleep, Caradhras ne coupe pas le +1/shire de Sam (10P122)', () => {
        const sam = { ...getCardById('10P122')!, instanceId: 'sam' };
        const frodo = createCompanion({
            id: 'frodo',
            instanceId: 'frodo',
            title: 'Frodo',
            culture: 'SHIRE',
            keywords: ['RING-BEARER'],
            strength: 3,
        });
        const pippin = createCompanion({
            id: 'pippin',
            instanceId: 'pippin',
            culture: 'SHIRE',
            strength: 3,
        });
        const myCond = createCard({
            id: 'my-cond',
            instanceId: 'my-cond',
            kind: 'FREE_PEOPLE',
            type: 'CONDITION',
        });
        const theirPromise = {
            ...getCardById('2R112')!,
            instanceId: 'their-promise',
        };
        const sleepAbility: Ability = {
            id: '1C84:0',
            phases: ['FELLOWSHIP'],
            cost: [],
            effects: [{ type: 'DISCARD_ALL', target: [['CONDITION']] }],
            source: 'SELF',
        };
        const sleep = createCard({
            id: '1C84',
            kind: 'FREE_PEOPLE',
            type: 'EVENT',
            abilities: [sleepAbility],
        });
        const G = createGameState({
            fpPlayerId: '0',
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [frodo, sam, pippin],
                    supportArea: [myCond],
                }),
                '1': createPlayerState('1', {
                    supportArea: [theirPromise],
                }),
            },
        });

        // base 3 + 3 compagnons Comté (Sam inclus)
        expect(getCalculatedStrength(G, sam)).toBe(6);
        // Une Promesse adverse inactive : pas de +1 parasite
        expect(getCalculatedStrength(G, frodo)).toBe(3);

        applyAbilityEffect(G, sleep, sleepAbility);

        expect(G.players['0']!.supportArea || []).toHaveLength(0);
        expect(G.players['1']!.supportArea?.map((c) => c.instanceId)).toEqual([
            'their-promise',
        ]);
        expect(getCalculatedStrength(G, sam)).toBe(6);
        expect(sam.abilities?.some((a) => a.id === '10P122:1')).toBe(true);
    });
});
