import { describe, expect, it } from 'vitest';
import { applyAbilityEffect } from '../engine/abilities/applyAbilityEffect';
import {
    getCurrentSite,
    getFellowshipCurrentRegion,
    getPathSitesInRegion,
    getReplaceSiteCandidates,
    replaceCurrentSiteFromDeck,
    replacePathSiteFromDeck,
    canReplaceSiteInCurrentRegion,
} from '../logic/sites';
import { createEngineClient } from './createEngineClient';
import {
    createBiddingSetupState,
    createCard,
    createCompanion,
    createGameState,
    createMinion,
    createPlayerState,
    createSite,
} from './createGameState';
import type { Ability } from '../types';

const replaceAbility: Ability = {
    id: '13C120:1',
    phases: ['SHADOW'],
    cost: [
        {
            discardFromPlay: [{ count: 1, target: 'SELF' }],
            spot: [{ count: 1, target: [['ORC', 'MINION']] }],
        },
    ],
    effects: [
        {
            type: 'REPLACE_SITE',
            scope: 'CURRENT',
            from: 'SITES_DECK',
            siteKeyword: 'UNDERGROUND',
        },
    ],
    source: 'SELF',
};

const regionReplaceAbility: Ability = {
    id: '12C34:0',
    phases: ['MANEUVER', 'REGROUP'],
    cost: [{ spot: [{ count: 1, target: [['GANDALF', 'WIZARD']] }] }],
    effects: [
        {
            type: 'REPLACE_SITE',
            scope: 'REGION',
            from: 'SITES_DECK',
        },
    ],
    source: 'SELF',
};

describe('replacePathSiteFromDeck', () => {
    it('remplace un site hors courant dans la même région', () => {
        const site1 = createSite({
            id: 'plains-1',
            instanceId: 'plains-1',
            keywords: ['PLAINS'],
            siteNumber: 1,
            ownerId: '0',
        });
        const site2 = createSite({
            id: 'plains-2',
            instanceId: 'plains-2',
            keywords: ['PLAINS'],
            siteNumber: 2,
            ownerId: '0',
        });
        const newSite = createSite({
            id: 'river-new',
            instanceId: 'river-new',
            keywords: ['RIVER'],
            ownerId: '0',
        });
        const G = createGameState({
            path: [site1, site2, null, null, null, null, null, null, null],
            fpPlayerId: '0',
            players: {
                '0': createPlayerState('0', {
                    currentSiteIndex: 1,
                    sitesDeck: [newSite],
                }),
            },
        });

        expect(getFellowshipCurrentRegion(G)).toBe(1);
        expect(
            replacePathSiteFromDeck(G, '0', 0, 'river-new')
        ).toBe(true);
        expect(G.path[0]?.id).toBe('river-new');
        expect(G.path[0]?.siteNumber).toBe(1);
        expect(G.path[1]?.id).toBe('plains-2');
        expect(G.players['0']?.sitesDeck.some((s) => s.id === 'plains-1')).toBe(
            true
        );
    });
});

describe('getReplaceSiteCandidates', () => {
    it('exclut tout id déjà présent sur le chemin (Nelya…)', () => {
        const onPath = createSite({
            id: '11S263',
            instanceId: 'path-263',
            siteNumber: 3,
            ownerId: '0',
        });
        const twinInDeck = createSite({
            id: '11S263',
            instanceId: 'deck-263',
            ownerId: '1',
        });
        const fresh = createSite({
            id: '11U227',
            instanceId: 'deck-227',
            ownerId: '1',
        });
        const G = createGameState({
            path: [null, null, onPath, null, null, null, null, null, null],
            players: {
                '0': createPlayerState('0'),
                '1': createPlayerState('1', {
                    sitesDeck: [twinInDeck, fresh],
                }),
            },
        });
        const ids = getReplaceSiteCandidates(G, '1').map((s) => s.id);
        expect(ids).toEqual(['11U227']);
    });
});

