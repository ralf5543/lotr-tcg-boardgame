import { describe, expect, it } from 'vitest';
import { parseAbilities } from '../../../scripts/convert/parsers';
import { getCardById } from '../cardsData';
import { resolveWhenAssigned } from '../engine/abilities/whenAssigned';
import { getEffectiveStrength } from '../../utils/cardStats';
import { getKeywordValue } from '../engine/keywords/keywordUtils';
import {
    createGameState,
    createPlayerState,
    createSite,
} from './createGameState';

describe('Starter Mouth of Sauron — vague 2', () => {
    it('11U159 Théoden : spot Gandalf → muster ; plaines → Rohan Man +1', () => {
        const text =
            'While you can spot a <symbol>gandalf</symbol> companion, Théoden gains **muster.** (At the start of the regroup phase, you may discard a card from hand to draw a card.) While Théoden is at a battleground or plains site each <symbol>rohan</symbol> Man is strength +1.';
        const parsed = parseAbilities(text, 'Théoden', '11U159');
        expect(parsed).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    trigger: {
                        type: 'WHILE',
                        spot: [
                            {
                                count: 1,
                                target: [['GANDALF', 'COMPANION']],
                            },
                        ],
                    },
                    effects: [
                        expect.objectContaining({
                            type: 'MODIFY_KEYWORD',
                            keyword: 'MUSTER',
                            target: 'SELF',
                        }),
                    ],
                }),
                expect.objectContaining({
                    trigger: {
                        type: 'WHILE',
                        atSiteKeywords: ['BATTLEGROUND', 'PLAINS'],
                    },
                    effects: [
                        expect.objectContaining({
                            type: 'MODIFY_STAT',
                            stat: 'STRENGTH',
                            value: 1,
                            target: [['ROHAN', 'MAN']],
                        }),
                    ],
                }),
            ])
        );

        const card = getCardById('11U159')!;
        expect(card.abilities?.length).toBeGreaterThanOrEqual(2);

        const theoden = {
            ...card,
            instanceId: 'theoden',
            abilities: card.abilities,
        };
        const gandalf = {
            ...getCardById('11S33')!,
            instanceId: 'gandalf',
        };
        const eored = {
            ...getCardById('12S113')!,
            instanceId: 'eored',
        };
        const plains = createSite({
            id: '11S253',
            siteNumber: 1,
            keywords: ['PLAINS'],
        });

        const G = createGameState({
            currentSiteIndex: 0,
            path: [plains, null, null, null, null, null, null, null, null],
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [theoden, gandalf, eored],
                    currentSiteIndex: 0,
                }),
                '1': createPlayerState('1'),
            },
        });

        expect(getKeywordValue(theoden, 'MUSTER', G)).toBeGreaterThanOrEqual(0);
        // Éored 5 +3 plaines (propre) +1 Théoden +2 Gandalf (région 1) = 11
        expect(getEffectiveStrength(eored, G)).toBe(11);
        // Théoden 7 +1 plaines +2 Gandalf = 10
        expect(getEffectiveStrength(theoden, G)).toBe(10);
    });

    it('12S55 Brutal Easterling : assigné à un compagnon épuisé → acharné', () => {
        const text =
            'Each time this minion is assigned to skirmish an exhausted companion, it is **fierce** until the regroup phase.';
        const parsed = parseAbilities(text, 'Brutal Easterling', '12S55');
        expect(parsed?.[0]).toMatchObject({
            trigger: {
                type: 'WHEN_ASSIGNED',
                by: 'FREE_PEOPLE',
                toExhaustedCompanion: true,
            },
            effects: [
                {
                    type: 'ADD_TEMP_KEYWORD',
                    keyword: 'FIERCE',
                    target: 'SELF',
                    expiresAtPhase: 'REGROUP',
                },
            ],
        });
        expect(getCardById('12S55')?.abilities?.[0]).toMatchObject({
            trigger: parsed![0]!.trigger,
            effects: parsed![0]!.effects,
        });

        const brutal = {
            ...getCardById('12S55')!,
            instanceId: 'brutal',
        };
        const frodo = {
            ...getCardById('11S164')!,
            instanceId: 'frodo',
            wounds: 3,
        };
        const G = createGameState({
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [frodo],
                }),
                '1': createPlayerState('1'),
            },
            battlefield: [brutal],
        });

        resolveWhenAssigned(G, brutal, 'FREE_PEOPLE', frodo);
        expect(
            brutal.tempKeywords?.some(
                (k) => String(k.keyword).toUpperCase() === 'FIERCE'
            )
        ).toBe(true);

        const fresh = {
            ...getCardById('12S55')!,
            instanceId: 'brutal2',
        };
        const healthy = {
            ...getCardById('11S164')!,
            instanceId: 'frodo2',
            wounds: 0,
        };
        resolveWhenAssigned(G, fresh, 'FREE_PEOPLE', healthy);
        expect(fresh.tempKeywords?.length || 0).toBe(0);
    });

    it('11C89 Long Battle Bow : Bearer Archer + when played → FP exert Man', () => {
        const text =
            'Bearer must be a <symbol>men</symbol> minion.\n Bearer is an **Archer.** When you play this possession, you may make the Free Peoples player exert his or her man.';
        const parsed = parseAbilities(text, 'Long Battle Bow', '11C89');
        expect(parsed).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    trigger: { type: 'WHEN_PLAYED' },
                    optional: true,
                    effects: [
                        expect.objectContaining({
                            type: 'EXERT',
                            count: 1,
                            target: [['MAN']],
                            chooser: 'FREE_PEOPLE',
                        }),
                    ],
                }),
                expect.objectContaining({
                    trigger: { type: 'WHILE' },
                    effects: [
                        expect.objectContaining({
                            type: 'MODIFY_KEYWORD',
                            keyword: 'ARCHER',
                            target: 'BEARER',
                        }),
                    ],
                    source: 'ATTACHMENT',
                }),
            ])
        );
        expect(getCardById('11C89')?.abilities?.[0]).toMatchObject({
            trigger: { type: 'WHEN_PLAYED' },
            effects: [
                expect.objectContaining({
                    type: 'EXERT',
                    chooser: 'FREE_PEOPLE',
                }),
            ],
        });
    });
});
