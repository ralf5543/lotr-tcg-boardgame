import type { CardState, LotrMoveContext, SiteCardState } from '../types';
import {
    assignSanctuaryHeal as applySanctuaryHealToCard,
    sanctuaryHealsFinished,
} from '../logic/sanctuary';
import { proceedStartOfFellowship } from '../logic/startOfFellowship';
import { exitStartOf, isPlayPhase } from '../logic/phaseEntry';
import {
    pruneResolvedSkirmishes,
    resolveSkirmish,
} from '../logic/skirmish';
import { reconcileActiveSkirmishAfterLeave } from '../logic/skirmishVacated';
import {
    chooseRevealBonusTarget,
    chooseRevealBottomOrder,
    confirmPendingReveal,
} from '../logic/pendingReveal';
import { hasActionableStartOfPhaseCards } from '../logic/hasActionableStartOfPhaseCards';
import { tryExitStartOfRegroup } from '../logic/startOfRegroupExit';
import { drawCardsForPlayer } from '../../utils/drawCards';
import { advanceArcheryAssignmentStep } from '../index';
import { getEffectiveVitality } from '../../utils/cardStats';
import { applyExert } from '../../utils/applyExert';
import { devMoves } from '../dev/devMoves';
import { playSite } from './fellowshipMoves';
import {
    canPlayCard,
    attachesToSite,
    canAttachToCharacter,
    requiresAttachmentTarget,
} from '../engine/canPlayCard';
import { canPlayCardFromDiscard } from '../logic/playFromOutOfPlay';
import { cardMatchesTarget } from '../engine/validations/matchers';
import {
    applyEventAbility,
    findEventAbilityForPhase,
} from '../engine/abilities/playEventAbility';
import { yieldPriorityAfterAction } from '../engine/actionWindow';
import { findTargetCard } from '../../utils/cardUtils';
import {
    beginMinionAssignment,
    checkAssignmentProgress,
} from '../logic/assignment';
import {
    announceInitiativeIfChanged,
    freePeoplesHasInitiative,
} from '../logic/initiative';
import {
    applyAutomaticToPlayCosts,
    formatToPlayOptionLabel,
    listValidToPlayOptions,
    needsToPlayOptionChoice,
} from '../logic/applyToPlayCosts';
import { checkRingBearerKilledLoss } from '../logic/gameEnd';
import { notifyBoardCardsChanged } from '../logic/boardPassives';
import { setStatus } from '../../i18n/status';
import { getEffectiveTwilightCost } from '../../utils/roamingDetection';
import {
    otherPlayerId,
    playerDisplayName,
} from '../logic/playerName';
import {
    appendActorJournal,
    appendActorJournalNotice,
    appendCardPlayedJournal,
    appendWoundTakenJournal,
} from '../logic/journal';
import { displayFullName } from '../../decks/cardMeta';
import {
    getWhileRoamingPenaltyModifier,
    getWhileTwilightCostModifier,
} from '../logic/stats/mechanics/whileModifier';
import {
    applyToilExerts,
    getTwilightCostWithToil,
} from '../logic/toil';
import {
    getCurrentSiteIndex,
    placeCardIntoDiscardPile,
} from '../logic/sites';
import {
    afterResponseResolved,
    flushPendingActionYield,
    flushPendingPhaseAfterResponse,
    isResponseWindowOpen,
    passResponseWindow as resolveResponsePass,
    pauseActionYieldForResponses,
    preventPendingEffect as resolvePreventPending,
    resolveForceAssignPreventDiscard as resolveForceAssignPreventDiscardFn,
    requestWounds,
    tryOpenHealResponse,
} from '../engine/responseWindow';
import {
    acceptPendingWhenPlayed,
    declinePendingWhenPlayed,
} from '../engine/abilities/whenPlayed';
import { declinePendingSiteStartAbility } from '../logic/siteStartAbility';
import { resolvePendingSiteMoveAbility } from '../logic/siteMoveAbility';
import { resumeSiteDepartureContinuation } from '../logic/siteDeparture';
import {
    beginOptionalSitePhaseAbility,
    resolvePendingSitePhaseAbility,
    resolvePendingSitePhaseDesignation,
} from '../logic/sitePhaseAbility';
import { assignSiteCharacterWound } from '../logic/siteMoveCharacterWounds';
import { resolvePendingSiteFollowerTransferAbility } from '../logic/siteFollowerTransferAbility';
import { resolvePendingFpDiscard } from '../logic/fpDiscardAbility';
import { resolveDeadPileRemoval } from '../logic/siteDeadPileRemoval';
import { tryExitStartOfManeuver } from './maneuverMoves';
import {
    cancelForcedChoice,
    openSkirmishActionWindow,
    resolveForcedChoice,
} from '../engine/abilities/startOfSkirmish';
import { afterCardPlayed } from '../engine/abilities/eachTimeYouPlay';
import {
    applyDiscardToHealFromHand,
    canDiscardToHeal,
} from '../logic/discardToHeal';
import {
    beginThreatWoundAssignment,
    livingCompanionsForThreatWounds,
} from '../logic/threats';
import { dismissOwnOptionalPromptsAsPass } from '../logic/interactionCleanup';

export interface ReorderPayload {
    fromIndex?: number;
    toIndex?: number;
    oldIndex?: number;
    newIndex?: number;
}

const getTargetPlayerId = (
    playerID: string | undefined,
    ctx: { currentPlayer?: string }
): string => {
    if (playerID !== undefined && playerID !== null && playerID !== '') {
        return String(playerID);
    }
    return String(ctx.currentPlayer ?? '0');
};

/**
 * Move universelle pour valider la fin des actions de début de phase (startOf*)
 */
export const confirmStartOfPhase = ({
    G,
    ctx,
    events,
    playerID,
}: LotrMoveContext) => {
    const currentPhase = ctx.phase || '';

    if (G.sanctuaryHeal) {
        return 'INVALID_MOVE';
    }

    if (
        !currentPhase.startsWith('startOf') ||
        !G.startOfPhaseState?.players?.[playerID]
    ) {
        return 'INVALID_MOVE';
    }

    G.startOfPhaseState.players[playerID].isDone = true;

    const fpId = G.fpPlayerId || '0';
    const shadowId = fpId === '0' ? '1' : '0';

    const fpDone = G.startOfPhaseState.players[fpId]?.isDone;
    const shadowDone = G.startOfPhaseState.players[shadowId]?.isDone;

    if (fpDone && shadowDone) {
        // Début de ralliement : muster peut encore tourner en parallèle.
        if (currentPhase === 'startOfRegroup') {
            tryExitStartOfRegroup(G, events);
            return;
        }

        G.startOfPhaseState = undefined;

        // Transformation universelle : 'startOfArchery' -> 'archery'
        const targetPhase = currentPhase
            .replace(/^startOf/, '')
            .replace(/^./, (str) => str.toLowerCase());

        if (isPlayPhase(targetPhase)) {
            exitStartOf(events, targetPhase);
        }
    } else {
        const name = playerDisplayName(G, playerID);
        appendActorJournal(G, playerID, {
            vous: 'Vous avez terminé vos actions de début de phase.',
            named: `${name} a terminé ses actions de début de phase.`,
        });
        setStatus(G, 'START_OF_PHASE_DONE_WAITING', {
            name,
            other: playerDisplayName(G, otherPlayerId(String(playerID ?? '0'))),
        });
    }
};

