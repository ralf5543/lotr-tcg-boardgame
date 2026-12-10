import { describe, expect, it } from 'vitest';
import { parseAbilities } from '../../../scripts/convert/parsers';
import { getCardById } from '../cardsData';
import { applyAbilityEffect } from '../engine/abilities/applyAbilityEffect';
import {
    abilityMatchesTrigger,
    playerHasEligibleResponse,
} from '../engine/responseWindow';
import { resolveSkirmish } from '../logic/skirmish';
import { countSitesWithAnyKeyword } from '../logic/sites';
import {
    createCompanion,
    createGameState,
    createMinion,
    createPlayerState,
    createSite,
} from './createGameState';

describe('Shire / Wraith deck vague 2 — parsers', () => {
    it('Toldëa : victoire → peut jouer le prochain site', () => {
        const text =
            getCardById('11S225')?.i18n?.en?.gameText ||
            '**Fierce.** Each time Úlairë Toldëa wins a skirmish, you may play the fellowship\'s next site.';
        expect(parseAbilities(text, 'Úlairë Toldëa', '11S225')).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    optional: true,
                    trigger: {
                        type: 'WINS_SKIRMISH',
                        winner: 'SELF',
                    },
                    effects: [
                        expect.objectContaining({
                            type: 'PLAY_NEXT_SITE',
                            from: 'SITES_DECK',
                        }),
                    ],
                }),
            ])
        );
    });

    it('Concerning Hobbits : +1 par site résidence|forêt sur le chemin', () => {
        const text =
            getCardById('11S161')?.i18n?.en?.gameText ||
            'For each dwelling and forest site on the adventure path, make a Hobbit strength +1.';
        expect(parseAbilities(text, 'Concerning Hobbits', '11S161')).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    effects: [
                        expect.objectContaining({
                            type: 'ADD_TEMP_STAT',
                            stat: 'STRENGTH',
                            value: 1,
                            target: [['HOBBIT']],
                            perSpotSiteKeywords: {
                                keywords: ['DWELLING', 'FOREST'],
                            },
                        }),
                    ],
                }),
            ])
        );
    });

    it('Drawn to its Power : mort compagnon au combat Nazgûl → fardeau', () => {
        const text =
            getCardById('11S209')?.i18n?.en?.gameText ||
            'Each time a companion is killed in a skirmish involving a Nazgûl, add a burden.';
        expect(parseAbilities(text, 'Drawn to its Power', '11S209')).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    optional: false,
                    trigger: {
                        type: 'CHARACTER_DIES',
                        target: [['COMPANION']],
                        involving: [['NAZGÛL']],
                    },
                    effects: [
                        expect.objectContaining({
                            type: 'ADD_BURDENS',
                            count: 1,
                        }),
                    ],
                }),
            ])
        );
    });
});

