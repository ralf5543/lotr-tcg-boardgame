import { describe, expect, it } from 'vitest';
import { applyDevPreset } from '../dev/presets';
import { isCardActive } from '../logic/activeCards';
import { forEachInPlayCard } from '../engine/abilities/resolveCostTarget';
import { getCalculatedStrength } from '../logic/stats/statCalculator';
import { createGameState } from './createGameState';

describe('ACTIVE_CARDS preset — Une Promesse adverse', () => {
    it('Frodon et Sam restent sans le +1 des Une Promesse adverses', () => {
        const G = createGameState();
        applyDevPreset(G, 'ACTIVE_CARDS');
        const fp = G.players[G.fpPlayerId || '0']!;
        const sh = G.players[(G.fpPlayerId || '0') === '0' ? '1' : '0']!;
        const frodo = fp.fellowshipArea.find(
            (c) => c.instanceId === 'dev-act-frodo'
        )!;
        const sam = fp.fellowshipArea.find(
            (c) => c.instanceId === 'dev-act-sam'
        )!;
        const promises = (sh.supportArea || []).filter((c) => c.id === '2R112');
        expect(promises).toHaveLength(3);
        for (const p of promises) {
            expect(isCardActive(G, p)).toBe(false);
        }

        const visited: string[] = [];
        forEachInPlayCard(G, (c) => visited.push(c.instanceId || c.id));
        expect(visited.some((id) => id.startsWith('dev-act-promise'))).toBe(
            false
        );

        // Frodon 3 + anneau 1 ; Sam 3. Gandalf en région 3 = pas de +2 aux autres.
        expect(getCalculatedStrength(G, frodo)).toBe(4);
        expect(getCalculatedStrength(G, sam)).toBe(3);
    });
});