export const passActionWindow = ({
    G,
    ctx,
    playerID,
    events,
}: LotrMoveContext) => {
    if ((G.threatWoundsToAssign ?? 0) > 0) {
        return 'INVALID_MOVE';
    }
    if (G.responseWindow?.isOpen) {
        // Ne pas « réussir » un Passer pendant une réponse (sinon le joueur
        // croit avoir passé la fenêtre d’action alors que rien n’a bougé).
        return 'INVALID_MOVE';
    }
    if (!G.actionWindow || !G.actionWindow.isOpen) {
        console.warn(
            '⚠️ [moves.passActionWindow] Aucune fenêtre d’action ouverte.'
        );
        return;
    }
    const actingId = String(playerID ?? '');
    if (!actingId || actingId !== String(G.actionWindow.activePlayerId)) {
        console.warn(
            `❌ [moves.passActionWindow] Tentative de passer hors tour. Actif: ${G.actionWindow.activePlayerId}, Reçu: ${playerID}`
        );
        return;
    }

    // Passer la priorité = ignorer un toaster optionnel encore ouvert.
    dismissOwnOptionalPromptsAsPass(G, actingId, events);

    const otherPlayer = otherPlayerId(actingId);
    const currentPasses = (G.actionWindow.passesCount || 0) + 1;

    if (currentPasses >= 2) {
        G.actionWindow = { ...G.actionWindow, isOpen: false, passesCount: 0 };

        if (ctx.phase === 'maneuver') {
            setStatus(G, 'MANEUVER_DONE');
            events?.endPhase?.();
        } else if (ctx.phase === 'archery') {
            advanceArcheryAssignmentStep(G, events);
        } else if (ctx.phase === 'assignment') {
            beginMinionAssignment(G, events);
        } else if (ctx.phase === 'skirmish' && G.activeSkirmishId) {
            resolveSkirmish(G, ctx);
        } else if (ctx.phase === 'regroup' || ctx.phase === 'startOfRegroup') {
            if (ctx.phase === 'startOfRegroup') {
                exitStartOf(events, 'regroup');
            }

            // Fin des actions → reconstitution Ombre. Coupe une réponse /
            // toaster optionnel orphelin qui masquerait toute la tranche Ombre.
            if (G.responseWindow?.isOpen && G.responseWindow.optional) {
                G.responseWindow = undefined;
            }
            G.pendingWhenPlayed = undefined;
            G.pendingYouPlayQueue = undefined;

            G.regroupStep = 'SHADOW_REFILL';
            setStatus(G, 'SHADOW_REFILL_HAND');
        }
    } else {
        G.actionWindow = {
            ...G.actionWindow,
            activePlayerId: otherPlayer,
            passesCount: currentPasses,
            message: `Au tour de ${playerDisplayName(G, otherPlayer)} d’agir ou de passer.`,
        };
    }
};

export const attachCard = (
    { G, ctx, playerID }: LotrMoveContext,
    cardIndex: number,
    targetCharacterId: string,
    costTargetId?: string,
    toPlayOptionIndex?: number
) => {
    const actingPlayerId = playerID ?? ctx.currentPlayer ?? '0';
    const player = G.players[actingPlayerId];

    if (!player || !player.hand || !player.hand[cardIndex]) {
        return 'INVALID_MOVE';
    }

    const card = player.hand[cardIndex];

    const targetCard = findTargetCard(G, targetCharacterId);

    const validation = canPlayCard(
        card,
        { G, ctx, playerID: actingPlayerId },
        targetCharacterId,
        targetCard
    );

    if (!validation.valid) {
        console.warn(`❌ [attachCard] Rejet : ${validation.reason}`);
        return 'INVALID_MOVE';
    }

    dismissOwnOptionalPromptsAsPass(G, actingPlayerId);

    if (typeof toPlayOptionIndex !== 'number') {
        const validToPlay = listValidToPlayOptions(
            G,
            card,
            actingPlayerId,
            ctx.phase
        );
        if (needsToPlayOptionChoice(validToPlay)) {
            G.pendingForcedChoice = {
                playerId: actingPlayerId,
                sourceInstanceId: card.instanceId || card.id,
                abilityId: '__TO_PLAY_COST__',
                title: 'COÛT POUR JOUER',
                cancelable: true,
                options: validToPlay.map((v) => ({
                    label: formatToPlayOptionLabel(v.option),
                    effects: [],
                })),
                resumePlayCard: {
                    kind: 'ATTACH',
                    cardIndex,
                    cardInstanceId: card.instanceId || card.id,
                    attachTargetId: targetCharacterId,
                    costTargetId,
                    toPlayIndices: validToPlay.map((v) => v.index),
                },
            };
            setStatus(G, 'TO_PLAY_COST_CHOICE', {
                card: displayFullName(card),
            });
            G.pendingPlay = undefined;
            return;
        }
    }

    applyAutomaticToPlayCosts(
        G,
        card,
        actingPlayerId,
        ctx.phase,
        toPlayOptionIndex
    );

    const toPlayExert = (card.toPlay || []).find((opt) =>
        opt.exert?.some((r) => Array.isArray(r.target))
    );
    if (toPlayExert?.exert?.[0] && Array.isArray(toPlayExert.exert[0].target)) {
        if (!costTargetId) {
            return 'INVALID_MOVE';
        }
        const costAsCard = findTargetCard(G, costTargetId) as CardState | null;
        if (
            !costAsCard ||
            costAsCard.type === 'SITE' ||
            !cardMatchesTarget(costAsCard, toPlayExert.exert[0].target)
        ) {
            return 'INVALID_MOVE';
        }
        if (!applyExert(G, costAsCard)) {
            return 'INVALID_MOVE';
        }
    }

    const hostAsCard =
        targetCard && targetCard.type !== 'SITE'
            ? (targetCard as CardState)
            : null;
    const cost = getEffectiveTwilightCost(
        card,
        getCurrentSiteIndex(G),
        getWhileTwilightCostModifier(G, card, hostAsCard),
        getWhileRoamingPenaltyModifier(G, card)
    );
    const fpId = G.fpPlayerId || '0';
    const isFP = actingPlayerId === fpId;
    const hadInitiative = isFP ? freePeoplesHasInitiative(G) : false;

    const [attachedCard] = player.hand.splice(cardIndex, 1);
    if (isFP) {
        G.twilightPool += cost;
    } else {
        G.twilightPool = Math.max(0, (G.twilightPool || 0) - cost);
    }

    if (targetCard) {
        if (!targetCard.attachments) targetCard.attachments = [];
        targetCard.attachments.push(attachedCard);
        appendCardPlayedJournal(G, actingPlayerId, attachedCard);
        setStatus(G, 'PLAYED_CARD', {
            player: playerDisplayName(G, actingPlayerId),
            card: displayFullName(attachedCard),
        });
    }

    afterCardPlayed(G, attachedCard, {
        playerId: actingPlayerId,
        phase: ctx.phase,
    });
    if (isFP) {
        announceInitiativeIfChanged(G, hadInitiative);
    }
    if (G.pendingWhenPlayed) {
        pauseActionYieldForResponses(G, actingPlayerId);
    }
};