describe('Shire / Wraith deck vague 2 — runtime', () => {
    it('countSitesWithAnyKeyword compte 1× par site (même double terrain)', () => {
        const dwelling = createSite({
            id: 'd1',
            siteNumber: 1,
            keywords: ['DWELLING'],
        });
        const both = createSite({
            id: 'd2',
            siteNumber: 2,
            keywords: ['DWELLING', 'FOREST'],
        });
        const plains = createSite({
            id: 'p3',
            siteNumber: 3,
            keywords: ['PLAINS'],
        });
        const G = createGameState({
            path: [
                dwelling,
                both,
                plains,
                null,
                null,
                null,
                null,
                null,
                null,
            ],
        });
        expect(countSitesWithAnyKeyword(G, ['DWELLING', 'FOREST'])).toBe(2);
    });

    it('Concerning Hobbits : +N temp selon sites du chemin', () => {
        const event = {
            ...getCardById('11S161')!,
            instanceId: 'concerning',
        };
        const hobbit = createCompanion({
            id: 'hob',
            instanceId: 'hob',
            culture: 'SHIRE',
            race: 'HOBBIT',
            strength: 3,
        });
        const dwelling = createSite({
            id: 'd1',
            siteNumber: 1,
            keywords: ['DWELLING'],
        });
        const forest = createSite({
            id: 'f2',
            siteNumber: 2,
            keywords: ['FOREST'],
        });
        const G = createGameState({
            currentSiteIndex: 0,
            path: [
                dwelling,
                forest,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
            ],
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [hobbit],
                    hand: [event],
                }),
                '1': createPlayerState('1'),
            },
        });
        const ability = event.abilities![0]!;
        const ok = applyAbilityEffect(G, event, ability, ['hob']);
        expect(ok).toBe(true);
        const mod = G.tempModifiers?.find(
            (m) => m.targetCardId === 'hob' && m.stat === 'STRENGTH'
        );
        expect(mod?.value).toBe(2);
    });

    it('Drawn to its Power : éligible seulement si le combat implique un Nazgûl', () => {
        const drawn = {
            ...getCardById('11S209')!,
            instanceId: 'drawn',
        };
        const ability = drawn.abilities![0]!;
        const dead = createCompanion({
            id: 'dead',
            instanceId: 'dead',
            isDead: true,
        });
        const nazgul = {
            ...getCardById('11S225')!,
            instanceId: 'nazgul',
        };
        const orc = createMinion({
            id: 'orc',
            instanceId: 'orc',
            race: 'ORC',
        });

        const withNazgul = createGameState({
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [dead],
                    supportArea: [drawn],
                    burdens: 0,
                }),
                '1': createPlayerState('1'),
            },
            battlefield: [nazgul],
            skirmishes: [
                {
                    id: 'sk-n',
                    companionId: 'dead',
                    minionIds: ['nazgul'],
                },
            ],
            activeSkirmishId: 'sk-n',
            pendingEvent: {
                type: 'CHARACTER_DIES',
                deadCardId: 'dead',
                skirmishId: 'sk-n',
            },
        });
        expect(
            abilityMatchesTrigger(
                ability,
                withNazgul.pendingEvent,
                drawn,
                withNazgul
            )
        ).toBe(true);

        const withOrc = createGameState({
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [dead],
                    supportArea: [drawn],
                    burdens: 0,
                }),
                '1': createPlayerState('1'),
            },
            battlefield: [orc],
            skirmishes: [
                {
                    id: 'sk-o',
                    companionId: 'dead',
                    minionIds: ['orc'],
                },
            ],
            activeSkirmishId: 'sk-o',
            pendingEvent: {
                type: 'CHARACTER_DIES',
                deadCardId: 'dead',
                skirmishId: 'sk-o',
            },
        });
        expect(
            abilityMatchesTrigger(
                ability,
                withOrc.pendingEvent,
                drawn,
                withOrc
            )
        ).toBe(false);
    });

    it('Drawn auto + submersion : fardeau puis fenêtre WINS pour Toldëa', () => {
        const merry = createCompanion({
            id: 'merry',
            instanceId: 'merry',
            culture: 'SHIRE',
            race: 'HOBBIT',
            strength: 3,
            vitality: 3,
        });
        const tolda = {
            ...getCardById('11S225')!,
            instanceId: 'tolda',
            strength: 12,
            vitality: 3,
        };
        const drawn = {
            ...getCardById('11S209')!,
            instanceId: 'drawn',
        };
        const G = createGameState({
            fpPlayerId: '0',
            phase: 'skirmish',
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [merry],
                    burdens: 0,
                }),
                '1': createPlayerState('1', {
                    supportArea: [drawn],
                    // PLAY_NEXT_SITE vient du deck du joueur qui active (Ombre).
                    sitesDeck: [createSite({ id: '11S251' })],
                }),
            },
            battlefield: [tolda],
            skirmishes: [
                {
                    id: 'sk-ow',
                    companionId: 'merry',
                    minionIds: ['tolda'],
                },
            ],
            activeSkirmishId: 'sk-ow',
            path: [
                createSite({ id: 'cur', siteNumber: 1 }),
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
            ],
            currentSiteIndex: 0,
        });

        resolveSkirmish(G);

        expect(merry.isDead).toBe(true);
        expect(G.players['0']!.burdens).toBe(1);
        expect(G.pendingEvent?.type).toBe('WINS_SKIRMISH');
        expect(G.responseWindow?.isOpen).toBe(true);
        expect(playerHasEligibleResponse(G, '1')).toBe(true);
    });
});
