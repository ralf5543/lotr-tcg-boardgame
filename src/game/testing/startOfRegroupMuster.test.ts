import { describe, expect, it } from 'vitest';
import { getCardById } from '../cardsData';
import { mandatoryPromptBlocksActor } from '../logic/interactionCleanup';
import { assignMinion } from '../moves/assignmentMoves';
import { createEngineClient } from './createEngineClient';
import {
    createCard,
    createCompanion,
    createGameState,
    createMinion,
    createPlayerState,
} from './createGameState';
import type { CardState } from '../types';

const handCards = (prefix: string, count: number) =>
    Array.from({ length: count }, (_, i) =>
        createCard({ id: `${prefix}-${i}`, title: `${prefix} ${i}` })
    );

describe('début de ralliement — muster + capacités', () => {
    it('finir le muster des deux camps ne saute pas Worthy of Mordor', () => {
        const worthy = {
            ...getCardById('12C160')!,
            instanceId: 'worthy',
        } as CardState;
        const uruk = createMinion({
            id: 'uruk',
            instanceId: 'uruk',
            culture: 'URUK-HAI',
            race: 'URUK-HAI',
            keywords: ['URUK-HAI', 'MUSTER'],
        });
        const frodo = createCompanion({
            id: 'frodo',
            instanceId: 'frodo',
            keywords: ['RING-BEARER', 'MUSTER'],
        });

        const engine = createEngineClient({
            startPhase: 'startOfRegroup',
            playerID: '0',
            G: {
                twilightPool: 3,
                battlefield: [uruk],
                players: {
                    '0': createPlayerState('0', {
                        fellowshipArea: [frodo],
                        hand: handCards('fp', 3),
                        deck: handCards('fp-deck', 4),
                    }),
                    '1': createPlayerState('1', {
                        supportArea: [worthy],
                        hand: handCards('sh', 3),
                        deck: handCards('sh-deck', 4),
                    }),
                },
            },
        });

        expect(engine.getCtx().phase).toBe('startOfRegroup');
        expect(engine.getG().musterState).toBeDefined();
        expect(engine.getG().startOfPhaseState?.players['1']?.isDone).toBe(
            false
        );

        engine.moves.confirmMuster();
        expect(engine.getCtx().phase).toBe('startOfRegroup');
        expect(engine.getG().musterState?.players['0']?.isDone).toBe(true);

        engine.updatePlayerID('1');
        engine.moves.confirmMuster();

        // Muster fini → on reste en début de ralliement pour Digne du Mordor.
        expect(engine.getCtx().phase).toBe('startOfRegroup');
        expect(engine.getG().musterState).toBeUndefined();
        expect(engine.getG().startOfPhaseState?.players['1']?.isDone).toBe(
            false
        );
    });

    it('activer Worthy pendant muster ouvert ne saute pas le muster FP', () => {
        const worthy = {
            ...getCardById('12C160')!,
            instanceId: 'worthy',
        } as CardState;
        const uruk = createMinion({
            id: 'uruk',
            instanceId: 'uruk',
            culture: 'URUK-HAI',
            race: 'URUK-HAI',
            keywords: ['URUK-HAI'],
        });
        const frodo = createCompanion({
            id: 'frodo',
            instanceId: 'frodo',
            keywords: ['RING-BEARER', 'MUSTER'],
        });

        const engine = createEngineClient({
            startPhase: 'startOfRegroup',
            playerID: '1',
            G: {
                twilightPool: 3,
                battlefield: [uruk],
                players: {
                    '0': createPlayerState('0', {
                        fellowshipArea: [frodo],
                        hand: handCards('fp', 3),
                        deck: handCards('fp-deck', 4),
                    }),
                    '1': createPlayerState('1', {
                        supportArea: [worthy],
                        hand: handCards('sh', 2),
                        deck: handCards('sh-deck', 2),
                    }),
                },
            },
        });

        expect(engine.getG().musterState?.players['0']?.isDone).toBe(false);
        // Ombre n’a pas de muster → déjà « done » côté muster.
        expect(engine.getG().musterState?.players['1']?.isDone).toBe(true);

        const abilityId = worthy.abilities![0]!.id;
        engine.moves.activateAbility('worthy', abilityId, 'uruk');

        // FP n’a pas encore validé son muster → on ne quitte pas.
        expect(engine.getCtx().phase).toBe('startOfRegroup');
        expect(engine.getG().musterState?.players['0']?.isDone).toBe(false);
    });
});

describe('affectation bloquée pendant choix forcé adverse', () => {
    it('FP est bloqué tant que l’Ombre n’a pas choisi (Homme Courroucé)', () => {
        const hillman = {
            ...getCardById('12C78')!,
            instanceId: 'hillman',
        } as CardState;
        const other = createMinion({
            id: 'other',
            instanceId: 'other',
            vitality: 3,
        });
        const frodo = createCompanion({
            id: 'frodo',
            instanceId: 'frodo',
            keywords: ['RING-BEARER'],
        });
        const eomer = createCompanion({
            id: 'eomer',
            instanceId: 'eomer',
        });

        const G = createGameState({
            assignmentStep: 'FP_ASSIGN',
            twilightPool: 4,
            path: [
                {
                    id: 'fort',
                    siteNumber: 1,
                    keywords: ['BATTLEGROUND'],
                    twilightCost: 0,
                    name: 'Fort',
                },
            ],
            battlefield: [hillman, other],
            skirmishes: [
                {
                    id: 'skirmish_frodo',
                    companionId: 'frodo',
                    minionIds: ['hillman'],
                },
            ],
            pendingForcedChoice: {
                playerId: '1',
                sourceInstanceId: 'hillman',
                abilityId: hillman.abilities![0]!.id,
                cancelable: false,
            },
            players: {
                '0': createPlayerState('0', {
                    currentSiteIndex: 0,
                    fellowshipArea: [frodo, eomer],
                }),
                '1': createPlayerState('1', { currentSiteIndex: 0 }),
            },
        });

        expect(mandatoryPromptBlocksActor(G, '0')).toMatch(/adverse/);
        expect(mandatoryPromptBlocksActor(G, '1')).toMatch(/choix/);

        const result = assignMinion(
            {
                G,
                ctx: { phase: 'assignment' },
                playerID: '0',
                events: {},
            },
            'other',
            'eomer'
        );
        expect(result).toBe('INVALID_MOVE');
        expect(
            G.skirmishes.find((s: { companionId: string }) => s.companionId === 'eomer')
        ).toBeUndefined();
    });
});