const getActingPlayerId = (
    playerID: string | undefined,
    ctx: { currentPlayer?: string }
): string => playerID ?? ctx.currentPlayer ?? '0';

export const beginPendingPlay = (
    { G, ctx, playerID }: LotrMoveContext,
    cardIndex: number,
    prompt: string
) => {
    const actingPlayerId = getActingPlayerId(playerID, ctx);
    if (G.pendingPlay && G.pendingPlay.playerId !== actingPlayerId) {
        return 'INVALID_MOVE';
    }

    const player = G.players[actingPlayerId];
    const card = player?.hand?.[cardIndex];
    if (
        !card ||
        (card.type !== 'EVENT' && !attachesToSite(card))
    ) {
        return 'INVALID_MOVE';
    }

    const validation = canPlayCard(card, { G, ctx, playerID: actingPlayerId });
    if (!validation.valid) return 'INVALID_MOVE';

    // Début de jeu d’événement / site = autre action → Passer le toaster optionnel.
    dismissOwnOptionalPromptsAsPass(G, actingPlayerId);

    G.pendingPlay = {
        playerId: actingPlayerId,
        card: { ...card },
        handIndex: cardIndex,
        prompt: prompt || 'Choisissez une cible.',
    };
};

export const cancelPendingPlay = ({ G, playerID }: LotrMoveContext) => {
    if (!G.pendingPlay || G.pendingPlay.playerId !== playerID) {
        return 'INVALID_MOVE';
    }
    G.pendingPlay = undefined;
};

function yieldAfterPlay(
    G: LotrMoveContext['G'],
    playerID: string,
    playedCard: CardState,
    wasResponseWindowOpen: boolean
) {
    const isResponseEvent =
        playedCard.type === 'EVENT' &&
        Boolean(findEventAbilityForPhase(playedCard, 'RESPONSE'));

    if (wasResponseWindowOpen && isResponseEvent) {
        const ability = findEventAbilityForPhase(playedCard, 'RESPONSE');
        if (ability) {
            afterResponseResolved(G, playerID, ability, playedCard);
            return;
        }
    }

    if (G.pendingWhenPlayed) {
        pauseActionYieldForResponses(G, playerID);
        return;
    }

    if (isResponseWindowOpen(G) && !wasResponseWindowOpen) {
        pauseActionYieldForResponses(G, playerID);
        return;
    }

    // Choix d’effet en cours (Beacons, etc.) : ne pas céder la priorité.
    if (G.pendingForcedChoice) {
        return;
    }

    yieldPriorityAfterAction(G, playerID);
}

