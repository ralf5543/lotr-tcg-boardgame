// src/game/engine/moves/regroupMoves.ts

import type { LotrMoveContext } from '../types';
import { setStatus } from '../../i18n/status';
import { drawCardsForPlayer } from '../../utils/drawCards';
import type { GameState } from '../types';
import {
    announceInitiativeIfChanged,
    freePeoplesHasInitiative,
} from '../logic/initiative';
import { hasActionableStartOfPhaseCards } from '../logic/hasActionableStartOfPhaseCards';
import { tryExitStartOfRegroup } from '../logic/startOfRegroupExit';
import { placeCardIntoDiscardPile } from '../logic/sites';
import { getMoveLimit, movesRemainThisTurn } from '../logic/moveLimit';
import {
    otherPlayerId,
    playerDisplayName,
} from '../logic/playerName';
import { displayTitle } from '../../decks/cardMeta';
import {
    appendActorJournalNotice,
    appendSideRolesJournal,
    setSideRolesStatus,
} from '../logic/journal';

// Helper pour renvoyer les Suivants en zone de support à la vraie fin de tour
export const returnAidFollowersToSupport = (G: GameState) => {
    const fpId = G.fpPlayerId || '0';
    const shadowId = Object.keys(G.players).find((id) => id !== fpId) || '1';

    const processCharacter = (character: any) => {
        if (!character.attachments || character.attachments.length === 0)
            return;

        const remainingAttachments: any[] = [];

        character.attachments.forEach((att: any) => {
            if (att.attachedViaAid) {
                // 1. Nettoyage complet des marqueurs d'attachement
                delete att.attachedViaAid;
                delete att.attachedTo;
                delete att.isAttached;
                delete att.$isAttachment;

                // 2. Identification du propriétaire
                const targetOwnerId =
                    att.kind === 'FREE_PEOPLE' ? fpId : shadowId;
                const owner = G.players[targetOwnerId];

                if (owner) {
                    if (!owner.supportArea) {
                        owner.supportArea = [];
                    }
                    // 3. Injection explicite dans la supportArea
                    owner.supportArea = [...owner.supportArea, att];
                }
            } else {
                remainingAttachments.push(att);
            }
        });

        character.attachments = remainingAttachments;
    };

    // Parcourir toute la Compagnie + le champ de bataille
    Object.values(G.players).forEach((player: any) => {
        player.fellowshipArea?.forEach(processCharacter);
    });
    G.battlefield?.forEach(processCharacter);
};

export const endTurnChoice = ({ G }: LotrMoveContext) => {
    if (G.pendingSiteMoveAbility) {
        return 'INVALID_MOVE';
    }
    if (G.forceChooseMoveAgain && movesRemainThisTurn(G)) {
        return 'INVALID_MOVE';
    }
    G.forceChooseMoveAgain = false;
    // preventMoveAgain n’empêche pas de finir le tour.

    // 🟢 Renvoyer les Suivants en support-area seulement quand le FP choisit de finir son tour
    returnAidFollowersToSupport(G);

    const fpId = G.fpPlayerId || '0';
    const name = playerDisplayName(G, fpId);
    appendActorJournalNotice(G, fpId, 'DECIDED_STOP', { player: name });

    G.regroupStep = 'FP_REFILL';
    setStatus(G, 'REGROUP_FP_REFILL');
};

export const discardCardFromHand = (
    { G, events, playerID }: LotrMoveContext,
    cardIndex: number
) => {
    const actingPlayerId = String(playerID ?? '0');
    const player = G.players?.[actingPlayerId];
    if (!player || !player.hand[cardIndex]) return 'INVALID_MOVE';

    const fpPlayerId = String(G.fpPlayerId || '0');
    const shadowPlayerId = fpPlayerId === '0' ? '1' : '0';

    if (
        G.regroupStep === 'SHADOW_REFILL' &&
        actingPlayerId !== shadowPlayerId
    ) {
        console.warn(
            '❌ [moves.discardCardFromHand] Ce n’est pas au tour de l’Ombre de défausser.'
        );
        return 'INVALID_MOVE';
    }
    if (G.regroupStep === 'FP_REFILL' && actingPlayerId !== fpPlayerId) {
        console.warn(
            '❌ [moves.discardCardFromHand] Ce n’est pas au tour de FP de défausser.'
        );
        return 'INVALID_MOVE';
    }

    if (player.hand.length <= 8 && player.hasDiscardedInRegroup) {
        console.warn(
            `⚠️ [moves.discardCardFromHand] Le Joueur ${actingPlayerId} a déjà défaussé sa carte optionnelle.`
        );
        setStatus(G, 'REGROUP_ALREADY_DISCARDED');
        return 'INVALID_MOVE';
    }

    const watchInitiative = actingPlayerId === fpPlayerId;
    const hadInitiative = watchInitiative
        ? freePeoplesHasInitiative(G)
        : false;

    const [discarded] = player.hand.splice(cardIndex, 1);
    if (discarded) placeCardIntoDiscardPile(G, actingPlayerId, discarded);

    player.hasDiscardedInRegroup = true;

    // CR : les cartes défaussées sont visibles de tous (une par une).
    const cardName = displayTitle(discarded);
    const name = playerDisplayName(G, actingPlayerId);
    appendActorJournalNotice(G, actingPlayerId, 'DISCARDED_HAND', {
        player: name,
        card: cardName,
    });
    setStatus(G, 'DISCARDED_CARD', { player: name, card: cardName });
    if (watchInitiative) {
        announceInitiativeIfChanged(G, hadInitiative);
    }

    if (player.hand.length <= 8) {
        confirmHandRefill({ G, events, playerID } as LotrMoveContext);
    }
};

