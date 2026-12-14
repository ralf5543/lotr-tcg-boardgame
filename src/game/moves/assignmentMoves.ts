import type { CardState, LotrMoveContext } from '../types';
import { setStatus } from '../../i18n/status';
import {
    applyAmbushTwilight,
    beginShadowAssignment,
    canCompanionBeAssigned,
    checkAssignmentProgress,
    getAssignableMinionCapacity,
    getSiteMaxMinionsPerSkirmish,
    getUnassignedMinions,
} from '../logic/assignment';
import {
    resolveWhenAssigned,
    resolveWhenFpAssignsTo,
} from '../engine/abilities/whenAssigned';
import { appendJournalNotice } from '../logic/journal';
import { findUniqueCardByTargetId } from '../engine/abilities/designation';
import { getCardText } from '../../utils/i18n';
import { mandatoryPromptBlocksActor } from '../logic/interactionCleanup';

export const assignMinion = (
    { G, ctx, playerID, events }: LotrMoveContext,
    minionId: string,
    companionId: string
) => {
    const fpId = G.fpPlayerId || '0';
    const isFP = playerID === fpId;
    const isShadow = playerID !== fpId;

    if (mandatoryPromptBlocksActor(G, String(playerID))) {
        return 'INVALID_MOVE';
    }

    if (G.assignmentStep !== 'FP_ASSIGN' && G.assignmentStep !== 'SHADOW_ASSIGN') {
        return 'INVALID_MOVE';
    }
    if (G.assignmentStep === 'FP_ASSIGN' && !isFP) return 'INVALID_MOVE';
    if (G.assignmentStep === 'SHADOW_ASSIGN' && !isShadow) return 'INVALID_MOVE';

    // ⚔️ Sécurité : Vérifie que le séide est bien éligible pour CETTE passe d'assignation
    // (En passe Acharnée, seuls les séides FIERCE non encore assignés dans cette passe sont renvoyés)
    const availableMinions = getUnassignedMinions(G);
    const isMinionEligible = Boolean(
        findUniqueCardByTargetId(availableMinions, minionId)
    );

    if (!isMinionEligible) {
        console.warn(
            `[ASSIGNMENT MOVE] Assignation refusée : le séide ${minionId} n'est pas disponible ou non-FIERCE en passe Acharnée (isFierceAssignment = ${G.isFierceAssignment}).`
        );
        return 'INVALID_MOVE';
    }

    // instanceId d’abord — deux Frodon (même id imprimé) ne doivent pas se confondre.
    const compCard = findUniqueCardByTargetId(
        G.players[fpId]?.fellowshipArea || [],
        companionId
    );
    const minionCard = findUniqueCardByTargetId(
        G.battlefield || [],
        minionId
    );

    if (!compCard) return 'INVALID_MOVE';
    if (!canCompanionBeAssigned(compCard)) return 'INVALID_MOVE';
    if (
        minionCard?.cannotBeAssignedToSkirmish &&
        !minionCard.suppressCharacterPlayRestrictionsUntil
    ) {
        return 'INVALID_MOVE';
    }

    // Toujours l’instance : ne jamais retomber sur l’id imprimé (copies non uniques).
    const resolvedCompanionId = compCard.instanceId || compCard.id;
    const resolvedMinionId =
        (minionCard?.instanceId || minionCard?.id || minionId) as string;

    const existingSkirmish = G.skirmishes.find(
        (s) =>
            s.companionId === resolvedCompanionId ||
            s.companionId === companionId
    );

    // Capacité : Defender +X, plafonnée par le site (Caras = 1 pour FP et Ombre).
    const siteCap = getSiteMaxMinionsPerSkirmish(G);
    const maxCapacity =
        siteCap != null
            ? siteCap
            : isFP
              ? getAssignableMinionCapacity(compCard, G)
              : Number.POSITIVE_INFINITY;

    if (
        Number.isFinite(maxCapacity) &&
        existingSkirmish &&
        existingSkirmish.minionIds.length >= maxCapacity &&
        !existingSkirmish.minionIds.includes(resolvedMinionId) &&
        !existingSkirmish.minionIds.includes(minionId)
    ) {
        return 'INVALID_MOVE';
    }

    G.skirmishes.forEach((s) => {
        s.minionIds = s.minionIds.filter(
            (id) => id !== minionId && id !== resolvedMinionId
        );
    });

    if (existingSkirmish) {
        if (
            !existingSkirmish.minionIds.includes(resolvedMinionId) &&
            !existingSkirmish.minionIds.includes(minionId)
        ) {
            existingSkirmish.minionIds.push(resolvedMinionId);
        }
    } else {
        G.skirmishes.push({
            id: `skirmish_${resolvedCompanionId}`,
            companionId: resolvedCompanionId,
            minionIds: [resolvedMinionId],
        });
    }

    G.skirmishes = G.skirmishes.filter((s) => s.minionIds.length > 0);

    const ambushAdded = applyAmbushTwilight(G, minionCard, isFP);

    if (minionCard) {
        const companionForAssign = (
            (compCard as { card?: CardState }).card || compCard
        ) as CardState;
        resolveWhenAssigned(
            G,
            minionCard as CardState,
            isFP ? 'FREE_PEOPLE' : 'SHADOW',
            companionForAssign
        );
        if (isFP) {
            resolveWhenFpAssignsTo(
                G,
                companionForAssign,
                minionCard as CardState
            );
        }
    }

    const compCardState =
        (compCard as { card?: CardState }).card || compCard;
    const minionCardState =
        (minionCard as { card?: CardState } | undefined)?.card || minionCard;

    const compName = compCardState
        ? getCardText(compCardState, 'fr').title || 'le compagnon'
        : 'le compagnon';

    const minionName = minionCardState
        ? getCardText(minionCardState, 'fr').title || 'Le séide'
        : 'Le séide';

    let assignBoost: number | undefined;
    if (isFP && minionCard) {
        for (const ab of (minionCard as CardState).abilities || []) {
            if (ab.trigger?.type !== 'WHEN_ASSIGNED') continue;
            const boost = ab.effects?.find((e) => e.type === 'ADD_TEMP_STAT');
            if (boost && boost.type === 'ADD_TEMP_STAT') {
                assignBoost = boost.value;
                break;
            }
        }
    }
    if (ambushAdded > 0) {
        appendJournalNotice(G, 'ASSIGNED_AMBUSH', {
            minion: minionName,
            companion: compName,
            twilight: ambushAdded,
        });
    } else if (assignBoost != null) {
        appendJournalNotice(G, 'ASSIGNED_STRENGTH', {
            minion: minionName,
            companion: compName,
            bonus: assignBoost,
        });
    } else {
        appendJournalNotice(G, 'ASSIGNED', {
            minion: minionName,
            companion: compName,
        });
    }
    if (ambushAdded > 0) {
        setStatus(G, 'ASSIGNED_AMBUSH', {
            minion: minionName,
            companion: compName,
            twilight: ambushAdded,
        });
    } else if (assignBoost != null) {
        setStatus(G, 'ASSIGNED_STRENGTH_BONUS', {
            minion: minionName,
            companion: compName,
            bonus: assignBoost,
        });
    } else {
        setStatus(G, 'ASSIGNED', {
            minion: minionName,
            companion: compName,
        });
    }

    checkAssignmentProgress(G, ctx, events);
};