export const playCard = (
    { G, ctx, playerID }: LotrMoveContext,
    cardIndex: number,
    chosenTargetId?: string | string[],
    /** Affaiblissements pour Éreintement (Toil), optionnels. */
    toilExertIds?: string[],
    /** Coût défausse main (Serres Immondes…) — ids déjà choisis en UI. */
    discardedHandIds?: string[],
    /** Index dans `card.toPlay` après choix joueur (coûts alternatifs). */
    toPlayOptionIndex?: number
) => {
    const actingPlayerId = playerID ?? ctx.currentPlayer ?? '0';
    const wasResponseWindowOpen = isResponseWindowOpen(G);
    const player = G.players[actingPlayerId];

    if (!player || !player.hand || !player.hand[cardIndex]) {
        console.warn(
            `❌ [playCard] Joueur ou carte introuvable à l'index ${cardIndex}`
        );
        return 'INVALID_MOVE';
    }

    const card = player.hand[cardIndex];

    // Défausse→soin avant canPlayCard « pose » (crépuscule / unicité).
    if (
        canDiscardToHeal(G, actingPlayerId, card, ctx.phase)
    ) {
        dismissOwnOptionalPromptsAsPass(G, actingPlayerId);
        const result = applyDiscardToHealFromHand(
            G,
            actingPlayerId,
            cardIndex
        );
        if (!result) return 'INVALID_MOVE';
        const { discarded, healed } = result;
        appendActorJournalNotice(G, actingPlayerId, 'DISCARD_TO_HEAL', {
            discarded: displayFullName(discarded),
            healed: displayFullName(healed),
        });
        setStatus(G, 'DISCARD_TO_HEAL', {
            player: playerDisplayName(G, actingPlayerId),
            discarded: displayFullName(discarded),
            healed: displayFullName(healed),
        });
        notifyBoardCardsChanged(G);
        // File de réponses « each time … heals » déjà posée par applyHeal.
        if (isResponseWindowOpen(G) && !wasResponseWindowOpen) {
            pauseActionYieldForResponses(G, actingPlayerId);
        } else {
            yieldPriorityAfterAction(G, actingPlayerId);
        }
        G.pendingPlay = undefined;
        return;
    }

    const validation = canPlayCard(card, { G, ctx, playerID: actingPlayerId });
    if (!validation.valid) {
        console.warn(`❌ [playCard] Rejet : ${validation.reason}`);
        return 'INVALID_MOVE';
    }

    // Toaster optionnel encore ouvert (herbe à pipe…) → traité comme Passer.
    dismissOwnOptionalPromptsAsPass(G, actingPlayerId);

    // Coûts toPlay alternatifs (Seeing Stone…) : choix avant de quitter la main.
    if (typeof toPlayOptionIndex !== 'number') {
        const validToPlay = listValidToPlayOptions(
            G,
            card,
            actingPlayerId,
            ctx.phase
        );
        if (needsToPlayOptionChoice(validToPlay)) {
            G.pendingForcedChoice = {
                playerId: actingPlayerId,
                sourceInstanceId: card.instanceId || card.id,
                abilityId: '__TO_PLAY_COST__',
                title: 'COÛT POUR JOUER',
                cancelable: true,
                options: validToPlay.map((v) => ({
                    label: formatToPlayOptionLabel(v.option),
                    effects: [],
                })),
                resumePlayCard: {
                    kind: 'PLAY',
                    cardIndex,
                    cardInstanceId: card.instanceId || card.id,
                    chosenTargetId,
                    toilExertIds,
                    discardedHandIds,
                    toPlayIndices: validToPlay.map((v) => v.index),
                },
            };
            setStatus(G, 'TO_PLAY_COST_CHOICE', {
                card: displayFullName(card),
            });
            G.pendingPlay = undefined;
            return;
        }
    }

    // toPlay automatiques (add burden / threats…) + exert à désigner plus bas.
    applyAutomaticToPlayCosts(
        G,
        card,
        actingPlayerId,
        ctx.phase,
        toPlayOptionIndex
    );

    const toPlayExert = (card.toPlay || []).find((opt) =>
        opt.exert?.some((r) => Array.isArray(r.target))
    );
    if (toPlayExert?.exert?.[0] && Array.isArray(toPlayExert.exert[0].target)) {
        const costTargetId = Array.isArray(chosenTargetId)
            ? chosenTargetId[0]
            : chosenTargetId;
        if (!costTargetId) {
            return 'INVALID_MOVE';
        }
        const costAsCard = findTargetCard(G, costTargetId) as CardState | null;
        if (
            !costAsCard ||
            costAsCard.type === 'SITE' ||
            !cardMatchesTarget(costAsCard, toPlayExert.exert[0].target)
        ) {
            return 'INVALID_MOVE';
        }
        const need = toPlayExert.exert[0].count || 1;
        if (getEffectiveVitality(costAsCard, G) <= need) {
            return 'INVALID_MOVE';
        }
        for (let i = 0; i < need; i += 1) {
            if (!applyExert(G, costAsCard)) return 'INVALID_MOVE';
        }
    }

    const fpId = G.fpPlayerId || '0';
    const isFP = actingPlayerId === fpId;
    const hadInitiative = isFP ? freePeoplesHasInitiative(G) : false;

    if (isFP) {
        // Éreintement avant paiement (réduit le crépuscule ajouté).
        if (!applyToilExerts(G, actingPlayerId, card, toilExertIds)) {
            return 'INVALID_MOVE';
        }
        const cost = getTwilightCostWithToil(
            G,
            card,
            (toilExertIds || []).length
        );
        const [playedCard] = player.hand.splice(cardIndex, 1);
        G.twilightPool += cost;

        if (playedCard.type === 'COMPANION') {
            if (!player.fellowshipArea) player.fellowshipArea = [];
            playedCard.isFaceDown = false;
            player.fellowshipArea.push(playedCard);
            appendCardPlayedJournal(G, actingPlayerId, playedCard);
            setStatus(G, 'PLAYED_CARD', {
            player: playerDisplayName(G, actingPlayerId),
            card: displayFullName(playedCard),
        });
        } else if (
            [
                'ALLY',
                'FOLLOWER',
                'ARTIFACT',
                'CONDITION',
                'POSSESSION',
            ].includes(playedCard.type)
        ) {
            if (!player.supportArea) player.supportArea = [];
            player.supportArea.push(playedCard);
            appendCardPlayedJournal(G, actingPlayerId, playedCard);
            setStatus(G, 'PLAYED_CARD', {
            player: playerDisplayName(G, actingPlayerId),
            card: displayFullName(playedCard),
        });
        } else if (playedCard.type === 'EVENT') {
            if (
                !applyEventAbility(
                    G,
                    playedCard,
                    ctx.phase || '',
                    chosenTargetId,
                    discardedHandIds
                )
            ) {
                player.hand.splice(cardIndex, 0, playedCard);
                G.twilightPool -= cost;
                return 'INVALID_MOVE';
            }
            placeCardIntoDiscardPile(G, actingPlayerId, playedCard);
            // Choix après résolution partielle (No Worse for Wear…) : céder
            // la priorité une fois tranché.
            if (G.pendingForcedChoice && !G.pendingForcedChoice.actingPlayerId) {
                G.pendingForcedChoice.actingPlayerId = actingPlayerId;
            }
            if (G.pendingForcedChoice?.cancelable) {
                G.pendingForcedChoice.cancelRestoreEvent = {
                    playerId: actingPlayerId,
                    twilightDelta: -cost,
                };
            }
            appendCardPlayedJournal(G, actingPlayerId, playedCard);
            setStatus(G, 'PLAYED_CARD', {
            player: playerDisplayName(G, actingPlayerId),
            card: displayFullName(playedCard),
        });
        } else {
            console.warn(
                `❌ [playCard] Type de carte inconnu/non géré pour FP: ${playedCard.type}`
            );
            player.hand.splice(cardIndex, 0, playedCard);
            G.twilightPool -= cost;
            return 'INVALID_MOVE';
        }
        afterCardPlayed(G, playedCard, {
            playerId: actingPlayerId,
            phase: ctx.phase,
            skipWhenPlayed: playedCard.type === 'EVENT',
        });
        announceInitiativeIfChanged(G, hadInitiative);
        yieldAfterPlay(G, actingPlayerId, playedCard, wasResponseWindowOpen);
        G.pendingPlay = undefined;
        return;
    }

    if (!isFP) {
        if (!applyToilExerts(G, actingPlayerId, card, toilExertIds)) {
            return 'INVALID_MOVE';
        }
        const cost = getTwilightCostWithToil(
            G,
            card,
            (toilExertIds || []).length
        );
        if ((G.twilightPool || 0) < cost) {
            return 'INVALID_MOVE';
        }
        G.twilightPool -= cost;
        const [playedCard] = player.hand.splice(cardIndex, 1);

        if (playedCard.type === 'MINION') {
            if (!G.battlefield) G.battlefield = [];
            G.battlefield.push(playedCard);
            appendCardPlayedJournal(G, actingPlayerId, playedCard);
            setStatus(G, 'PLAYED_CARD', {
            player: playerDisplayName(G, actingPlayerId),
            card: displayFullName(playedCard),
        });
        } else if (
            [
                'ALLY',
                'FOLLOWER',
                'ARTIFACT',
                'CONDITION',
                'POSSESSION',
            ].includes(playedCard.type)
        ) {
            if (!player.supportArea) player.supportArea = [];
            player.supportArea.push(playedCard);
            appendCardPlayedJournal(G, actingPlayerId, playedCard);
            setStatus(G, 'PLAYED_CARD', {
            player: playerDisplayName(G, actingPlayerId),
            card: displayFullName(playedCard),
        });
        } else if (playedCard.type === 'EVENT') {
            if (
                !applyEventAbility(
                    G,
                    playedCard,
                    ctx.phase || '',
                    chosenTargetId,
                    discardedHandIds
                )
            ) {
                player.hand.splice(cardIndex, 0, playedCard);
                G.twilightPool += cost;
                return 'INVALID_MOVE';
            }
            placeCardIntoDiscardPile(G, actingPlayerId, playedCard);
            // Choix après résolution partielle (No Worse for Wear…) : céder
            // la priorité une fois tranché.
            if (G.pendingForcedChoice && !G.pendingForcedChoice.actingPlayerId) {
                G.pendingForcedChoice.actingPlayerId = actingPlayerId;
            }
            if (G.pendingForcedChoice?.cancelable) {
                G.pendingForcedChoice.cancelRestoreEvent = {
                    playerId: actingPlayerId,
                    twilightDelta: cost,
                };
            }
            appendCardPlayedJournal(G, actingPlayerId, playedCard);
            setStatus(G, 'PLAYED_CARD', {
            player: playerDisplayName(G, actingPlayerId),
            card: displayFullName(playedCard),
        });
        } else {
            console.warn(
                `❌ [playCard] Type de carte inconnu/non géré pour Ombre: ${playedCard.type}`
            );
            player.hand.splice(cardIndex, 0, playedCard);
            G.twilightPool += cost;
            return 'INVALID_MOVE';
        }
        afterCardPlayed(G, playedCard, {
            playerId: actingPlayerId,
            phase: ctx.phase,
            skipWhenPlayed: playedCard.type === 'EVENT',
        });
        if (
            playedCard.type === 'MINION' &&
            (ctx.phase || '').toLowerCase() === 'shadow'
        ) {
            beginOptionalSitePhaseAbility(G);
        }
        yieldAfterPlay(G, actingPlayerId, playedCard, wasResponseWindowOpen);
        G.pendingPlay = undefined;
    }
};

