import { describe, expect, it } from 'vitest';
import {
    createEngineClient,
    passBothActionWindows,
} from './createEngineClient';
import { createCard, createMinion } from './createGameState';

describe('phase de manœuvre', () => {
    it('passe à l’archerie quand les deux joueurs passent', () => {
        const engine = createEngineClient({
            startPhase: 'maneuver',
            G: {
                battlefield: [createMinion({ id: 'orc' })],
            },
        });

        expect(engine.getG().actionWindow?.isOpen).toBe(true);

        passBothActionWindows(engine);

        expect(['startOfArchery', 'archery']).toContain(engine.getCtx().phase);
    });

    it('sans séide (défaussé / aucun) → regroupement, pas archerie', () => {
        const engine = createEngineClient({
            startPhase: 'maneuver',
            G: {
                battlefield: [],
            },
        });

        passBothActionWindows(engine);

        expect(['startOfRegroup', 'regroup']).toContain(engine.getCtx().phase);
    });
});

describe('fin d’archerie — vitalité des attachements', () => {
    it('séide vit. 1 + Meneur (+1) avec 1 blessure survit au cleanup', () => {
        const leader = createCard({
            id: '10R48',
            kind: 'SHADOW',
            type: 'CONDITION',
            culture: 'RAIDER',
            title: 'Seasoned Leader',
            vitality: 1,
        });
        const southron = createMinion({
            id: 'southron',
            culture: 'RAIDER',
            vitality: 1,
            wounds: 1,
            attachments: [leader],
        });

        const engine = createEngineClient({
            startPhase: 'archery',
            G: {
                battlefield: [southron],
            },
        });

        passBothActionWindows(engine);

        const stillThere = engine
            .getG()
            .battlefield?.some(
                (c) => (c.instanceId || c.id) === 'southron' && !c.isDead
            );
        expect(stillThere).toBe(true);
        expect(engine.getCtx().phase).toBe('assignment');
    });
});
