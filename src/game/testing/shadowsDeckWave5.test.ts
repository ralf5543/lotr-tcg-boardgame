import { describe, expect, it } from 'vitest';
import { parseAbilities } from '../../../scripts/convert/parsers';
import { getCardById } from '../cardsData';
import { applyAbilityEffect } from '../engine/abilities/applyAbilityEffect';
import { formatAbilityLabelParts } from '../engine/abilities/collectAbilities';
import {
    applyEventAbility,
    findEventAbilityForPhase,
} from '../engine/abilities/playEventAbility';
import { tryOpenExertResponse } from '../engine/responseWindow';
import { applyExert } from '../../utils/applyExert';
import { openSkirmishActionWindow } from '../engine/abilities/startOfSkirmish';
import { reconcileActiveSkirmishAfterLeave } from '../logic/skirmishVacated';
import {
    createCompanion,
    createGameState,
    createMinion,
    createPlayerState,
    createCard,
    createSite,
} from './createGameState';

describe('Shadows deck vague 5 — parsers', () => {
    it('Incognito : dwelling annule / ailleurs +3', () => {
        const abs = parseAbilities(
            '**Stealth.** If the fellowship is at a dwelling site, exert 2 Hobbits to cancel a skirmish involving a Hobbit. At any other site, exert 2 Hobbits to make a Hobbit strength +3.',
            'Incognito',
            '11C167'
        );
        expect(abs).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    requiresAtSiteKeyword: 'DWELLING',
                    effects: [
                        expect.objectContaining({
                            type: 'CANCEL_SKIRMISH',
                        }),
                    ],
                }),
                expect.objectContaining({
                    requiresNotAtSiteKeyword: 'DWELLING',
                    effects: [
                        expect.objectContaining({
                            type: 'ADD_TEMP_STAT',
                            value: 3,
                        }),
                    ],
                }),
            ])
        );
    });

    it('Demoralized : EXERTS → crépuscule + countIfSpot 6', () => {
        expect(
            parseAbilities(
                'To play, spot an <symbol>orc</symbol> minion. Each time a companion exerts, you may add <symbol>twilight1</symbol> (or <symbol>twilight2</symbol> if you can spot 6 companions).',
                'Demoralized',
                '11U114'
            )
        ).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    optional: true,
                    trigger: {
                        type: 'EXERTS',
                        target: [['COMPANION']],
                    },
                    effects: [
                        expect.objectContaining({
                            type: 'ADD_TWILIGHT',
                            count: 1,
                            countIfSpot: {
                                target: [['COMPANION']],
                                min: 6,
                                count: 2,
                            },
                        }),
                    ],
                }),
            ])
        );
    });

    it('Aragorn Guide : YOU_PLAY event de combat → blesser séide', () => {
        expect(
            parseAbilities(
                '**Ranger.** Each time a Free Peoples skirmish event is played, you may exert Aragorn to wound a minion he is skirmishing.',
                'Aragorn',
                '11S53'
            )
        ).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    optional: true,
                    trigger: {
                        type: 'YOU_PLAY',
                        played: [['SKIRMISH', 'EVENT']],
                    },
                    effects: [
                        expect.objectContaining({
                            type: 'WOUND',
                            target: 'SKIRMISHING',
                            match: [['MINION']],
                        }),
                    ],
                }),
            ])
        );
    });
});

