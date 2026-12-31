import type { Game } from 'boardgame.io';
import type {
    GameState,
    CardState,
    PlayerState,
    LotrPhaseContext,
    LotrMoveContext,
} from './types';
import {
    loadAndValidateDeck,
    type DeckConfig,
} from '../utils/deckLoader';
import { normalizeDeckFormat } from '../decks/formatRules';
import { enumerateBotMoves } from './bot/enumerateBotMoves';
import {
    peekBotMatchDecks,
    peekBotMatchFormat,
    peekBotMatchProfiles,
} from './bot/botMatchSetup';
import { getEffectiveTwilightCost } from '../utils/roamingDetection';
import {
    assemblePlayer,
    createStubPlayer,
} from './logic/assemblePlayer';
import {
    getWhileRoamingPenaltyModifier,
    getWhileTwilightCostModifier,
} from './logic/stats/mechanics/whileModifier';
import {
    resolveSkirmish,
    pruneResolvedSkirmishes,
    hasFierceMinionsOnBattlefield,
    canSelectSkirmish,
} from './logic/skirmish';
import { openAssignmentActionWindow } from './logic/assignment';
import { advanceCompany } from './moves/fellowshipMoves';
import { beginOptionalSiteDepartureAbility } from './logic/siteMoveAbility';
import { tryOpenFellowshipMoves } from './engine/responseWindow';
import { beginOptionalSiteMoveAbility } from './logic/siteMoveAbility';
import { beginSiteMoveCharacterWoundsIfNeeded } from './logic/siteMoveCharacterWounds';
import { beginDeadPileRemovalIfNeeded } from './logic/siteDeadPileRemoval';
import { placeCardIntoDiscardPile } from './logic/sites';
import { getEffectiveVitality } from '../utils/cardStats';
import { getMoveLimit } from './logic/moveLimit';
import { beginOptionalSitePhaseAbility } from './logic/sitePhaseAbility';
import { beginOptionalSiteStartAbility } from './logic/siteStartAbility';
import { devMoves } from './dev/devMoves';
import { drawCardsForPlayer } from '../utils/drawCards';
import { allMoves } from './moves/index';
import { calculateArcheryTotals } from './logic/archery';
import { getMusterCount } from './logic/musterHelpers';
import { hasActionableStartOfPhaseCards } from './logic/hasActionableStartOfPhaseCards';
import { clearActionableFlags } from '../utils/clearActionableFlags';
import { clearExpiredTempKeywords } from './engine/abilities/applyAbilityEffect';
import { applyEndOfTurnTriggers } from './engine/abilities/endOfTurn';
import { applyStartOfManeuverSiteTriggers } from './engine/abilities/startOfManeuver';
import { onStartOfFellowshipBegin } from './logic/startOfFellowship';
import { revealAndPlayStartingFellowships } from './logic/startingFellowship';
import { afterCardPlayed } from './engine/abilities/eachTimeYouPlay';
import {
    otherPlayerId,
    playerDisplayName,
} from './logic/playerName';
import {
    appendActorJournalNotice,
    appendCardPlayedJournal,
    appendJournalNotice,
    appendPhaseJournal,
    appendSideRolesJournal,
    formatPointsFardeau,
    setSideRolesStatus,
} from './logic/journal';
import { displayFullName } from '../decks/cardMeta';
import {
    applyStartOfSkirmishTriggers,
    openSkirmishActionWindow,
} from './engine/abilities/startOfSkirmish';
import { canPlayCard } from './engine/canPlayCard';
import { applyAutomaticToPlayCosts } from './logic/applyToPlayCosts';
import { shouldSkipPhase } from './logic/stats/mechanics/whileModifier';
import { enterPhase, exitStartOf } from './logic/phaseEntry';
import { checkSiteNineWin } from './logic/gameEnd';
import { wrapMovesAgainstGameEnd } from './moves/guardGameEnd';
import { dismissOwnOptionalPromptsAsPass } from './logic/interactionCleanup';
import { setStatus, setRawStatus } from '../i18n/status';

/** Coût toPlay.exert à désigner → playCard, pas playShadowCard. */
function shadowCardNeedsDesignatedExert(card: CardState): boolean {
    return (card.toPlay || []).some((opt) =>
        opt.exert?.some((r) => Array.isArray(r.target))
    );
}

const guardedDevMoves = wrapMovesAgainstGameEnd(
    devMoves as Parameters<typeof wrapMovesAgainstGameEnd>[0]
);

function hasLivingMinionsOnBattlefield(G: GameState): boolean {
    return (G.battlefield || []).some((c) => {
        if (c.kind !== 'SHADOW' || c.type !== 'MINION') return false;
        return !c.isDead && getEffectiveVitality(c, G) > 0;
    });
}

/** Phase suivante si l’archerie est ignorée (même règle que fin d’archerie). */
function phaseAfterSkippedArchery(G: GameState) {
    return hasLivingMinionsOnBattlefield(G)
        ? enterPhase('assignment')
        : enterPhase('regroup');
}

const shuffle = <T>(array: T[]): T[] => {
    const arr = [...array];
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
};

type ProfileSeed = {
    name?: string;
    avatar?: string;
};

/**
 * Avance ou termine la sous-phase d'assignation des blessures d'archerie
 */