/**
 * Jouer une carte depuis sa propre défausse (clause « initiative » 7R61/7R63).
 * Suit le même chemin qu’un jeu depuis la main : coût, résolution, puis
 * destination (défausse, ou sous la pioche si la carte le dit).
 */
export const playCardFromDiscard = (
    { G, ctx, playerID }: LotrMoveContext,
    cardId: string,
    chosenTargetId?: string | string[]
) => {
    const actingPlayerId = playerID ?? ctx.currentPlayer ?? '0';
    const wasResponseWindowOpen = isResponseWindowOpen(G);
    const player = G.players[actingPlayerId];
    if (!player) return 'INVALID_MOVE';

    const discardIndex = (player.discard || []).findIndex(
        (c) => c && (c.instanceId === cardId || c.id === cardId)
    );
    if (discardIndex < 0) return 'INVALID_MOVE';
    const card = player.discard![discardIndex]!;

    const discardCheck = canPlayCardFromDiscard(
        G,
        actingPlayerId,
        card,
        ctx.phase || ''
    );
    if (!discardCheck.valid) {
        console.warn(`❌ [playCardFromDiscard] Rejet : ${discardCheck.reason}`);
        return 'INVALID_MOVE';
    }

    dismissOwnOptionalPromptsAsPass(G, actingPlayerId);

    const isAttachment = card.type !== 'EVENT' && requiresAttachmentTarget(card);
    let hostCard: CardState | SiteCardState | null = null;
    if (isAttachment) {
        const hostId = Array.isArray(chosenTargetId)
            ? chosenTargetId[0]
            : chosenTargetId;
        if (!hostId) return 'INVALID_MOVE';
        hostCard = findTargetCard(G, hostId);
        if (!hostCard || !canAttachToCharacter(card, hostCard, actingPlayerId)) {
            return 'INVALID_MOVE';
        }
        // « Limit 1 per bearer » (7R63).
        const text = card.i18n?.en?.gameText || card.gameText || '';
        if (
            /limit\s*1\s*per\s*bearer/i.test(text) &&
            ((hostCard as CardState).attachments || []).some(
                (a) => a && a.id === card.id
            )
        ) {
            return 'INVALID_MOVE';
        }
        const validation = canPlayCard(
            card,
            { G, ctx, playerID: actingPlayerId },
            hostId,
            hostCard
        );
        if (!validation.valid) return 'INVALID_MOVE';
    }

    applyAutomaticToPlayCosts(G, card, actingPlayerId, ctx.phase);

    const fpId = G.fpPlayerId || '0';
    const isFP = actingPlayerId === fpId;
    const hadInitiative = isFP ? freePeoplesHasInitiative(G) : false;
    const cost = getEffectiveTwilightCost(
        card,
        getCurrentSiteIndex(G),
        getWhileTwilightCostModifier(
            G,
            card,
            hostCard && hostCard.type !== 'SITE'
                ? (hostCard as CardState)
                : null
        ),
        getWhileRoamingPenaltyModifier(G, card)
    );

    const [playedCard] = player.discard!.splice(discardIndex, 1);
    const restore = () => {
        player.discard!.splice(discardIndex, 0, playedCard);
    };
    if (isFP) {
        G.twilightPool += cost;
    } else {
        G.twilightPool -= cost;
    }
    const refund = () => {
        if (isFP) {
            G.twilightPool -= cost;
        } else {
            G.twilightPool += cost;
        }
    };

    if (playedCard.type === 'EVENT') {
        if (
            !applyEventAbility(
                G,
                playedCard,
                ctx.phase || '',
                chosenTargetId
            )
        ) {
            restore();
            refund();
            return 'INVALID_MOVE';
        }
        if (playedCard.playFromDiscard?.underDeckInsteadOfDiscard) {
            if (!player.deck) player.deck = [];
            player.deck.push(playedCard);
            setStatus(G, 'PLAYED_FROM_DISCARD_UNDER', {
                card: playedCard.title,
            });
        } else {
            placeCardIntoDiscardPile(G, actingPlayerId, playedCard);
            setStatus(G, 'PLAYED_FROM_DISCARD', { card: playedCard.title });
        }
    } else if (isAttachment && hostCard) {
        if (!(hostCard as CardState).attachments) {
            (hostCard as CardState).attachments = [];
        }
        (hostCard as CardState).attachments!.push(playedCard);
        const hostName =
            (hostCard as CardState).title ||
            (hostCard as CardState).i18n?.fr?.title ||
            'sa cible';
        setStatus(G, 'PLAYED_FROM_DISCARD_ATTACHED', {
            card: playedCard.title,
            host: hostName,
        });
    } else if (playedCard.type === 'MINION' && !isFP) {
        if (!G.battlefield) G.battlefield = [];
        G.battlefield.push(playedCard);
        setStatus(G, 'PLAYED_FROM_DISCARD_BATTLEFIELD', {
            card: playedCard.title,
        });
        if ((ctx.phase || '').toLowerCase() === 'shadow') {
            beginOptionalSitePhaseAbility(G);
        }
    } else {
        restore();
        refund();
        return 'INVALID_MOVE';
    }

    afterCardPlayed(G, playedCard, {
        playerId: actingPlayerId,
        phase: ctx.phase,
        skipWhenPlayed: playedCard.type === 'EVENT',
    });
    announceInitiativeIfChanged(G, hadInitiative);
    yieldAfterPlay(G, actingPlayerId, playedCard, wasResponseWindowOpen);
    G.pendingPlay = undefined;
};

