import { describe, expect, it } from 'vitest';
import { applyAbilityEffect } from '../engine/abilities/applyAbilityEffect';
import { resolvePendingFpDiscard } from '../logic/fpDiscardAbility';
import { getCardById } from '../cardsData';
import {
    createCompanion,
    createGameState,
    createMinion,
    createPlayerState,
} from './createGameState';
import type { Ability } from '../types';

describe('11C89 Long Battle Bow — make FP exert', () => {
    it('when played optionnel → pending FP → Homme affaibli (pas Ombre)', () => {
        const bow = {
            ...getCardById('11C89')!,
            instanceId: 'bow',
        };
        const whenPlayed = bow.abilities?.find(
            (ab) => ab.trigger?.type === 'WHEN_PLAYED'
        ) as Ability;
        expect(whenPlayed?.effects?.[0]).toMatchObject({
            type: 'EXERT',
            chooser: 'FREE_PEOPLE',
            target: [['MAN']],
        });

        const theoden = createCompanion({
            id: 'theoden',
            instanceId: 'theoden',
            culture: 'ROHAN',
            race: 'MAN',
            vitality: 3,
            wounds: 0,
            keywords: ['MAN'],
        });
        // Matchers : race/culture MAN via type tokens
        theoden.race = 'Man';
        const brutal = createMinion({
            id: 'brutal',
            instanceId: 'brutal',
            culture: 'MEN',
        });
        brutal.attachments = [bow];

        const G = createGameState({
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [theoden],
                }),
                '1': createPlayerState('1'),
            },
            battlefield: [brutal],
        });

        expect(applyAbilityEffect(G, bow, whenPlayed)).toBe(true);
        expect(G.pendingFpDiscard).toMatchObject({
            playerId: '0',
            kind: 'EXERT',
            sourceInstanceId: 'bow',
        });
        // Ombre n’a pas affaibli.
        expect(theoden.wounds || 0).toBe(0);

        expect(resolvePendingFpDiscard(G, '0', 'theoden')).toBe(true);
        expect(G.pendingFpDiscard).toBeUndefined();
        expect(theoden.wounds).toBe(1);
    });
});