export const advanceArcheryAssignmentStep = (G: GameState, events: any) => {
    if (!G.archeryState) return;

    const shadowId = G.fpPlayerId === '0' ? '1' : '0';

    // 1. Passage de la phase d'actions au calcul / FP_ASSIGN
    if (G.archeryState.step === 'ACTIONS') {
        const { fpTotal, shadowTotal } = calculateArcheryTotals(G);
        G.archeryState.fpTotal = fpTotal;
        G.archeryState.shadowTotal = shadowTotal;

        // Les FP subissent le total Shadow, l'Ombre subit le total FP
        G.archeryState.fpRemainingWounds = shadowTotal;
        G.archeryState.shadowRemainingWounds = fpTotal;

        // Fermer la fenêtre d'action
        G.actionWindow = undefined;

        if (G.archeryState.fpRemainingWounds > 0) {
            G.archeryState.step = 'FP_ASSIGN';
            setStatus(G, 'ARCHERY_FP_ASSIGN', {
                name: playerDisplayName(G, G.fpPlayerId || '0'),
                count: G.archeryState.fpRemainingWounds,
            });
            return;
        }
        // Si les FP n'ont pas de blessures à subir, on passe directement à l'Ombre
        G.archeryState.step = 'SHADOW_ASSIGN';
    }

    // 2. Passage aux blessures de l'Ombre
    if (
        G.archeryState.step === 'SHADOW_ASSIGN' ||
        G.archeryState.fpRemainingWounds <= 0
    ) {
        G.archeryState.step = 'SHADOW_ASSIGN';

        if (
            G.archeryState.shadowRemainingWounds > 0 &&
            G.battlefield.length > 0
        ) {
            setStatus(G, 'ARCHERY_SHADOW_ASSIGN', {
                name: playerDisplayName(G, shadowId),
                count: G.archeryState.shadowRemainingWounds,
            });
            return;
        }
    }

    // 3. Fin de la phase d'archerie si toutes les blessures sont attribuées
    G.archeryState = undefined;
    G.actionWindow = undefined;

    // Vérification s'il reste des séides vivants sur le battlefield
    const remainingMinions = G.battlefield.filter(
        (c) => c.kind === 'SHADOW' && c.type === 'MINION'
    );

    if (remainingMinions.length === 0) {
        setStatus(G, 'ARCHERY_NO_MINIONS');
        events?.setPhase?.(enterPhase('regroup'));
    } else {
        setStatus(G, 'ARCHERY_DONE');
        events?.setPhase?.(enterPhase('assignment'));
    }
};

type SetupData = {
    decks?: Partial<Record<string, DeckConfig>>;
    profiles?: Partial<Record<string, ProfileSeed>>;
    /** Multi humain : démarrer en antichambre (un deck chacun). */
    antichamber?: boolean;
    /** Format de table choisi par l’hôte (pas l’étiquette du deck). */
    matchFormat?: string;
};

export const setupGame = (
    { random }: { random: any },
    setupData?: SetupData
): GameState => {
    // Local + BOT : pas de setupData serveur → decks / profils stashed (sessionStorage).
    const botDecks = peekBotMatchDecks();
    const botProfiles = peekBotMatchProfiles();
    const antichamber = setupData?.antichamber === true && !botDecks;
    const deckFor = (pId: string) =>
        setupData?.decks?.[pId] ||
        botDecks?.[pId as '0' | '1'] ||
        loadAndValidateDeck(pId);
    const profileFor = (pId: string): ProfileSeed | undefined =>
        setupData?.profiles?.[pId] || botProfiles?.[pId as '0' | '1'];

    let players: Record<string, PlayerState>;
    let setupStep: NonNullable<GameState['setupState']>['step'];
    let loadouts: NonNullable<GameState['setupState']>['loadouts'];
    let matchFormat: string | undefined;

    if (antichamber) {
        const hostDeck = setupData?.decks?.['0'] || loadAndValidateDeck('0');
        matchFormat = setupData?.matchFormat
            ? normalizeDeckFormat(setupData.matchFormat)
            : normalizeDeckFormat(hostDeck.format);
        players = {
            '0': assemblePlayer('0', hostDeck, profileFor('0'), random),
            '1': createStubPlayer('1', profileFor('1')),
        };
        setupStep = 'LOBBY';
        loadouts = {
            '0': { ready: true, deckName: hostDeck.name },
            '1': { ready: false },
        };
    } else {
        const deck0 = deckFor('0');
        matchFormat = setupData?.matchFormat
            ? normalizeDeckFormat(setupData.matchFormat)
            : peekBotMatchFormat() || normalizeDeckFormat(deck0.format);
        players = {
            '0': assemblePlayer('0', deck0, profileFor('0'), random),
            '1': assemblePlayer('1', deckFor('1'), profileFor('1'), random),
        };
        setupStep = 'BIDDING';
        loadouts = undefined;
    }

    const G: GameState = {
        fpPlayerId: '0',
        twilightPool: 0,
        currentSiteIndex: 0,
        movesThisTurn: 0,
        statusMessage: antichamber
            ? 'Antichambre : en attente des decks.'
            : 'Phase de mise en place : Misez vos points-fardeau.',
        statusNotice: {
            key: antichamber ? 'LOBBY_WAITING' : 'BIDDING_SETUP',
        },
        journalLog: [],
        journalSeq: 0,
        awaitingSiteSelection: false,
        skirmishes: [],
        activeSkirmishId: undefined,
        actionWindow: undefined,
        isFierceAssignment: false,
        assignmentStep: 'FP_ASSIGN',
        path: [null, null, null, null, null, null, null, null, null],
        battlefield: [],
        players,
        fellowshipCardsDrawn: 0,

        mulliganChoices: {
            '0': null,
            '1': null,
        },

        setupState: {
            bids: { '0': null, '1': null },
            mulligans: { '0': null, '1': null },
            step: setupStep,
            loadouts,
            matchFormat,
            auctionWinnerId: undefined,
        },
    };

    return G;
};

export function initStandardRegroup(G: GameState, fpId: string) {
    const keepDevStatus = G.statusMessage?.startsWith('[DEV]');
    const keepFpDecision = G.regroupStep === 'FP_DECISION';
    const devStatus = keepDevStatus ? G.statusMessage : undefined;

    if (keepFpDecision) {
        // Preset DEV déjà en « avancer / rester » — ne pas rouvrir l’action window.
        G.actionWindow = undefined;
        if (devStatus) setRawStatus(G, devStatus);
        return;
    }

    G.regroupStep = 'ACTION_WINDOW';
    if (keepDevStatus) setRawStatus(G, devStatus as string);
    else setStatus(G, 'REGROUP_ACTIONS');

    G.actionWindow = {
        isOpen: true,
        activePlayerId: fpId,
        title: 'PHASE DE RALLIEMENT',
        message:
            'Voulez-vous jouer une carte / un effet de Ralliement ou PASSER ?',
        canPass: true,
        passesCount: 0,
    };
}