export const confirmHandRefill = ({ G, events, playerID }: LotrMoveContext) => {
    const actingPlayerId = String(playerID ?? '0');
    const player = G.players?.[actingPlayerId];
    if (!player) return 'INVALID_MOVE';

    const fpPlayerId = String(G.fpPlayerId || '0');
    const shadowPlayerId = fpPlayerId === '0' ? '1' : '0';

    // Même garde que discardCardFromHand : un mauvais siège ne doit pas
    // avancer l’étape (sinon l’Ombre saute sa reconstitution → main < 8).
    if (G.regroupStep === 'SHADOW_REFILL') {
        if (actingPlayerId !== shadowPlayerId) return 'INVALID_MOVE';
    } else if (G.regroupStep === 'FP_REFILL') {
        if (actingPlayerId !== fpPlayerId) return 'INVALID_MOVE';
    } else {
        // Pas de fallthrough depuis FP_DECISION / ACTION_WINDOW / autre.
        return 'INVALID_MOVE';
    }

    if (!player.discard) player.discard = [];

    const watchInitiative = actingPlayerId === fpPlayerId;
    const hadInitiative = watchInitiative
        ? freePeoplesHasInitiative(G)
        : false;

    while (player.hand.length > 8) {
        const discarded = player.hand.pop();
        if (discarded) placeCardIntoDiscardPile(G, actingPlayerId, discarded);
    }

    if (player.hand.length < 8) {
        const needed = 8 - player.hand.length;
        drawCardsForPlayer(G, player, needed, false);
    } else if (watchInitiative) {
        announceInitiativeIfChanged(G, hadInitiative);
    }

    player.hasDiscardedInRegroup = false;

    if (G.regroupStep === 'SHADOW_REFILL') {
        const moveLimit = getMoveLimit(G);
        if ((G.movesThisTurn || 0) >= moveLimit || G.preventMoveAgain) {
            G.regroupStep = 'FP_REFILL';
            if (G.preventMoveAgain) {
                setStatus(G, 'REGROUP_MOVE_BLOCKED');
            } else {
                setStatus(G, 'REGROUP_MOVE_LIMIT', { limit: moveLimit });
            }
        } else {
            G.regroupStep = 'FP_DECISION';
            setStatus(G, 'REGROUP_FP_DECISION');
        }
        return;
    }

    // FP_REFILL uniquement (garde ci-dessus) → fin de tour.
    const shadowId = shadowPlayerId;
    const shadowPlayer = G.players[shadowId];

    if (shadowPlayer) {
        (G.battlefield || []).forEach((minion: any) => {
            placeCardIntoDiscardPile(G, shadowId, minion);
        });
    }

    G.battlefield = [];
    G.twilightPool = 0;
    G.endedTurnPlayerId = fpPlayerId;
    G.movesAtTurnEnd = G.movesThisTurn || 0;
    G.movesThisTurn = 0;
    G.forceChooseMoveAgain = false;
    G.preventMoveAgain = false;
    G.skirmishes = [];
    G.activeSkirmishId = undefined;
    G.regroupStep = undefined;

    const nextFpPlayerId = fpPlayerId === '0' ? '1' : '0';
    G.fpPlayerId = nextFpPlayerId;

    const nextFpPlayer = G.players[nextFpPlayerId];

    if (nextFpPlayer?.fellowshipArea) {
        nextFpPlayer.fellowshipArea = nextFpPlayer.fellowshipArea.map(
            (card: any) => ({
                ...card,
                isFaceDown: false,
            })
        );
    }

    appendSideRolesJournal(G, nextFpPlayerId, {
        prefixKey: 'newTurn',
    });
    setSideRolesStatus(G, nextFpPlayerId, 'newTurn');

    events?.endTurn?.({ next: nextFpPlayerId });
    // Sanctuaire + capacités « début de compagnie » (ne pas sauter vers fellowship)
    events?.setPhase?.('startOfFellowship');
};

