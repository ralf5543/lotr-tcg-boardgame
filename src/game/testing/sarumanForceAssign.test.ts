import { describe, expect, it } from 'vitest';
import { getCardById } from '../cardsData';
import {
    abilityNeedsCostDesignation,
    abilityNeedsEffectDesignation,
    getCostDesignationCandidates,
    getEffectDesignationCount,
    getEffectDesignationCandidates,
} from '../engine/abilities/designation';
import { activateAbility } from '../moves/abilityMoves';
import type { LotrMoveContext } from '../types';
import {
    createCompanion,
    createGameState,
    createMinion,
    createPlayerState,
} from './createGameState';

function setupSaruman(cardId: '0P11' | '3C69' = '0P11') {
    const saruman = {
        ...getCardById(cardId)!,
        instanceId: 'saruman',
    };
    const uruk = createMinion({
        id: 'uruk',
        instanceId: 'uruk',
        culture: 'ISENGARD',
        type: 'MINION',
        title: 'Uruk',
        strength: 8,
        vitality: 2,
    });
    const frodo = createCompanion({
        id: 'frodo',
        instanceId: 'frodo',
        keywords: ['RING-BEARER'],
        strength: 3,
        vitality: 4,
    });
    const gandalf = createCompanion({
        id: 'gandalf',
        instanceId: 'gandalf',
        title: 'Gandalf',
        strength: 7,
        vitality: 4,
    });
    const G = createGameState({
        fpPlayerId: '0',
        assignmentStep: 'ACTIONS',
        battlefield: [saruman, uruk],
        skirmishes: [],
        actionWindow: {
            isOpen: true,
            activePlayerId: '1',
            title: 'ASSIGNMENT',
            message: '',
            canPass: true,
            passesCount: 0,
        },
        players: {
            '0': createPlayerState('0', {
                fellowshipArea: [frodo, gandalf],
            }),
            '1': createPlayerState('1'),
        },
    });
    return { G, saruman, uruk, frodo, gandalf, ability: saruman.abilities![0]! };
}

describe('Saruman 0P11 / 3C69 — FORCE_ASSIGN Affectation', () => {
    it.each(['0P11', '3C69'] as const)(
        '%s : 1 cible d’effet (compagnon) malgré minion COST_TARGET',
        (cardId) => {
            const { G, saruman, ability } = setupSaruman(cardId);
            expect(abilityNeedsCostDesignation(G, saruman, ability, '1')).toBe(
                true
            );
            expect(abilityNeedsEffectDesignation(G, saruman, ability)).toBe(
                true
            );
            expect(getEffectDesignationCount(G, saruman, ability)).toBe(1);
            expect(
                getCostDesignationCandidates(G, saruman, ability, '1').map(
                    (c) => c.instanceId
                )
            ).toEqual(['uruk']);
            expect(
                getEffectDesignationCandidates(G, saruman, ability).map(
                    (c) => c.instanceId
                )
            ).toEqual(['gandalf']);
        }
    );

    it('activateAbility ouvre la fenêtre Empêcher (affaiblir le compagnon)', () => {
        const { G, saruman, ability } = setupSaruman('0P11');
        const ctx = {
            G,
            ctx: { phase: 'assignment', currentPlayer: '1' },
            playerID: '1',
            events: {},
        } as unknown as LotrMoveContext;

        const result = activateAbility(
            ctx,
            'saruman',
            ability.id,
            'uruk',
            undefined,
            'gandalf'
        );
        expect(result).not.toBe('INVALID_MOVE');
        expect(saruman.wounds).toBe(1);
        expect(G.pendingEvent).toEqual({
            type: 'ABOUT_TO_FORCE_ASSIGN',
            minionId: 'uruk',
            companionId: 'gandalf',
        });
        expect(G.skirmishes).toEqual([]);
    });
});
