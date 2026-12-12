import { describe, expect, it } from 'vitest';
import { getCardById } from '../cardsData';
import { applyEventAbility } from '../engine/abilities/playEventAbility';
import { getCalculatedStrength } from '../logic/stats/statCalculator';
import {
    createCompanion,
    createGameState,
    createMinion,
    createPlayerState,
} from './createGameState';

describe('7U178 Foul Clutches / Serres Immondes', () => {
    it('refuse sans défausse main, applique +3 après 3 défausses + Nazgûl', () => {
        const event = {
            ...getCardById('7U178')!,
            instanceId: 'foul-event',
        };
        const nazgul = createMinion({
            id: '11S220',
            instanceId: 'nazgul',
            title: 'Úlairë Cantëa',
            race: 'NAZGÛL',
            culture: 'WRAITH',
            strength: 10,
            keywords: ['NAZGÛL'],
        });
        // Matchers NAZGÛL : culture WRAITH ou race / titre — forcer race.
        nazgul.race = 'Nazgûl';
        const handFiller = [
            {
                ...getCardById('11S213')!,
                instanceId: 'h1',
            },
            {
                ...getCardById('11S215')!,
                instanceId: 'h2',
            },
            {
                ...getCardById('11S209')!,
                instanceId: 'h3',
            },
        ];
        const frodo = createCompanion({
            id: 'frodo',
            instanceId: 'frodo',
            strength: 3,
        });
        const G = createGameState({
            fpPlayerId: '0',
            twilightPool: 2,
            battlefield: [nazgul],
            skirmishes: [
                {
                    id: 'sk1',
                    companionId: 'frodo',
                    minionIds: ['nazgul'],
                    isResolved: false,
                },
            ],
            activeSkirmishId: 'sk1',
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [frodo],
                }),
                '1': createPlayerState('1', {
                    hand: [...handFiller],
                    discard: [],
                }),
            },
        });

        expect(
            applyEventAbility(G, event, 'skirmish', 'nazgul')
        ).toBe(false);
        expect(getCalculatedStrength(G, nazgul)).toBe(10);

        expect(
            applyEventAbility(G, event, 'skirmish', 'nazgul', [
                'h1',
                'h2',
                'h3',
            ])
        ).toBe(true);
        expect(G.players['1']!.hand).toHaveLength(0);
        expect(G.players['1']!.discard).toHaveLength(3);
        expect(getCalculatedStrength(G, nazgul)).toBe(13);
    });
});