export const applyWound = (
    { G }: LotrMoveContext,
    targetCardId: string,
    count = 1
) => {
    const targetCard = findTargetCard(G, targetCardId);

    if (targetCard) {
        requestWounds(G, targetCard as CardState, count);
    }
};

export const passResponseWindow = ({ G, playerID, events }: LotrMoveContext) => {
    if ((G.threatWoundsToAssign ?? 0) > 0) {
        return 'INVALID_MOVE';
    }
    if (resolveResponsePass(G, playerID) === 'INVALID') {
        return 'INVALID_MOVE';
    }
    flushPendingPhaseAfterResponse(G, events);
};

export const preventPendingEffect = ({ G, playerID }: LotrMoveContext) => {
    if (resolvePreventPending(G, playerID) === 'INVALID') {
        return 'INVALID_MOVE';
    }
};

export const resolveWhenPlayedChoice = (
    { G, ctx, events, playerID }: LotrMoveContext,
    accept: boolean,
    discardedHandIds?: string[],
    chosenTargetId?: string | string[]
) => {
    if (!G.pendingWhenPlayed || G.pendingWhenPlayed.playerId !== playerID) {
        return 'INVALID_MOVE';
    }

    if (accept) {
        if (
            !acceptPendingWhenPlayed(
                G,
                playerID,
                discardedHandIds,
                chosenTargetId
            )
        ) {
            return 'INVALID_MOVE';
        }
    } else {
        declinePendingWhenPlayed(G, playerID);
    }

    // Mort mid-combat (Aragorn Guide…) : clôturer avant de tenter de rouvrir.
    for (const deadId of [...(G.pendingDeadCardIds || [])]) {
        reconcileActiveSkirmishAfterLeave(G, deadId, 'DEATH');
    }

    flushPendingActionYield(G);
    if (
        (ctx.phase === 'assignment' || G.assignmentStep) &&
        !G.pendingWhenPlayed
    ) {
        checkAssignmentProgress(G, ctx, events);
    }
    // Bilbo (début de combat) : rouvrir la fenêtre après le toaster —
    // openSkirmishActionWindow refuse un combat déjà vidé / résolu.
    if (
        G.activeSkirmishId &&
        !G.actionWindow?.isOpen &&
        !G.pendingWhenPlayed &&
        !G.pendingForcedChoice &&
        !G.responseWindow?.isOpen &&
        !G.pendingEvent
    ) {
        openSkirmishActionWindow(G);
    }
};

/** Toaster site début de fellowship : Passer uniquement (Activer = UI → activateAbility). */
export const resolveSiteStartAbilityChoice = (
    { G, events, playerID }: LotrMoveContext,
    accept: boolean
) => {
    if (
        !G.pendingSiteStartAbility ||
        G.pendingSiteStartAbility.playerId !== playerID
    ) {
        return 'INVALID_MOVE';
    }
    // Activer : le plateau lance activateAbility ; on ne touche pas au pending ici.
    if (accept) return;
    if (!declinePendingSiteStartAbility(G, playerID, events)) {
        return 'INVALID_MOVE';
    }
};

/** Toaster « moves to » en regroupement : Activer applique l’effet, Passer ne fait rien. */
export const resolveSiteMoveAbilityChoice = (
    { G, events, playerID }: LotrMoveContext,
    accept: boolean,
    discardedHandIds?: string[],
    chosenEffectTargetIds?: string[]
) => {
    if (
        !G.pendingSiteMoveAbility ||
        G.pendingSiteMoveAbility.playerId !== playerID
    ) {
        return 'INVALID_MOVE';
    }
    const departureContinuation = G.pendingSiteMoveAbility?.fromDeparture
        ? G.pendingSiteDepartureContinuation
        : undefined;
    if (
        !resolvePendingSiteMoveAbility(
            G,
            String(playerID),
            accept,
            events,
            discardedHandIds,
            chosenEffectTargetIds
        )
    ) {
        return 'INVALID_MOVE';
    }
    if (departureContinuation) {
        resumeSiteDepartureContinuation(
            { G, events, playerID: String(playerID) } as LotrMoveContext,
            departureContinuation
        );
    }
};

/** Toaster capacité de phase de site (Shores / Slopes / famille « play… »). */
export const resolveSitePhaseAbilityChoice = (
    { G, playerID }: LotrMoveContext,
    accept: boolean,
    discardedHandIds?: string[],
    chosenTargetId?: string,
    chosenAbilityId?: string
) => {
    if (
        !G.pendingSitePhaseAbility ||
        G.pendingSitePhaseAbility.playerId !== playerID
    ) {
        return 'INVALID_MOVE';
    }
    if (
        !resolvePendingSitePhaseAbility(
            G,
            String(playerID),
            accept,
            discardedHandIds,
            chosenTargetId,
            chosenAbilityId
        )
    ) {
        return 'INVALID_MOVE';
    }
};

/** Buckland : l’Ombre désigne la situation à défausser après avoir joué. */
export const resolveSitePhaseDesignationChoice = (
    { G, playerID }: LotrMoveContext,
    chosenTargetId: string
) => {
    if (
        !G.pendingSitePhaseDesignation ||
        G.pendingSitePhaseDesignation.playerId !== playerID
    ) {
        return 'INVALID_MOVE';
    }
    if (
        !resolvePendingSitePhaseDesignation(
            G,
            String(playerID),
            chosenTargetId
        )
    ) {
        return 'INVALID_MOVE';
    }
};

/** Dol Guldur : FP désigne une situation à défausser. */
export const resolveFpDiscardChoice = (
    { G, playerID }: LotrMoveContext,
    chosenTargetId: string
) => {
    if (
        !G.pendingFpDiscard ||
        G.pendingFpDiscard.playerId !== playerID
    ) {
        return 'INVALID_MOVE';
    }
    if (
        !resolvePendingFpDiscard(G, String(playerID), chosenTargetId)
    ) {
        return 'INVALID_MOVE';
    }
};

/** Southron Commander : FP défausse un dissocié pour empêcher l’affectation. */
export const resolveForceAssignPreventDiscardChoice = (
    { G, playerID }: LotrMoveContext,
    chosenTargetId: string
) => {
    if (
        !G.pendingForceAssignPreventDiscard ||
        G.pendingForceAssignPreventDiscard.playerId !== playerID
    ) {
        return 'INVALID_MOVE';
    }
    if (
        !resolveForceAssignPreventDiscardFn(
            G,
            String(playerID),
            chosenTargetId
        )
    ) {
        return 'INVALID_MOVE';
    }
};