// 1. Défausse individuelle d'une carte au clic dans la main pendant le Ralliement (Muster)
export const discardForMuster = (
    context: LotrMoveContext,
    cardIndex: number
) => {
    const { G, ctx } = context;
    const playerID = context.playerID ?? ctx.currentPlayer;

    if (!playerID) return 'INVALID_MOVE';

    // Tolère MUSTER_STEP et START_OF_REGROUP
    if (
        G.regroupStep !== 'MUSTER_STEP' &&
        G.regroupStep !== 'START_OF_REGROUP'
    ) {
        return 'INVALID_MOVE';
    }

    const player = G.players?.[playerID];
    const musterState = G.musterState?.players?.[playerID];

    if (!player || !musterState || musterState.isDone) return 'INVALID_MOVE';
    if (musterState.discardedCount >= musterState.allowedCount) {
        return 'INVALID_MOVE';
    }
    if (cardIndex < 0 || cardIndex >= player.hand.length) return 'INVALID_MOVE';

    // Clic en main = Défausse pour le Ralliement
    const fpPlayerId = G.fpPlayerId || '0';
    const watchInitiative = String(playerID) === String(fpPlayerId);
    const hadInitiative = watchInitiative
        ? freePeoplesHasInitiative(G)
        : false;
    const [discardedCard] = player.hand.splice(cardIndex, 1);
    if (discardedCard) {
        placeCardIntoDiscardPile(G, playerID, discardedCard);
        musterState.discardedCount += 1;
        const cardName = displayTitle(discardedCard);
        const name = playerDisplayName(G, playerID);
        appendActorJournalNotice(G, playerID, 'DISCARDED_HAND_MUSTER', {
            player: name,
            card: cardName,
            discarded: musterState.discardedCount,
            allowed: musterState.allowedCount,
        });
        setStatus(G, 'MUSTER_DISCARDED', {
            player: name,
            card: cardName,
            discarded: musterState.discardedCount,
            allowed: musterState.allowedCount,
        });
        if (watchInitiative) {
            announceInitiativeIfChanged(G, hadInitiative);
        }
    }
};

// 2. Confirmation ou passage du Ralliement (Piocher les cartes & avancer le tour)
export const confirmMuster = ({
    G,
    ctx,
    events,
    playerID,
}: LotrMoveContext) => {
    const pId = String(playerID ?? ctx.currentPlayer);

    if (!G.musterState?.players?.[pId]) {
        console.error(
            '   └─ ❌ REJET : musterState introuvable pour ce joueur !'
        );
        return 'INVALID_MOVE';
    }

    const playerMuster = G.musterState.players[pId];
    if (playerMuster.isDone) {
        console.warn(
            '   └─ ⚠️ REJET : Le joueur a déjà validé son ralliement.'
        );
        return 'INVALID_MOVE';
    }

    const player = G.players?.[pId];
    if (player && playerMuster.discardedCount > 0) {
        drawCardsForPlayer(G, player, playerMuster.discardedCount, false);
    }

    playerMuster.isDone = true;

    // Rassembleur = une seule action de début : s’il ne reste pas d’autre
    // capacité START_OF_REGROUP, ce joueur a fini son début de phase.
    if (G.startOfPhaseState?.players?.[pId]) {
        const stillHasStart = hasActionableStartOfPhaseCards(
            G.players[pId],
            G,
            pId,
            'startOfRegroup'
        );
        if (!stillHasStart) {
            G.startOfPhaseState.players[pId].isDone = true;
        }
    }

    const fpId = G.fpPlayerId || '0';
    const shadowId = fpId === '0' ? '1' : '0';
    const fpDone = G.musterState.players[fpId]?.isDone ?? true;
    const shadowDone = G.musterState.players[shadowId]?.isDone ?? true;

    if (!fpDone || !shadowDone) {
        const name = playerDisplayName(G, pId);
        appendActorJournalNotice(G, pId, 'MUSTER_VALIDATED', {
            player: name,
        });
        // Pas de bandeau « en attente » forcé ici : le toaster UI le montre
        // seulement pour le joueur qui a déjà validé (voir GameControls).
        return;
    }

    // Les deux camps ont fini le muster — ne pas sauter les capacités de
    // début de ralliement encore ouvertes (Worthy of Mordor…).
    tryExitStartOfRegroup(G, events);
};

export const regroupMoves = {
    endTurnChoice,
    discardCardFromHand,
    confirmHandRefill,
    discardForMuster,
    confirmMuster,
};