export const yieldAssignmentToShadow = ({
    G,
    playerID,
    events,
}: LotrMoveContext) => {
    const fpId = G.fpPlayerId || '0';
    if (mandatoryPromptBlocksActor(G, String(playerID))) {
        return 'INVALID_MOVE';
    }
    if (playerID !== fpId) return 'INVALID_MOVE';
    if (G.assignmentStep !== 'FP_ASSIGN') return 'INVALID_MOVE';

    if (getUnassignedMinions(G).length === 0) {
        return 'INVALID_MOVE';
    }

    appendJournalNotice(G, 'YIELD_ASSIGNMENT_TO_SHADOW');
    beginShadowAssignment(G, events, 'ASSIGNMENT_YIELD_TO_SHADOW');
};

/** Ombre : laisse des séides hors combat et passe à la phase de combat. */
export const passShadowAssignment = ({
    G,
    playerID,
    events,
}: LotrMoveContext) => {
    const fpId = G.fpPlayerId || '0';
    if (String(playerID) === String(fpId)) return 'INVALID_MOVE';
    if (G.assignmentStep !== 'SHADOW_ASSIGN') return 'INVALID_MOVE';

    G.assignmentStep = 'COMPLETED';
    const leftover = getUnassignedMinions(G).length;
    if (leftover > 0) {
        appendJournalNotice(G, 'SHADOW_LEFT_UNASSIGNED', { count: leftover });
    } else {
        appendJournalNotice(G, 'ASSIGNMENT_DONE');
    }
    // Pas de setStatus récit : le bandeau doit afficher la consigne de combat.
    G.statusNotice = null;
    G.statusMessage = '';
    events?.endPhase?.();
};

export const assignmentMoves = {
    assignMinion,
    yieldAssignmentToShadow,
    passShadowAssignment,
};