describe('canReplaceSiteInCurrentRegion', () => {
    it('exige un site deck différent du site path ciblé', () => {
        const site1 = createSite({
            id: 'same-id',
            instanceId: 'on-path',
            siteNumber: 4,
            ownerId: '0',
        });
        const twin = createSite({
            id: 'same-id',
            instanceId: 'in-deck',
            ownerId: '0',
        });
        const G = createGameState({
            path: [
                null,
                null,
                null,
                site1,
                null,
                null,
                null,
                null,
                null,
            ],
            fpPlayerId: '0',
            players: {
                '0': createPlayerState('0', {
                    currentSiteIndex: 3,
                    sitesDeck: [twin],
                }),
            },
        });

        expect(getPathSitesInRegion(G, 2)).toHaveLength(1);
        expect(canReplaceSiteInCurrentRegion(G, '0')).toBe(false);
    });
});

describe('replaceCurrentSiteFromDeck', () => {
    it('après pose site 1 (setup) : replace adversaire → une seule copie dans le deck', () => {
        const starting = createSite({
            id: '11U239',
            instanceId: 'fp-start',
            keywords: ['PLAINS'],
            name: 'Bag End',
        });
        const replacement = createSite({
            id: '11S263',
            instanceId: 'sh-replace',
            keywords: ['UNDERGROUND'],
            ownerId: '1',
        });
        const engine = createEngineClient({
            startPhase: 'setup',
            G: {
                setupState: createBiddingSetupState(),
                players: {
                    '0': createPlayerState('0', {
                        fellowshipArea: [
                            createCompanion({
                                id: 'rb-0',
                                isFaceDown: true,
                                keywords: ['RING-BEARER'],
                                twilightCost: 0,
                            }),
                        ],
                        deck: Array.from({ length: 8 }, (_, i) =>
                            createCard({ id: `p0-${i}` })
                        ),
                        sitesDeck: [starting],
                    }),
                    '1': createPlayerState('1', {
                        fellowshipArea: [
                            createCompanion({
                                id: 'rb-1',
                                isFaceDown: true,
                                keywords: ['RING-BEARER'],
                                twilightCost: 0,
                            }),
                        ],
                        deck: Array.from({ length: 8 }, (_, i) =>
                            createCard({ id: `p1-${i}` })
                        ),
                        sitesDeck: [replacement],
                    }),
                },
            },
        });

        engine.moves.submitBid(2);
        engine.updatePlayerID('1');
        engine.moves.submitBid(0);
        engine.updatePlayerID('0');
        engine.moves.chooseFirstPlayer(true);
        engine.moves.selectStartingSite(starting);

        expect(engine.getG().path[0]?.id).toBe('11U239');
        // Plus de copie fantôme dans le deck d’aventure FP.
        expect(engine.getG().players['0']?.sitesDeck).toHaveLength(0);

        // Clone : l’état boardgame.io est gelé hors move.
        const G = structuredClone(engine.getG());
        expect(
            replaceCurrentSiteFromDeck(G, '1', 'sh-replace', 'UNDERGROUND')
        ).toBe(true);
        const returned = (G.players['0']?.sitesDeck || []).filter(
            (s) => s.id === '11U239'
        );
        expect(returned).toHaveLength(1);
        expect(G.players['1']?.sitesDeck).toHaveLength(0);
    });

    it('échange le site courant, garde le numéro, renvoie l’ancien au propriétaire', () => {
        const oldSite = createSite({
            id: '11U239',
            instanceId: 'old-plains',
            keywords: ['PLAINS'],
            siteNumber: 1,
            ownerId: '0',
        });
        const newSite = createSite({
            id: '11S263',
            instanceId: 'new-underground',
            keywords: ['UNDERGROUND'],
            ownerId: '1',
        });
        const G = createGameState({
            path: [oldSite, null, null, null, null, null, null, null, null],
            currentSiteIndex: 0,
            fpPlayerId: '0',
            players: {
                '0': createPlayerState('0', {
                    currentSiteIndex: 0,
                    sitesDeck: [],
                }),
                '1': createPlayerState('1', {
                    sitesDeck: [newSite],
                }),
            },
        });

        expect(
            replaceCurrentSiteFromDeck(G, '1', 'new-underground', 'UNDERGROUND')
        ).toBe(true);

        const current = getCurrentSite(G);
        expect(current?.id).toBe('11S263');
        expect(current?.siteNumber).toBe(1);
        expect(G.players['0']?.sitesDeck.map((s) => s.id)).toContain('11U239');
        expect(G.players['1']?.sitesDeck).toHaveLength(0);
        expect(
            G.players['0']?.sitesDeck.find((s) => s.id === '11U239')?.siteNumber
        ).toBeUndefined();
    });

    it('refuse le même id site (Current Rulings)', () => {
        const site = createSite({
            id: '11S263',
            instanceId: 'on-path',
            keywords: ['UNDERGROUND'],
            siteNumber: 2,
            ownerId: '1',
        });
        const twin = createSite({
            id: '11S263',
            instanceId: 'in-deck',
            keywords: ['UNDERGROUND'],
            ownerId: '1',
        });
        const G = createGameState({
            path: [null, site, null, null, null, null, null, null, null],
            currentSiteIndex: 1,
            fpPlayerId: '0',
            players: {
                '0': createPlayerState('0', { currentSiteIndex: 1 }),
                '1': createPlayerState('1', { sitesDeck: [twin] }),
            },
        });

        expect(
            replaceCurrentSiteFromDeck(G, '1', 'in-deck', 'UNDERGROUND')
        ).toBe(false);
    });
});