/** Falls of Rauros : le FP place une carte de sa pile de mort hors jeu. */
export const resolveDeadPileRemovalChoice = (
    { G, events, playerID }: LotrMoveContext,
    chosenCardId: string
) => {
    if (
        !G.pendingDeadPileRemoval ||
        G.pendingDeadPileRemoval.playerId !== playerID
    ) {
        return 'INVALID_MOVE';
    }
    if (
        !resolveDeadPileRemoval(
            G,
            String(playerID),
            chosenCardId,
            events
        )
    ) {
        return 'INVALID_MOVE';
    }
};

/** Isengard Ruined : après transfert de suivant — Activer (cible) / Passer. */
export const resolveSiteFollowerTransferAbilityChoice = (
    { G, events, playerID }: LotrMoveContext,
    accept: boolean,
    chosenTargetId?: string
) => {
    if (
        !G.pendingSiteFollowerTransfer ||
        G.pendingSiteFollowerTransfer.playerId !== playerID
    ) {
        return 'INVALID_MOVE';
    }
    if (
        !resolvePendingSiteFollowerTransferAbility(
            G,
            String(playerID),
            accept,
            chosenTargetId,
            events
        )
    ) {
        return 'INVALID_MOVE';
    }
    tryExitStartOfManeuver(G, events);
};

/** Doorway to Doom : assigner une blessure à un de ses personnages. */
export const assignSiteCharacterWoundMove = (
    { G, events, playerID }: LotrMoveContext,
    targetCardId: string
) => {
    if (
        !assignSiteCharacterWound(
            G,
            String(playerID),
            targetCardId,
            events
        )
    ) {
        return 'INVALID_MOVE';
    }
};

export const resolveForcedChoiceMove = (
    { G, ctx, events, playerID }: LotrMoveContext,
    optionIndex: number,
    discardedHandIds?: string[],
    exertTargetIds?: string[]
) => {
    if (!G.pendingForcedChoice || G.pendingForcedChoice.playerId !== playerID) {
        return 'INVALID_MOVE';
    }

    // Coût « To play » : carte encore en main → rejouer avec l’option choisie.
    const resume = G.pendingForcedChoice.resumePlayCard;
    if (resume) {
        const toPlayIndex = resume.toPlayIndices[optionIndex];
        if (typeof toPlayIndex !== 'number') return 'INVALID_MOVE';
        const player = G.players[playerID];
        if (!player?.hand) return 'INVALID_MOVE';
        let cardIndex = resume.cardIndex;
        const atIndex = player.hand[cardIndex];
        if (
            !atIndex ||
            (atIndex.instanceId || atIndex.id) !== resume.cardInstanceId
        ) {
            cardIndex = player.hand.findIndex(
                (c) => (c.instanceId || c.id) === resume.cardInstanceId
            );
        }
        if (cardIndex < 0) return 'INVALID_MOVE';
        G.pendingForcedChoice = undefined;
        if (resume.kind === 'ATTACH' && resume.attachTargetId) {
            return attachCard(
                { G, ctx, events, playerID } as LotrMoveContext,
                cardIndex,
                resume.attachTargetId,
                resume.costTargetId,
                toPlayIndex
            );
        }
        return playCard(
            { G, ctx, events, playerID } as LotrMoveContext,
            cardIndex,
            resume.chosenTargetId,
            resume.toilExertIds,
            resume.discardedHandIds,
            toPlayIndex
        );
    }

    const actingPlayerId = G.pendingForcedChoice.actingPlayerId;
    if (
        !resolveForcedChoice(
            G,
            playerID,
            optionIndex,
            discardedHandIds,
            exertTargetIds
        )
    ) {
        return 'INVALID_MOVE';
    }
    // En attente de défausse main / désignation : ne pas ouvrir d’autre fenêtre.
    if (
        G.pendingForcedChoice?.needsHandDiscard ||
        G.pendingForcedChoice?.needsExertTargets
    ) {
        return;
    }
    // Après choix de site en début de Manœuvre : (re)ouvrir le dual-wait ou enchaîner.
    if (
        ctx.phase === 'startOfManeuver' &&
        G.maneuverStep === 'MANEUVER_START' &&
        !G.pendingForcedChoice
    ) {
        const fpId = G.fpPlayerId || '0';
        const shadowId = fpId === '0' ? '1' : '0';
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
        if (fpDone && shadowDone) {
            G.startOfPhaseState = undefined;
            exitStartOf(events, 'maneuver');
            return;
        }
        G.startOfPhaseState = {
            players: {
                [fpId]: { isDone: fpDone },
                [shadowId]: { isDone: shadowDone },
            },
        };
        setStatus(G, 'MANEUVER_START');
        return;
    }
    // Ouvre la fenêtre d’actions même si une réponse (blessure) s’ouvre ensuite :
    // elle reprendra la priorité, puis la fenêtre d’escarmouche restera prête.
    if (G.activeSkirmishId && !G.actionWindow?.isOpen) {
        openSkirmishActionWindow(G);
        return;
    }
    if (actingPlayerId) {
        yieldPriorityAfterAction(G, actingPlayerId);
    }
};

export const cancelForcedChoiceMove = ({
    G,
    playerID,
}: LotrMoveContext) => {
    if (!cancelForcedChoice(G, playerID)) {
        return 'INVALID_MOVE';
    }
};

export const confirmPendingRevealMove = (
    { G, playerID }: LotrMoveContext,
    discardCardId?: string
) => {
    if (!confirmPendingReveal(G, playerID ?? '0', discardCardId)) {
        return 'INVALID_MOVE';
    }
};

export const orderRevealToBottomMove = (
    { G, playerID }: LotrMoveContext,
    cardId: string
) => {
    if (!chooseRevealBottomOrder(G, playerID ?? '0', cardId)) {
        return 'INVALID_MOVE';
    }
};

export const chooseRevealBonusTargetMove = (
    { G, playerID }: LotrMoveContext,
    cardId: string
) => {
    if (!chooseRevealBonusTarget(G, playerID ?? '0', cardId)) {
        return 'INVALID_MOVE';
    }
};

export const drawCard = (
    { G, ctx, playerID }: LotrMoveContext,
    count: number = 1
) => {
    const targetId = getTargetPlayerId(playerID, ctx);
    const player = G.players[targetId];
    if (!player) return 'INVALID_MOVE';

    const isFellowship = ctx.phase === 'fellowship';
    drawCardsForPlayer(G, player, count, isFellowship);
};

export const reorderFellowship = (
    { G, ctx, playerID }: LotrMoveContext,
    payload: ReorderPayload
) => {
    const targetId = getTargetPlayerId(playerID, ctx);
    const fromIndex = payload?.fromIndex ?? payload?.oldIndex;
    const toIndex = payload?.toIndex ?? payload?.newIndex;

    const player = G.players?.[targetId];
    if (!player || !Array.isArray(player.fellowshipArea)) return;

    const list = player.fellowshipArea;
    if (
        typeof fromIndex !== 'number' ||
        typeof toIndex !== 'number' ||
        fromIndex < 0 ||
        fromIndex >= list.length ||
        toIndex < 0 ||
        toIndex >= list.length ||
        fromIndex === toIndex
    ) {
        return;
    }

    const [movedCard] = list.splice(fromIndex, 1);
    list.splice(toIndex, 0, movedCard);
};