export const LotrGame = {
    name: 'lotr',
    setup: setupGame,

    ai: {
        enumerate: enumerateBotMoves,
    },

    events: {
        endPhase: true,
        setPhase: true,
        endTurn: true,
        setActivePlayers: true,
    },

    // 1. MOVES GLOBAUX : Disponibles dans TOUTES les phases du jeu
    moves: {
        ...guardedDevMoves,
        ...allMoves,
    },

    phases: {
        setup: {
            start: true,
            next: 'startOfFellowship',
            turn: {
                activePlayers: { value: { '0': 'play', '1': 'play' } },
            },
            moves: {
                ...guardedDevMoves,
                readyWithLoadout: allMoves.readyWithLoadout,
                applySessionProfile: allMoves.applySessionProfile,

                submitBid: (
                    { G, playerID, random }: LotrMoveContext,
                    bidAmount: number
                ) => {
                    if (!G.setupState || G.setupState.step !== 'BIDDING')
                        return 'INVALID_MOVE';

                    const pId = String(playerID ?? '0');

                    const validBid = Math.max(
                        0,
                        Math.min(10, Math.floor(bidAmount))
                    );

                    if (!G.setupState.bids) G.setupState.bids = {};
                    G.setupState.bids[pId] = validBid;

                    const bid0 = G.setupState.bids['0'];
                    const bid1 = G.setupState.bids['1'];
                    const name = playerDisplayName(G, pId);

                    // Tout de suite : « Vous avez misé X » (le named ne révèle pas le montant).
                    appendActorJournalNotice(G, pId, 'BID_PLACED', {
                        player: name,
                        bid: formatPointsFardeau(validBid),
                    });

                    if (
                        bid0 !== null &&
                        bid0 !== undefined &&
                        bid1 !== null &&
                        bid1 !== undefined
                    ) {
                        if (bid0 > bid1) {
                            G.setupState.auctionWinnerId = '0';
                        } else if (bid1 > bid0) {
                            G.setupState.auctionWinnerId = '1';
                        } else {
                            G.setupState.auctionWinnerId =
                                random.Die(2) === 1 ? '0' : '1';
                        }

                        // Fardeaux / résistance : seulement à la révélation
                        // (sinon l’adversaire lit la mise via les stats).
                        if (G.players['0']) G.players['0'].burdens = bid0;
                        if (G.players['1']) G.players['1'].burdens = bid1;

                        G.setupState.step = 'CHOOSING_FIRST';
                        const winnerId = G.setupState.auctionWinnerId || '0';
                        const winnerName = playerDisplayName(G, winnerId);
                        const name0 = playerDisplayName(G, '0');
                        const name1 = playerDisplayName(G, '1');
                        // Montants adverses : seulement quand les deux ont misé.
                        appendJournalNotice(G, 'BID_REVEALED', {
                            name0,
                            bid0: formatPointsFardeau(bid0),
                            name1,
                            bid1: formatPointsFardeau(bid1),
                        });
                        appendActorJournalNotice(G, winnerId, 'BID_WON', {
                            player: winnerName,
                        });
                        setStatus(G, 'BID_REVEAL', {
                            name0,
                            bid0: formatPointsFardeau(bid0),
                            name1,
                            bid1: formatPointsFardeau(bid1),
                            winner: winnerName,
                        });
                    } else {
                        // Consigne d’attente = bandeau local (pas de récit partagé).
                        G.statusNotice = null;
                        G.statusMessage = '';
                    }
                },

                chooseFirstPlayer: (
                    { G, playerID }: LotrMoveContext,
                    wantToBeFirst: boolean
                ) => {
                    if (!G.setupState || G.setupState.step !== 'CHOOSING_FIRST')
                        return 'INVALID_MOVE';

                    const winnerId = G.setupState.auctionWinnerId || '0';

                    if (playerID !== winnerId) return 'INVALID_MOVE';

                    const otherId = winnerId === '0' ? '1' : '0';

                    G.fpPlayerId = wantToBeFirst ? winnerId : otherId;

                    G.setupState.step = 'AWAITING_SITE';
                    G.awaitingSiteSelection = true;
                    appendSideRolesJournal(G, G.fpPlayerId || '0');
                    setSideRolesStatus(G, G.fpPlayerId || '0', 'placeSiteOne');
                },

                selectStartingSite: (
                    { G, playerID }: LotrMoveContext,
                    siteCard: CardState
                ) => {
                    if (
                        !G.setupState ||
                        G.setupState.step !== 'AWAITING_SITE'
                    ) {
                        return 'INVALID_MOVE';
                    }

                    const fpId = G.fpPlayerId || '0';
                    if (playerID !== fpId) {
                        return 'INVALID_MOVE';
                    }

                    // Comme playSite : retirer du deck d’aventure, poser
                    // l’instance (pas une copie). Sinon le site 1 reste en
                    // deck + revient encore au replace → doublon.
                    const player = G.players[fpId];
                    if (!player?.sitesDeck?.length) return 'INVALID_MOVE';
                    const matchId = siteCard.instanceId || siteCard.id;
                    const siteIndex = player.sitesDeck.findIndex(
                        (s) =>
                            s &&
                            (s.instanceId === matchId ||
                                s.id === matchId ||
                                s.id === siteCard.id)
                    );
                    if (siteIndex < 0) return 'INVALID_MOVE';
                    const playedSite = player.sitesDeck[siteIndex]!;
                    player.sitesDeck.splice(siteIndex, 1);
                    playedSite.ownerId = fpId;
                    playedSite.siteNumber = 1;
                    G.path[0] = playedSite;
                    G.awaitingSiteSelection = false;

                    appendCardPlayedJournal(G, playerID, playedSite);

                    // Compagnons de départ FP (sauf Porteur) = joués :
                    // toPlay + when-played ; coût crépuscule hors pool (plafond construction).
                    revealAndPlayStartingFellowships(G);

                    Object.values(G.players).forEach((player) => {
                        if (player) {
                            drawCardsForPlayer(G, player, 8, false);
                        }
                    });

                    G.setupState.step = 'MULLIGAN';
                    setStatus(G, 'MULLIGAN_PROMPT');
                },

                submitMulliganChoice: (
                    { G, events, playerID }: LotrMoveContext,
                    doMulligan: boolean
                ) => {
                    if (!G.setupState || G.setupState.step !== 'MULLIGAN') {
                        return 'INVALID_MOVE';
                    }

                    const pId = String(playerID ?? '0');
                    const player = G.players[pId];
                    if (!player) return 'INVALID_MOVE';

                    if (G.setupState.mulligans[pId] !== null) {
                        return 'INVALID_MOVE';
                    }

                    G.setupState.mulligans[pId] = doMulligan;

                    if (doMulligan) {
                        player.deck.push(...player.hand);
                        player.hand = [];
                        player.deck = shuffle(player.deck);
                        drawCardsForPlayer(G, player, 8, false);
                    }

                    const m0 = G.setupState.mulligans['0'];
                    const m1 = G.setupState.mulligans['1'];

                    const name = playerDisplayName(G, pId);
                    appendActorJournalNotice(
                        G,
                        pId,
                        doMulligan ? 'MULLIGAN_DONE' : 'MULLIGAN_KEPT',
                        { player: name }
                    );

                    if (m0 !== null && m1 !== null) {
                        G.setupState.step = 'COMPLETE';
                        appendJournalNotice(G, 'SETUP_COMPLETE');
                        setStatus(G, 'SETUP_COMPLETE');
                        events?.setPhase?.('startOfFellowship');
                    } else {
                        setStatus(G, 'MULLIGAN_WAITING', {
                            name,
                            didMulligan: doMulligan,
                            other: playerDisplayName(G, otherPlayerId(pId)),
                        });
                    }
                },
            },
        },

        startOfFellowship: {
            next: 'fellowship',
            turn: { activePlayers: { value: { '0': 'play', '1': 'play' } } },
            onBegin: ({ G, events }: LotrPhaseContext) => {
                clearExpiredTempKeywords(G, 'TURN_END');
                // Dwarven Embassy / Spies… : défausse « fin de tour ».
                applyEndOfTurnTriggers(G);
                appendPhaseJournal(G, 'fellowship');
                onStartOfFellowshipBegin(G, events);
            },
            onEnd: ({ G }) => {
                clearActionableFlags(G);
            },
            moves: allMoves,
        },

        fellowship: {
            next: 'startOfShadow',
            turn: {
                order: {
                    first: ({ G }) => Number(G.fpPlayerId || '0'),
                    next: ({ G }) => Number(G.fpPlayerId || '0'),
                },
                activePlayers: { value: { '0': 'play', '1': 'play' } },
            },
            onBegin: ({ G }: LotrPhaseContext) => {
                G.movesThisTurn = 0;
                G.fellowshipCardsDrawn = 0;
                G.regroupStep = undefined;
                if (G.lastHealedCardIds?.length) setStatus(G, 'FELLOWSHIP_AFTER_SANCTUARY');
                else setStatus(G, 'FELLOWSHIP_PHASE');
            },
            moves: {
                ...allMoves,
            },
        },

        startOfShadow: {
            next: 'shadow',
            turn: { activePlayers: { value: { '0': 'play', '1': 'play' } } },
            onBegin: ({ G, events }: LotrPhaseContext) => {
                appendPhaseJournal(G, 'shadow');
                const fpId = G.fpPlayerId || '0';
                const shadowId = fpId === '0' ? '1' : '0';
                // Breeding pit : premier hunter minion de la phase.
                G.hunterMinionPlayedThisShadowPhase = false;

                const fpDone = !hasActionableStartOfPhaseCards(
                    G.players[fpId],
                    G,
                    fpId,
                    'startOfShadow'
                );
                const shadowDone = !hasActionableStartOfPhaseCards(
                    G.players[shadowId],
                    G,
                    shadowId,
                    'startOfShadow'
                );

                // Initialisation de l'état générique de début de phase
                G.startOfPhaseState = {
                    players: {
                        [fpId]: { isDone: fpDone },
                        [shadowId]: { isDone: shadowDone },
                    },
                };

                if (fpDone && shadowDone) {
                    G.startOfPhaseState = undefined;
                    exitStartOf(events, 'shadow');
                } else {
                    setStatus(G, 'SHADOW_PHASE_START');
                }
            },
            onEnd: ({ G }) => {
                clearActionableFlags(G);
            },
            moves: allMoves,
        },

        shadow: {
            turn: {
                order: {
                    first: ({ G }) => Number(G.fpPlayerId === '0' ? '1' : '0'),
                    next: ({ G }) => Number(G.fpPlayerId === '0' ? '1' : '0'),
                },
                activePlayers: { value: { '0': 'play', '1': 'play' } },
            },

            next: 'startOfManeuver',

            onBegin: ({ G }: LotrPhaseContext) => {
                G.actionWindow = undefined;
                G.sitePhaseAbilityOfferedThisPhase = false;
                G.pendingSitePhaseAbility = undefined;

                const shadowId = G.fpPlayerId === '0' ? '1' : '0';
                setStatus(G, 'SHADOW_PHASE_PLAY', {
                    shadowId,
                    twilight: G.twilightPool,
                });
                // Shores : Spot déjà vrai (preset / 5 Orques en jeu) → toaster immédiat.
                beginOptionalSitePhaseAbility(G);
            },

            moves: {
                ...allMoves,

                playShadowCard: (
                    { G, ctx, playerID }: LotrMoveContext,
                    cardIndex: number
                ) => {
                    const shadowId = G.fpPlayerId === '0' ? '1' : '0';
                    if (playerID !== shadowId) return 'INVALID_MOVE';

                    const player = G.players?.[playerID];
                    if (!player || !player.hand) return 'INVALID_MOVE';

                    const card = player.hand[cardIndex];
                    if (!card || card.kind !== 'SHADOW') return 'INVALID_MOVE';

                    // 🟢 1. CHECK DE PHASE AU DÉBUT DU MOVE
                    if (card.type === 'MINION') {
                        if (
                            ctx.phase !== 'shadow' &&
                            G.regroupStep !== 'START_OF_REGROUP'
                        ) {
                            return 'INVALID_MOVE'; // 'INVALID_MOVE' au lieu de false pour TypeScript
                        }
                    }

                    // Spot / unicité / toPlay — même règles que l’UI (canPlayCard).
                    const validation = canPlayCard(card, {
                        G,
                        ctx,
                        playerID: String(playerID),
                    });
                    if (!validation.valid) {
                        console.warn(
                            `❌ [playShadowCard] Rejet : ${validation.reason}`
                        );
                        return 'INVALID_MOVE';
                    }
                    // Affaiblissement à désigner : playCard(index, cible).
                    if (shadowCardNeedsDesignatedExert(card)) {
                        console.warn(
                            '❌ [playShadowCard] Coût d’affaiblissement à désigner : utiliser playCard.'
                        );
                        return 'INVALID_MOVE';
                    }

                    dismissOwnOptionalPromptsAsPass(G, String(playerID));

                    // 🟢 2. VÉRIFICATION DU COÛT
                    const fpId = G.fpPlayerId || '0';
                    const fpSiteIndex = G.players[fpId]?.currentSiteIndex || 0;
                    const effectiveCost = getEffectiveTwilightCost(
                        card,
                        fpSiteIndex,
                        getWhileTwilightCostModifier(G, card),
                        getWhileRoamingPenaltyModifier(G, card)
                    );

                    if (G.twilightPool < effectiveCost) {
                        console.warn(
                            `❌ [playMinion] Twilight insuffisant: requis ${effectiveCost}, disponible ${G.twilightPool}`
                        );
                        return 'INVALID_MOVE';
                    }

                    applyAutomaticToPlayCosts(
                        G,
                        card,
                        String(playerID),
                        ctx.phase
                    );

                    // 🟢 3. RETRAIT DE LA MAIN & PAIEMENT
                    const [playedCard] = player.hand.splice(cardIndex, 1);
                    G.twilightPool -= effectiveCost;

                    // 🟢 4. AJOUT EFFECTIF DE LA CARTE AU BATTLEFIELD
                    if (playedCard.type === 'MINION') {
                        playedCard.inPlay = true;
                        if (!G.battlefield) {
                            G.battlefield = [];
                        }
                        G.battlefield.push(playedCard);
                    } else if (
                        playedCard.type === 'SHADOW_SUPPORT' ||
                        playedCard.type === 'CONDITION'
                    ) {
                        playedCard.inPlay = true;
                        if (!player.supportArea) {
                            player.supportArea = [];
                        }
                        player.supportArea.push(playedCard);
                    }

                    afterCardPlayed(G, playedCard, {
                        playerId: String(playerID),
                        phase: ctx.phase || 'shadow',
                    });
                    if (playedCard.type === 'MINION') {
                        beginOptionalSitePhaseAbility(G);
                    }

                    appendCardPlayedJournal(G, String(playerID), playedCard);
                    setStatus(G, 'PLAYED_CARD', {
                        player: playerDisplayName(G, String(playerID)),
                        card: displayFullName(playedCard),
                    });
                },

                attachShadowCard: (
                    { G, ctx, playerID }: LotrMoveContext,
                    cardIndex: number,
                    targetMinionId: string
                ) => {
                    const shadowId = G.fpPlayerId === '0' ? '1' : '0';
                    if (playerID !== shadowId) return 'INVALID_MOVE';

                    const player = G.players?.[playerID];
                    if (!player || !player.hand) return;

                    const attachmentCard = player.hand[cardIndex];
                    if (!attachmentCard || attachmentCard.kind !== 'SHADOW')
                        return;

                    const targetMinion = G.battlefield.find(
                        (c) => c.id === targetMinionId
                    );
                    if (!targetMinion) return;

                    const cost = Number(attachmentCard.twilightCost) || 0;
                    if (G.twilightPool < cost) return 'INVALID_MOVE';

                    player.hand.splice(cardIndex, 1);
                    G.twilightPool -= cost;

                    if (!targetMinion.attachments)
                        targetMinion.attachments = [];
                    targetMinion.attachments.push(attachmentCard);

                    afterCardPlayed(G, attachmentCard, {
                        playerId: String(playerID),
                        phase: ctx.phase || 'shadow',
                    });

                    appendCardPlayedJournal(G, String(playerID), attachmentCard);
                    setStatus(G, 'PLAYED_CARD', {
                        player: playerDisplayName(G, String(playerID)),
                        card: displayFullName(attachmentCard),
                    });
                },

                endShadowPhase: ({ G, events, playerID }: LotrMoveContext) => {
                    if ((G.threatWoundsToAssign ?? 0) > 0) {
                        return 'INVALID_MOVE';
                    }
                    if (G.pendingSitePhaseAbility) {
                        return 'INVALID_MOVE';
                    }
                    const shadowId = G.fpPlayerId === '0' ? '1' : '0';
                    if (playerID !== shadowId) return 'INVALID_MOVE';

                    const hasMinions = G.battlefield.some(
                        (c) => c.kind === 'SHADOW' && c.type === 'MINION'
                    );

                    if (hasMinions) {
                        events?.setPhase?.(enterPhase('maneuver'));
                    } else {
                        events?.setPhase?.(enterPhase('regroup'));
                    }
                },
            },
        },

        startOfManeuver: {
            next: 'maneuver',
            turn: { activePlayers: { value: { '0': 'play', '1': 'play' } } },
            onBegin: ({ G, events }: LotrPhaseContext) => {
                appendPhaseJournal(G, 'maneuver');
                const fpId = G.fpPlayerId || '0';
                const shadowId = fpId === '0' ? '1' : '0';

                G.maneuverStep = 'MANEUVER_START';
                // Avant le scan dual-wait (sinon une AW qui traîne masque Cache…).
                G.actionWindow = undefined;

                // Site courant (Pelennor Flat…) : choix forcé avant le dual-wait début de phase.
                applyStartOfManeuverSiteTriggers(G);
                if (G.pendingForcedChoice) {
                    // Pas de startOfPhaseState tant que le choix n’est pas résolu
                    // (sinon les deux joueurs se bloquent en « en attente de l’adversaire »).
                    G.startOfPhaseState = undefined;
                    return;
                }

                const fpDone = !hasActionableStartOfPhaseCards(
                    G.players[fpId],
                    G,
                    fpId,
                    'startOfManeuver'
                );
                const shadowDone = !hasActionableStartOfPhaseCards(
                    G.players[shadowId],
                    G,
                    shadowId,
                    'startOfManeuver'
                );

                // 🟢 Utilisation de 'startOfPhaseState' au lieu de 'aidState'
                G.startOfPhaseState = {
                    players: {
                        [fpId]: { isDone: fpDone },
                        [shadowId]: { isDone: shadowDone },
                    },
                };

                // Si aucune action/capacité de début de phase n'est jouable, on enchaîne immédiatement
                if (fpDone && shadowDone) {
                    exitStartOf(events, 'maneuver');
                } else {
                    setStatus(G, 'MANEUVER_START');
                }
            },
            onEnd: ({ G }) => {
                clearActionableFlags(G);
            },
            moves: allMoves,
        },

        maneuver: {
            endIf: ({ G }) => Boolean(G.pendingPhaseEnd),
            next: ({ G }) => {
                // Plus de séides (défaussés / tués en manœuvre) → regroupement.
                if (!hasLivingMinionsOnBattlefield(G)) {
                    return enterPhase('regroup');
                }
                if (shouldSkipPhase(G, 'ARCHERY')) {
                    return phaseAfterSkippedArchery(G);
                }
                return G.nextPhase || 'startOfArchery';
            },

            turn: { activePlayers: { value: { '0': 'play', '1': 'play' } } },

            onBegin: ({ G }: LotrPhaseContext) => {
                const fpId = G.fpPlayerId || '0';

                G.maneuverStep = 'MANEUVER_ACTIONS';
                G.actionWindow = {
                    isOpen: true,
                    activePlayerId: fpId,
                    title: 'PHASE DE MANŒUVRE',
                    message:
                        'Voulez-vous jouer une carte / un effet de Manœuvre ou PASSER ?',
                    canPass: true,
                    passesCount: 0,
                };
                setStatus(G, 'MANEUVER_ACTION_WINDOW');
            },

            onEnd: ({ G }) => {
                G.maneuverStep = undefined;
                G.startOfPhaseState = undefined;
                G.pendingPhaseEnd = undefined;
                G.nextPhase = undefined;
                if (shouldSkipPhase(G, 'ARCHERY')) {
                    setStatus(G, 'ARCHERY_SKIPPED');
                }
            },

            moves: allMoves,
        },

        startOfArchery: {
            next: 'archery',
            onBegin: ({ G, events }: LotrPhaseContext) => {
                if (shouldSkipPhase(G, 'ARCHERY')) {
                    G.startOfPhaseState = undefined;
                    G.actionWindow = undefined;
                    setStatus(G, 'ARCHERY_SKIPPED');
                    events?.setPhase?.(phaseAfterSkippedArchery(G));
                    return;
                }

                appendPhaseJournal(G, 'archery');
                const fpId = G.fpPlayerId || '0';
                const shadowId = fpId === '0' ? '1' : '0';

                const fpDone = !hasActionableStartOfPhaseCards(
                    G.players[fpId],
                    G,
                    fpId,
                    'startOfArchery'
                );
                const shadowDone = !hasActionableStartOfPhaseCards(
                    G.players[shadowId],
                    G,
                    shadowId,
                    'startOfArchery'
                );

                // Initialisation de l'état générique de début de phase
                G.startOfPhaseState = {
                    players: {
                        [fpId]: { isDone: fpDone },
                        [shadowId]: { isDone: shadowDone },
                    },
                };

                if (fpDone && shadowDone) {
                    G.startOfPhaseState = undefined;
                    exitStartOf(events, 'archery');
                } else {
                    setStatus(G, 'ARCHERY_START');
                }
            },
            onEnd: ({ G }) => {
                clearActionableFlags(G);
            },
        },

        archery: {
            // 1. Indique à boardgame.io quand arrêter la phase
            endIf: ({ G }) =>
                Boolean(G.pendingPhaseEnd) &&
                !G.responseWindow?.isOpen &&
                !G.pendingEvent,

            // next() est lu APRÈS onEnd, qui reset G.nextPhase : on dérive
            // depuis les séides encore vivants (règle : plus de séides → regroupement).
            next: ({ G }) => {
                const hasLivingMinions = hasLivingMinionsOnBattlefield(G);
                return hasLivingMinions
                    ? enterPhase('assignment')
                    : enterPhase('regroup');
            },

            turn: { activePlayers: { value: { '0': 'play', '1': 'play' } } },

            onBegin: ({ G, events }: LotrPhaseContext) => {
                if (shouldSkipPhase(G, 'ARCHERY')) {
                    G.archeryState = undefined;
                    G.actionWindow = undefined;
                    setStatus(G, 'ARCHERY_SKIPPED');
                    events?.setPhase?.(phaseAfterSkippedArchery(G));
                    return;
                }

                const fpId = G.fpPlayerId || '0';
                G.archeryState = {
                    step: 'ACTIONS',
                    fpTotal: 0,
                    shadowTotal: 0,
                    fpRemainingWounds: 0,
                    shadowRemainingWounds: 0,
                };

                G.actionWindow = {
                    isOpen: true,
                    activePlayerId: fpId,
                    title: 'PHASE D’ARCHERIE',
                    message:
                        'Voulez-vous jouer une carte / un effet d’Archerie ou PASSER ?',
                    canPass: true,
                    passesCount: 0,
                };
                setStatus(G, 'ARCHERY_ACTION_WINDOW');
            },
            onEnd: ({ G }) => {
                const fpId = G.fpPlayerId || '0';
                const shadowId = fpId === '0' ? '1' : '0';

                const fpPlayer = G.players[fpId];
                fpPlayer?.fellowshipArea?.forEach((c) => {
                    c.omitFromArcheryTotal = undefined;
                });
                (G.battlefield || []).forEach((c) => {
                    c.omitFromArcheryTotal = undefined;
                });

                // Nettoyage des Compagnons morts (vitalité = base + attachements + While)
                if (fpPlayer && fpPlayer.fellowshipArea) {
                    fpPlayer.fellowshipArea = fpPlayer.fellowshipArea.filter(
                        (c: CardState) => {
                            const dead =
                                c.isDead || getEffectiveVitality(c, G) <= 0;

                            if (dead) {
                                if (!fpPlayer.deadPile) fpPlayer.deadPile = [];
                                fpPlayer.deadPile.push(c);
                            }
                            return !dead;
                        }
                    );
                }

                // Nettoyage des Séides morts (idem — ex. Meneur chevronné +1 vit)
                G.battlefield = (G.battlefield || []).filter((c: CardState) => {
                    const dead =
                        c.isDead || getEffectiveVitality(c, G) <= 0;

                    if (dead) {
                        const shadowPlayer = G.players[shadowId];
                        if (shadowPlayer) {
                            placeCardIntoDiscardPile(G, shadowId, c);
                        }
                    }
                    return !dead;
                });

                G.pendingDeadCardIds = [];

                // Nettoyage des flags de transition
                G.archeryState = undefined;
                G.archeryAssignStep = undefined;
                G.archeryWoundsToAssign = undefined;
                G.pendingPhaseEnd = undefined;
                G.nextPhase = undefined;
            },

            moves: allMoves,
        },

        startOfAssignment: {
            next: 'assignment',
            onBegin: ({ G, events }: LotrPhaseContext) => {
                appendPhaseJournal(G, 'assignment');
                const fpId = G.fpPlayerId || '0';
                const shadowId = fpId === '0' ? '1' : '0';

                const fpDone = !hasActionableStartOfPhaseCards(
                    G.players[fpId],
                    G,
                    fpId,
                    'startOfAssignment'
                );
                const shadowDone = !hasActionableStartOfPhaseCards(
                    G.players[shadowId],
                    G,
                    shadowId,
                    'startOfAssignment'
                );

                G.startOfPhaseState = {
                    players: {
                        [fpId]: { isDone: fpDone },
                        [shadowId]: { isDone: shadowDone },
                    },
                };

                if (fpDone && shadowDone) {
                    G.startOfPhaseState = undefined;
                    exitStartOf(events, 'assignment');
                } else {
                    setStatus(G, 'ASSIGNMENT_START');
                }
            },
            onEnd: ({ G }) => {
                clearActionableFlags(G);
            },
        },

        assignment: {
            next: 'startOfSkirmish',
            turn: { activePlayers: { value: { '0': 'play', '1': 'play' } } },
            onBegin: ({ G }: LotrPhaseContext) => {
                G.skirmishes = [];
                // 1. Si on avait préparé le passage en Fierce lors du dernier Skirmish
                if (G.pendingFierceAssignment) {
                    G.isFierceAssignment = true;
                    G.pendingFierceAssignment = false; // On consomme le dindon
                }

                G.skirmishes = [];
                openAssignmentActionWindow(G);
            },
            moves: {
                ...allMoves,
            },
        },

        startOfSkirmish: {
            next: 'skirmish',
            onBegin: ({ G, events }: LotrPhaseContext) => {
                appendPhaseJournal(G, 'skirmish');
                const fpId = G.fpPlayerId || '0';
                const shadowId = fpId === '0' ? '1' : '0';

                const fpDone = !hasActionableStartOfPhaseCards(
                    G.players[fpId],
                    G,
                    fpId,
                    'startOfSkirmish'
                );
                const shadowDone = !hasActionableStartOfPhaseCards(
                    G.players[shadowId],
                    G,
                    shadowId,
                    'startOfSkirmish'
                );

                G.startOfPhaseState = {
                    players: {
                        [fpId]: { isDone: fpDone },
                        [shadowId]: { isDone: shadowDone },
                    },
                };

                if (fpDone && shadowDone) {
                    G.startOfPhaseState = undefined;
                    exitStartOf(events, 'skirmish');
                } else {
                    setStatus(G, 'SKIRMISH_START');
                }
            },
            onEnd: ({ G }) => {
                clearActionableFlags(G);
            },
        },

        skirmish: {
            next: ({ G }) => {
                if (G.isFierceAssignment) {
                    return enterPhase('regroup');
                }

                const hasFierce = hasFierceMinionsOnBattlefield(G);
                if (hasFierce) {
                    return enterPhase('assignment');
                }
                return enterPhase('regroup');
            },

            onEnd: ({ G }) => {
                // Filet : fin de phase (endIf ou endSkirmishPhase) sans
                // laisser d’affectation résolue collée au compagnon.
                G.skirmishes = [];
                G.activeSkirmishId = undefined;
                if (!G.isFierceAssignment && hasFierceMinionsOnBattlefield(G)) {
                    G.pendingFierceAssignment = true;
                }
            },

            endIf: ({ G }) => {
                // Un combat résolu qui traîne (orphelins après enchaînement)
                // ne doit pas bloquer la fin de phase : onEnd / prune les
                // nettoient. Seuls les combats encore ouverts comptent.
                const hasOpenSkirmish = (G.skirmishes || []).some(
                    (s) => !s.resolved
                );
                const active = (G.skirmishes || []).find(
                    (s) => s.id === G.activeSkirmishId
                );
                const activeStillOpen = Boolean(active && !active.resolved);
                const noPendingAnims =
                    (!G.lastWoundedCardIds ||
                        G.lastWoundedCardIds.length === 0) &&
                    (!G.pendingDeadCardIds ||
                        G.pendingDeadCardIds.length === 0);
                const noResponseWindow = !G.responseWindow?.isOpen;
                const noPendingEvent = !G.pendingEvent;
                // Suite de victoire (Hope is Kindled…) : l’entrée de phase
                // suivante viderait le toaster.
                const noOptionalPrompt = !G.pendingWhenPlayed;

                return (
                    !hasOpenSkirmish &&
                    !activeStillOpen &&
                    noPendingAnims &&
                    noResponseWindow &&
                    noPendingEvent &&
                    noOptionalPrompt
                );
            },

            turn: { activePlayers: { value: { '0': 'play', '1': 'play' } } },

            moves: {
                ...allMoves,

                selectSkirmish: (
                    { G, ctx, playerID }: LotrMoveContext,
                    skirmishId: string
                ) => {
                    const fpId = G.fpPlayerId || '0';
                    if (ctx.phase !== 'skirmish' || playerID !== fpId)
                        return 'INVALID_MOVE';

                    if ((G.threatWoundsToAssign ?? 0) > 0) {
                        setStatus(G, 'THREAT_WOUNDS_FIRST');
                        return 'INVALID_MOVE';
                    }

                    if (
                        G.responseWindow?.isOpen ||
                        G.pendingEvent ||
                        G.pendingForcedChoice ||
                        G.pendingWhenPlayed
                    ) {
                        setStatus(G, 'RESPONSE_OR_CHOICE_PENDING');
                        return 'INVALID_MOVE';
                    }

                    // Enchaîner trop vite avant le timer UI : retirer d’abord
                    // les combats déjà résolus (sinon séide orphelin collé).
                    pruneResolvedSkirmishes(G);

                    const target = (G.skirmishes || []).find(
                        (s) => s.id === skirmishId
                    );
                    // Clic sur une paire déjà résolue / orpheline : le prune
                    // vient de détacher — succès (pas INVALID, sinon rollback
                    // Immer) pour laisser endIf passer au ralliement.
                    if (!target || target.resolved) {
                        return;
                    }

                    // Contrôle Lurker déporté
                    if (!canSelectSkirmish(G, skirmishId)) {
                        setStatus(G, 'LURKER_LOCKED');
                        return 'INVALID_MOVE';
                    }

                    G.activeSkirmishId = skirmishId;
                    const waitingChoice = applyStartOfSkirmishTriggers(
                        G,
                        skirmishId
                    );
                    if (!waitingChoice) {
                        openSkirmishActionWindow(G);
                    }
                },

                resolveActiveSkirmish: ({ G, ctx }: LotrMoveContext) => {
                    if (!G.activeSkirmishId) return 'INVALID_MOVE';
                    const active = (G.skirmishes || []).find(
                        (s) => s.id === G.activeSkirmishId
                    );
                    // Déjà résolu : ne pas re-appliquer blessures / réponses.
                    if (active?.resolved) return 'INVALID_MOVE';
                    resolveSkirmish(G, ctx);
                },

                clearSkirmishAnimation: ({ G }: LotrMoveContext) => {
                    pruneResolvedSkirmishes(G);

                    G.lastWoundedCardIds = [];
                    G.lastExertedCardIds = [];
                    G.pendingDeadCardIds = [];

                    if (G.tempModifiers) {
                        G.tempModifiers = G.tempModifiers.filter(
                            (m) => m.scope !== 'SKIRMISH'
                        );
                    }
                    clearExpiredTempKeywords(G, 'SKIRMISH');
                },

                endSkirmishPhase: ({ G, events }: LotrMoveContext) => {
                    // Filet bot / fin forcée : ne pas emporter des affectations
                    // résolues dans le regroupement (séide collé au compagnon).
                    G.skirmishes = [];
                    G.activeSkirmishId = undefined;
                    events?.endPhase?.();
                },
            },
        },

        startOfRegroup: {
            next: 'regroup',
            turn: { activePlayers: { value: { '0': 'play', '1': 'play' } } },
            onBegin: ({ G, events }: LotrPhaseContext) => {
                appendPhaseJournal(G, 'regroup');
                const fpId = G.fpPlayerId || '0';
                const shadowId = fpId === '0' ? '1' : '0';
                const keepDevStatus = G.statusMessage?.startsWith('[DEV]');
                const devStatus = keepDevStatus ? G.statusMessage : undefined;

                // Fin du dernier combat : on lève le grisage FIERCE du Battlefield
                G.isFierceAssignment = false;
                G.skirmishes = [];
                G.activeSkirmishId = undefined;

                clearExpiredTempKeywords(G, 'REGROUP');

                // Dual-wait début de phase : les deux camps agissent — une
                // fenêtre d’action d’escarmouche qui traîne bloquerait
                // canUseAbility (Still Stands, etc.) et ferait sauter l’étape.
                G.actionWindow = undefined;

                // Site 9 + Porteur vivant → victoire FP, pas de regroupement.
                if (checkSiteNineWin(G)) {
                    return;
                }

                // Site optionnel d’abord (Isenwash…) — toaster avant muster / dual-wait.
                if (beginOptionalSiteStartAbility(G, 'startOfRegroup')) {
                    return;
                }

                // 1. Gestion existante du Muster
                const fpMuster = getMusterCount(G, fpId);
                const shadowMuster = getMusterCount(G, shadowId);
                const hasMusterToProcess = fpMuster > 0 || shadowMuster > 0;

                if (hasMusterToProcess) {
                    G.musterState = {
                        players: {
                            [fpId]: {
                                allowedCount: fpMuster,
                                discardedCount: 0,
                                isDone: fpMuster === 0,
                            },
                            [shadowId]: {
                                allowedCount: shadowMuster,
                                discardedCount: 0,
                                isDone: shadowMuster === 0,
                            },
                        },
                    };
                    G.regroupStep = 'MUSTER_STEP';
                }

                // 2. Détection des cartes & effets actionnables de "Début de Regroupement"
                const fpHasCards = hasActionableStartOfPhaseCards(
                    G.players[fpId],
                    G,
                    fpId,
                    'startOfRegroup'
                );
                const shadowHasCards = hasActionableStartOfPhaseCards(
                    G.players[shadowId],
                    G,
                    shadowId,
                    'startOfRegroup'
                );

                // 🟢 Initialisation de l'état générique de début de phase pour le toaster / l'IHM
                G.startOfPhaseState = {
                    players: {
                        [fpId]: { isDone: !fpHasCards },
                        [shadowId]: { isDone: !shadowHasCards },
                    },
                };

                // 3. Transition automatique uniquement si ni Muster ni effets à jouer
                if (!hasMusterToProcess && !fpHasCards && !shadowHasCards) {
                    G.startOfPhaseState = undefined;
                    exitStartOf(events, 'regroup');
                } else if (!hasMusterToProcess) {
                    if (keepDevStatus) setRawStatus(G, devStatus as string);
                    else setStatus(G, 'REGROUP_START');
                } else if (keepDevStatus && devStatus) {
                    setRawStatus(G, devStatus);
                }
            },
            onEnd: ({ G }) => {
                clearActionableFlags(G);
            },
            moves: { ...allMoves },
        },

        regroup: {
            turn: { activePlayers: { value: { '0': 'play', '1': 'play' } } },

            onBegin: ({ G }: LotrPhaseContext) => {
                G.isFierceAssignment = false;
                const fpId = G.fpPlayerId || '0';

                initStandardRegroup(G, fpId);
            },

            moves: {
                ...allMoves,

                moveNextSite: ({
                    G,
                    events,
                    playerID,
                }: LotrMoveContext) => {
                    const fpId = G.fpPlayerId || '0';

                    if (
                        playerID !== fpId ||
                        (G.movesThisTurn || 0) >= getMoveLimit(G) ||
                        G.preventMoveAgain ||
                        G.regroupStep !== 'FP_DECISION' ||
                        G.pendingSiteMoveAbility ||
                        G.pendingSiteCharacterWounds ||
                        G.pendingDeadPileRemoval
                    ) {
                        return 'INVALID_MOVE';
                    }

                    const moverName = playerDisplayName(G, fpId);
                    appendActorJournalNotice(G, fpId, 'DECIDED_MOVE_AGAIN', {
                        player: moverName,
                    });

                    // Site quitté : fenêtre optionnelle avant le départ.
                    if (beginOptionalSiteDepartureAbility(G, 'startOfShadow')) {
                        G.pendingSiteDepartureContinuation = {
                            kind: 'MOVE_NEXT_SITE',
                        };
                        return;
                    }

                    advanceCompany(G);
                    G.forceChooseMoveAgain = false;

                    if (!G.awaitingSiteSelection) {
                        G.skirmishes = [];
                        G.activeSkirmishId = undefined;
                        if (
                            beginSiteMoveCharacterWoundsIfNeeded(
                                G,
                                'startOfShadow'
                            )
                        ) {
                            return;
                        }
                        if (
                            beginDeadPileRemovalIfNeeded(G, 'startOfShadow')
                        ) {
                            return;
                        }
                        // Site d’arrivée « may » (City of Kings…) : toaster avant la suite.
                        if (beginOptionalSiteMoveAbility(G, 'startOfShadow')) {
                            return;
                        }
                        if (tryOpenFellowshipMoves(G) === 'WAITING') {
                            G.pendingPhaseAfterResponse = 'startOfShadow';
                        } else {
                            events?.setPhase?.('startOfShadow');
                        }
                    }
                },
            },
        },
    },
} as Game<GameState>;