describe('REPLACE_SITE ability effect', () => {
    it('applique l’effet avec un site choisi', () => {
        const condition = createCard({
            id: '13C120',
            instanceId: 'depths',
            type: 'CONDITION',
            kind: 'SHADOW',
            culture: 'ORC',
            abilities: [replaceAbility],
        });
        const orc = createMinion({
            id: 'orc',
            race: 'ORC',
            culture: 'ORC',
        });
        const oldSite = createSite({
            id: 'plains',
            keywords: ['PLAINS'],
            siteNumber: 1,
            ownerId: '0',
        });
        const underground = createSite({
            id: 'cave',
            instanceId: 'cave',
            keywords: ['UNDERGROUND'],
            ownerId: '1',
        });
        const G = createGameState({
            path: [oldSite, null, null, null, null, null, null, null, null],
            fpPlayerId: '0',
            battlefield: [orc],
            players: {
                '0': createPlayerState('0', { currentSiteIndex: 0 }),
                '1': createPlayerState('1', {
                    supportArea: [condition],
                    sitesDeck: [underground],
                }),
            },
        });

        expect(
            applyAbilityEffect(G, condition, replaceAbility, 'cave')
        ).toBe(true);
        expect(getCurrentSite(G)?.id).toBe('cave');
        expect(getCurrentSite(G)?.siteNumber).toBe(1);
    });

    it('applique un replace REGION avec site path + site deck', () => {
        const site1 = createSite({
            id: 'plains-1',
            instanceId: 'plains-1',
            keywords: ['PLAINS'],
            siteNumber: 1,
            ownerId: '0',
        });
        const site2 = createSite({
            id: 'plains-2',
            instanceId: 'plains-2',
            keywords: ['PLAINS'],
            siteNumber: 2,
            ownerId: '0',
        });
        const river = createSite({
            id: 'river-new',
            instanceId: 'river-new',
            keywords: ['RIVER'],
            ownerId: '0',
        });
        const gandalf = createCompanion({
            id: 'gandalf',
            culture: 'GANDALF',
            type: 'COMPANION',
            keywords: ['WIZARD'],
        });
        const G = createGameState({
            path: [site1, site2, null, null, null, null, null, null, null],
            fpPlayerId: '0',
            players: {
                '0': createPlayerState('0', {
                    currentSiteIndex: 1,
                    fellowshipArea: [gandalf],
                    sitesDeck: [river],
                }),
            },
        });

        expect(
            applyAbilityEffect(G, gandalf, regionReplaceAbility, [
                'plains-1',
                'river-new',
            ])
        ).toBe(true);
        expect(G.path[0]?.id).toBe('river-new');
        expect(G.path[1]?.id).toBe('plains-2');
    });
});
