import { describe, expect, it } from 'vitest';
import { getCardById } from '../cardsData';
import { isCardActive } from '../logic/activeCards';
import { forEachInPlayCard } from '../engine/abilities/resolveCostTarget';
import { getCalculatedStrength } from '../logic/stats/statCalculator';
import {
    createGameState,
    createPlayerState,
} from './createGameState';

describe('cartes actives — Une Promesse adverse (2R112)', () => {
    it('Frodon et Sam restent sans le +1 des Une Promesse adverses', () => {
        const frodoBase = getCardById('11S164')!;
        const ring = { ...getCardById('11S2')!, instanceId: 'ring' };
        const frodo = {
            ...frodoBase,
            instanceId: 'frodo',
            attachments: [ring],
        };
        const sam = { ...getCardById('11U172')!, instanceId: 'sam' };
        const promises = [1, 2, 3].map((n) => ({
            ...getCardById('2R112')!,
            instanceId: `promise-${n}`,
        }));
        const G = createGameState({
            fpPlayerId: '0',
            currentSiteIndex: 6,
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [frodo, sam],
                    currentSiteIndex: 6,
                }),
                '1': createPlayerState('1', {
                    supportArea: promises,
                    currentSiteIndex: 6,
                }),
            },
        });
        // Chemin minimal : site 7 = région 3 (évite un éventuel buff région 1).
        G.path = Array.from({ length: 9 }, (_, i) => ({
            id: `site-${i + 1}`,
            instanceId: `site-${i + 1}`,
            kind: 'SITE' as const,
            type: 'SITE' as const,
            siteNumber: i + 1,
            ownerId: i === 0 ? '0' : '1',
            twilightCost: 0,
            name: `Site ${i + 1}`,
        }));

        for (const p of promises) {
            expect(isCardActive(G, p)).toBe(false);
        }
        const visited: string[] = [];
        forEachInPlayCard(G, (c) => visited.push(c.instanceId || c.id));
        expect(visited.some((id) => id.startsWith('promise-'))).toBe(false);

        expect(getCalculatedStrength(G, frodo)).toBe(
            (Number(frodo.strength) || 0) + (Number(ring.strength) || 0)
        );
        expect(getCalculatedStrength(G, sam)).toBe(Number(sam.strength) || 0);
    });
});