describe('Shadows deck vague 5 — runtime', () => {
    it('Incognito : à la résidence sans Hobbit au combat → pas la clause annulation seule', () => {
        const event = {
            ...getCardById('11C167')!,
            instanceId: 'incognito-1',
        };
        const dwelling = createSite({
            id: '11S256',
            instanceId: 'site-d',
            siteNumber: 1,
            keywords: ['DWELLING'],
        });
        const aragorn = createCompanion({
            id: '11S53',
            instanceId: 'aragorn-1',
            race: 'MAN',
        });
        const hobbit = createCompanion({
            id: '11S164',
            instanceId: 'frodo-1',
            race: 'HOBBIT',
            vitality: 4,
        });
        const orc = createMinion({
            id: 'orc',
            instanceId: 'orc-1',
            strength: 2,
            vitality: 2,
        });
        const GAragornOnly = createGameState({
            currentSiteIndex: 0,
            path: [dwelling],
            twilightPool: 0,
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [aragorn, hobbit],
                    hand: [event],
                    currentSiteIndex: 0,
                }),
                '1': createPlayerState('1', {
                    currentSiteIndex: 0,
                }),
            },
            battlefield: [orc],
            skirmishes: [
                {
                    id: 'sk-a',
                    companionId: aragorn.instanceId!,
                    minionIds: [orc.instanceId!],
                },
            ],
            activeSkirmishId: 'sk-a',
        });
        // Clause dwelling OK mais pas de Hobbit au combat → aucune clause pleinement jouable.
        const atDwellingWrongSkirmish = findEventAbilityForPhase(
            event,
            'skirmish',
            GAragornOnly
        );
        expect(atDwellingWrongSkirmish?.effects?.[0]?.type).toBe(
            'CANCEL_SKIRMISH'
        );
        expect(
            findEventAbilityForPhase(event, 'skirmish', GAragornOnly) &&
                // canPay path : la sélection ne bascule pas sur +3 (interdit dwelling)
                atDwellingWrongSkirmish?.requiresNotAtSiteKeyword
        ).toBeFalsy();

        const GHobbit = {
            ...GAragornOnly,
            skirmishes: [
                {
                    id: 'sk-h',
                    companionId: hobbit.instanceId!,
                    minionIds: [orc.instanceId!],
                },
            ],
            activeSkirmishId: 'sk-h',
        };
        const cancel = findEventAbilityForPhase(event, 'skirmish', GHobbit);
        expect(cancel?.effects?.[0]?.type).toBe('CANCEL_SKIRMISH');
        expect(cancel?.requiresAtSiteKeyword).toBe('DWELLING');
    });

    it('Incognito : paie 2 Frodon même id imprimé via instanceId', () => {
        const event = {
            ...getCardById('11C167')!,
            instanceId: 'incognito-play',
        };
        const dwelling = createSite({
            id: '11S256',
            instanceId: 'site-d',
            siteNumber: 1,
            keywords: ['DWELLING'],
        });
        const frodoA = createCompanion({
            id: '11S164',
            instanceId: 'dev-sw5-frodo',
            race: 'HOBBIT',
            vitality: 4,
            wounds: 0,
        });
        const frodoB = createCompanion({
            id: '11S164',
            instanceId: 'dev-sw5-hobbit2',
            race: 'HOBBIT',
            vitality: 4,
            wounds: 0,
            title: 'Hobbit (DEV)',
        });
        const orc = createMinion({
            id: 'orc',
            instanceId: 'orc-1',
            strength: 2,
            vitality: 2,
        });
        const G = createGameState({
            currentSiteIndex: 0,
            path: [dwelling],
            twilightPool: 0,
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [frodoA, frodoB],
                    hand: [event],
                    currentSiteIndex: 0,
                }),
                '1': createPlayerState('1', {
                    currentSiteIndex: 0,
                }),
            },
            battlefield: [orc],
            skirmishes: [
                {
                    id: 'sk-h',
                    companionId: frodoA.instanceId!,
                    minionIds: [orc.instanceId!],
                },
            ],
            activeSkirmishId: 'sk-h',
        });

        expect(
            applyEventAbility(G, event, 'skirmish', [
                'dev-sw5-frodo',
                'dev-sw5-hobbit2',
            ])
        ).toBe(true);
        expect(G.players['0']?.fellowshipArea[0]?.wounds).toBe(1);
        expect(G.players['0']?.fellowshipArea[1]?.wounds).toBe(1);
        expect(G.skirmishes?.length ?? 0).toBe(0);

        // Id imprimé ambigu → refus (ne pas affaiblir le « premier » deux fois).
        const G2 = createGameState({
            currentSiteIndex: 0,
            path: [dwelling],
            twilightPool: 0,
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [
                        { ...frodoA, wounds: 0 },
                        { ...frodoB, wounds: 0 },
                    ],
                    hand: [event],
                    currentSiteIndex: 0,
                }),
                '1': createPlayerState('1', { currentSiteIndex: 0 }),
            },
            battlefield: [orc],
            skirmishes: [
                {
                    id: 'sk-h',
                    companionId: frodoA.instanceId!,
                    minionIds: [orc.instanceId!],
                },
            ],
            activeSkirmishId: 'sk-h',
        });
        expect(applyEventAbility(G2, event, 'skirmish', ['11S164', '11S164'])).toBe(
            false
        );
    });

    it('Aragorn Guide : après mort du séide, pas de fenêtre de combat à vide', () => {
        const aragorn = createCompanion({
            id: '11S53',
            instanceId: 'aragorn-1',
            race: 'MAN',
            vitality: 4,
            wounds: 0,
        });
        const orc = createMinion({
            id: 'orc',
            instanceId: 'orc-1',
            strength: 2,
            vitality: 1,
            wounds: 0,
            isDead: true,
        });
        const G = createGameState({
            activeSkirmishId: 'sk-aragorn',
            skirmishes: [
                {
                    id: 'sk-aragorn',
                    companionId: aragorn.instanceId!,
                    minionIds: [orc.instanceId!],
                },
            ],
            battlefield: [orc],
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [aragorn],
                }),
                '1': createPlayerState('1'),
            },
            pendingDeadCardIds: [orc.instanceId!],
        });

        // Comme resolveWhenPlayedChoice après Guide : reconcile puis tenter
        // de rouvrir — le combat vidé ne doit plus avoir de fenêtre.
        for (const deadId of G.pendingDeadCardIds || []) {
            reconcileActiveSkirmishAfterLeave(G, deadId, 'DEATH');
        }
        expect(G.skirmishes[0]?.resolved).toBe(true);
        expect(G.actionWindow).toBeUndefined();

        openSkirmishActionWindow(G);
        expect(G.actionWindow).toBeUndefined();
    });

    it('Demoralized : libellé montre +1 ou +2 si 6 compagnons', () => {
        const card = getCardById('11U114')!;
        const ability = card.abilities!.find(
            (ab) => ab.trigger?.type === 'EXERTS'
        )!;
        const { effect } = formatAbilityLabelParts(ability, card, undefined, 'fr');
        expect(effect).toMatch(/twilight1/i);
        expect(effect).toMatch(/twilight2/i);
        expect(effect).toMatch(/6/i);
    });

    it('EXERTS ouvre une réponse Ombre (Demoralized)', () => {
        const ability = {
            id: '11U114:test',
            phases: ['RESPONSE'] as string[],
            optional: true,
            responsePlayer: 'SHADOW' as const,
            trigger: {
                type: 'EXERTS' as const,
                target: [['COMPANION']] as string[][],
            },
            cost: [],
            effects: [
                {
                    type: 'ADD_TWILIGHT' as const,
                    count: 1,
                    countIfSpot: {
                        target: [['COMPANION']] as string[][],
                        min: 6,
                        count: 2,
                    },
                },
            ],
            source: 'SELF' as const,
        };
        const demoralized = createCard({
            id: '11U114',
            instanceId: 'demo-1',
            kind: 'SHADOW',
            type: 'CONDITION',
            culture: 'ORC',
            abilities: [ability],
        });
        const frodo = createCompanion({
            id: 'frodo',
            instanceId: 'frodo-1',
            vitality: 4,
            wounds: 0,
        });
        const G = createGameState({
            twilightPool: 0,
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [frodo],
                }),
                '1': createPlayerState('1', {
                    supportArea: [demoralized],
                }),
            },
        });
        expect(applyExert(G, frodo)).toBe(true);
        tryOpenExertResponse(G);
        expect(G.pendingEvent?.type).toBe('EXERTS');
        expect(G.responseWindow?.isOpen).toBe(true);
    });

    it('ADD_TWILIGHT countIfSpot applique +2 si 6 compagnons', () => {
        const ability = {
            id: '11U114:tw',
            phases: [] as string[],
            cost: [],
            effects: [
                {
                    type: 'ADD_TWILIGHT' as const,
                    count: 1,
                    countIfSpot: {
                        target: [['COMPANION']] as string[][],
                        min: 6,
                        count: 2,
                    },
                },
            ],
            source: 'SELF' as const,
        };
        const comps = Array.from({ length: 6 }, (_, i) =>
            createCompanion({
                id: `c${i}`,
                instanceId: `c-${i}`,
            })
        );
        const source = createMinion({
            id: '11U114',
            instanceId: 'demo-1',
            abilities: [ability],
        });
        const G = createGameState({
            twilightPool: 0,
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: comps,
                }),
                '1': createPlayerState('1', {
                    supportArea: [source],
                }),
            },
        });
        applyAbilityEffect(G, source, ability, []);
        expect(G.twilightPool).toBe(2);
    });
});

describe('Shadows deck vague 5 — données converties', () => {
    it('cartes converties portent les abilities', () => {
        expect(getCardById('11C167')?.abilities).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    requiresAtSiteKeyword: 'DWELLING',
                }),
            ])
        );
        expect(getCardById('11U114')?.abilities).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    trigger: expect.objectContaining({ type: 'EXERTS' }),
                }),
            ])
        );
        expect(getCardById('11S53')?.abilities).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    trigger: expect.objectContaining({ type: 'YOU_PLAY' }),
                }),
            ])
        );
    });
});