export const confirmEndPhase = ({ G, events }: LotrMoveContext) => {
    if (G.pendingPhaseEnd) {
        G.pendingPhaseEnd = false;
        events?.endPhase?.();
    }
};

export const cleanupPendingDeaths = ({ G }: LotrMoveContext) => {
    const fpId = G.fpPlayerId || '0';
    const shadowId = fpId === '0' ? '1' : '0';
    const killedFpCharacters: CardState[] = [];

    const buryIfDead = (
        card: CardState,
        owner: { deadPile?: CardState[] } | undefined
    ): boolean => {
        const dead = card.isDead || getEffectiveVitality(card, G) <= 0;
        if (!dead) return true;
        if (owner) {
            if (!owner.deadPile) owner.deadPile = [];
            owner.deadPile.push(card);
        }
        return false;
    };

    const fpPlayer = G.players[fpId];
    if (fpPlayer?.fellowshipArea) {
        fpPlayer.fellowshipArea = fpPlayer.fellowshipArea.filter((c) => {
            const keep = buryIfDead(c, fpPlayer);
            if (!keep && (c.type === 'COMPANION' || c.type === 'ALLY')) {
                killedFpCharacters.push(c);
            }
            return keep;
        });
    }

    if (fpPlayer?.supportArea) {
        fpPlayer.supportArea = fpPlayer.supportArea.filter((c) => {
            if (c.type !== 'ALLY' && c.type !== 'COMPANION') return true;
            const keep = buryIfDead(c, fpPlayer);
            if (!keep) killedFpCharacters.push(c);
            return keep;
        });
    }

    const buriedIds: string[] = [];

    G.battlefield = (G.battlefield || []).filter((c) => {
        const remainingVitality = getEffectiveVitality(c, G);
        const dead = c.isDead || remainingVitality <= 0;
        if (dead) {
            const id = c.instanceId || c.id;
            if (id) buriedIds.push(id);
            const shadowPlayer = G.players[shadowId];
            if (shadowPlayer) {
                placeCardIntoDiscardPile(G, shadowId, c);
            }
        }
        return !dead;
    });

    for (const dead of killedFpCharacters) {
        const id = dead.instanceId || dead.id;
        if (id) buriedIds.push(id);
    }

    for (const id of buriedIds) {
        reconcileActiveSkirmishAfterLeave(G, id, 'DEATH');
    }

    // Tous les combats résolus (pas seulement l’actif) : sinon enchaîner sur
    // le suivant avant le timer orpheline l’ancien → séide collé au compagnon.
    pruneResolvedSkirmishes(G);
    G.pendingDeadCardIds = [];
    G.lastWoundedCardIds = [];
    G.lastExertedCardIds = [];
    G.lastHealedCardIds = [];

    if (killedFpCharacters.length > 0) {
        beginThreatWoundAssignment(G);
    }

    // Filet : après enterrement (au cas où la mort n’a pas notifié).
    notifyBoardCardsChanged(G);

    // Après enterrement : Porteur mort sans relève → Ombre gagne.
    checkRingBearerKilledLoss(G);
};

export const assignThreatWound = (
    { G, playerID }: LotrMoveContext,
    targetCardId: string
) => {
    if (G.responseWindow?.isOpen || G.pendingEvent) return 'INVALID_MOVE';

    const remaining = G.threatWoundsToAssign ?? 0;
    if (remaining <= 0) return 'INVALID_MOVE';

    const fpId = G.fpPlayerId || '0';
    if (playerID !== fpId) return 'INVALID_MOVE';

    const companion = livingCompanionsForThreatWounds(G).find(
        (card) => card.id === targetCardId || card.instanceId === targetCardId
    );
    if (!companion) return 'INVALID_MOVE';

    const woundResult = requestWounds(G, companion, 1);
    if (woundResult === 'APPLIED' && !G.responseWindow?.isOpen) {
        appendWoundTakenJournal(G, companion, { source: 'threat' });
    }
    G.threatWoundsToAssign = remaining - 1;

    const left = G.threatWoundsToAssign;
    const stillLiving = livingCompanionsForThreatWounds(G);

    if (left <= 0 || stillLiving.length === 0) {
        G.threatWoundsToAssign = undefined;
        setStatus(G, left > 0 ? 'THREAT_WOUNDS_LOST' : 'THREAT_WOUNDS_DONE');
        return;
    }

    setStatus(G, 'THREAT_WOUNDS_REMAINING', { count: left });
};

export const assignSanctuaryHeal = (
    { G, events, playerID }: LotrMoveContext,
    cardId: string
) => {
    const fpId = G.fpPlayerId || '0';
    if (playerID !== fpId) return 'INVALID_MOVE';
    if (!applySanctuaryHealToCard(G, cardId)) return 'INVALID_MOVE';
    tryOpenHealResponse(G);

    if (sanctuaryHealsFinished(G)) {
        proceedStartOfFellowship(G, events);
        return;
    }

    const left = G.sanctuaryHeal?.remaining ?? 0;
    setStatus(G, 'SANCTUARY_HEAL_REMAINING', { count: left });
};

export const confirmSanctuaryHeals = ({
    G,
    events,
    playerID,
}: LotrMoveContext) => {
    const fpId = G.fpPlayerId || '0';
    if (playerID !== fpId) return 'INVALID_MOVE';
    if (!G.sanctuaryHeal) return 'INVALID_MOVE';
    proceedStartOfFellowship(G, events);
};

export const commonMoves = {
    confirmStartOfPhase,
    passActionWindow,
    passResponseWindow,
    preventPendingEffect,
    attachCard,
    beginPendingPlay,
    cancelPendingPlay,
    playCard,
    playCardFromDiscard,
    playSite,
    applyWound,
    drawCard,
    reorderFellowship,
    confirmEndPhase,
    cleanupPendingDeaths,
    assignThreatWound,
    assignSanctuaryHeal,
    confirmSanctuaryHeals,
    resolveWhenPlayedChoice,
    resolveSiteStartAbilityChoice,
    resolveSiteMoveAbilityChoice,
    resolveSitePhaseAbilityChoice,
    resolveSitePhaseDesignationChoice,
    resolveSiteFollowerTransferAbilityChoice,
    resolveFpDiscardChoice,
    resolveForceAssignPreventDiscardChoice,
    resolveDeadPileRemovalChoice,
    assignSiteCharacterWound: assignSiteCharacterWoundMove,
    resolveForcedChoiceMove,
    cancelForcedChoiceMove,
    confirmPendingRevealMove,
    orderRevealToBottomMove,
    chooseRevealBonusTargetMove,
    ...(process.env.NODE_ENV !== 'production' ? devMoves : {}),
};
