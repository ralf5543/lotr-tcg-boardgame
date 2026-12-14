import type { GameState } from '../types';
import { cancelForcedChoice } from '../engine/abilities/startOfSkirmish';
import { declinePendingWhenPlayed } from '../engine/abilities/whenPlayed';
import { declinePendingSiteStartAbility } from './siteStartAbility';
import { resolvePendingSiteMoveAbility } from './siteMoveAbility';
import { resolvePendingSitePhaseAbility } from './sitePhaseAbility';
import { clearActionableFlags } from '../../utils/clearActionableFlags';
import { waitingOnOpponentStartOfRegroup } from './startOfRegroupDual';

type PhaseEvents = { setPhase?: (phase: string) => void };

/**
 * Prompt qui exige une décision avant toute autre action de jeu.
 * Le joueur désigné peut résoudre ce prompt ; l’adversaire est bloqué
 * (toaster « En attente de… ») — chrome UI seulement.
 */
function activeDecisionOwnerId(G: GameState): string | null {
    if (G.pendingForcedChoice?.playerId != null) {
        return String(G.pendingForcedChoice.playerId);
    }
    if (G.pendingFpDiscard?.playerId != null) {
        return String(G.pendingFpDiscard.playerId);
    }
    if (
        G.pendingWhenPlayed?.playerId != null &&
        !G.pendingWhenPlayed.fromSite
    ) {
        // When-played optionnel : le propriétaire décide ; l’autre attend.
        return String(G.pendingWhenPlayed.playerId);
    }
    if (G.pendingReveal?.playerId != null) {
        return String(G.pendingReveal.viewerId || G.pendingReveal.playerId);
    }
    if (G.responseWindow?.isOpen && G.responseWindow.activePlayerId != null) {
        return String(G.responseWindow.activePlayerId);
    }
    if (G.pendingDeadPileRemoval?.playerId != null) {
        return String(G.pendingDeadPileRemoval.playerId);
    }
    if (G.pendingSiteCharacterWounds?.playerId != null) {
        return String(G.pendingSiteCharacterWounds.playerId);
    }
    return null;
}

/**
 * Obligation / décision en cours : bloque le joueur qui doit répondre
 * (autres actions) **et** l’adversaire (aucune action de jeu).
 * Les moves de résolution du prompt (choix forcé, défausse FP…) ne passent
 * pas par ici.
 */
export function mandatoryPromptBlocksActor(
    G: GameState,
    playerID: string
): string | null {
    const pid = String(playerID);

    // Début de ralliement : dual parallèle — on ne bloque que le joueur
    // qui a TOUT fini de son côté pendant que l’autre agit encore.
    if (waitingOnOpponentStartOfRegroup(G, pid)) {
        return 'En attente d’une décision adverse.';
    }

    const ownerId = activeDecisionOwnerId(G);
    if (!ownerId) return null;

    if (ownerId === pid) {
        // Choix forcé non annulable : pas d’autre action tant que non résolu.
        const forced = G.pendingForcedChoice;
        if (forced && !forced.cancelable) {
            return 'Résolvez d’abord le choix en cours.';
        }
        if (G.pendingFpDiscard) {
            return 'Résolvez d’abord le choix en cours.';
        }
        if (G.pendingDeadPileRemoval) {
            return 'Résolvez d’abord le choix en cours.';
        }
        if (G.pendingSiteCharacterWounds) {
            return 'Assignez d’abord les blessures du site.';
        }
        if (G.pendingReveal) {
            return 'Résolvez d’abord la révélation en cours.';
        }
        // When-played / réponse optionnelle / choix annulable : on laisse
        // dismissOwnOptionalPromptsAsPass gérer si le joueur agit ailleurs.
        return null;
    }

    // Adversaire : aucune action de jeu pendant la décision.
    return 'En attente d’une décision adverse.';
}

/**
 * Toasters / prompts optionnels « à soi » : les traiter comme Passer / Annuler
 * quand le joueur agit ailleurs (autre carte, autre capacité).
 *
 * Ne touche pas aux obligations (réponse formelle, choix forcé non annulable,
 * blessures à assigner…).
 */
export function dismissOwnOptionalPromptsAsPass(
    G: GameState,
    playerID: string,
    events?: PhaseEvents
): void {
    const pid = String(playerID);

    if (G.pendingPlay?.playerId === pid) {
        G.pendingPlay = undefined;
    }

    if (G.pendingWhenPlayed?.playerId === pid) {
        declinePendingWhenPlayed(G, pid);
    }

    if (G.pendingSiteStartAbility?.playerId === pid) {
        declinePendingSiteStartAbility(G, pid, events);
    }

    if (G.pendingSiteMoveAbility?.playerId === pid) {
        resolvePendingSiteMoveAbility(G, pid, false, events);
    }

    if (G.pendingSitePhaseAbility?.playerId === pid) {
        resolvePendingSitePhaseAbility(G, pid, false);
    }

    if (
        G.pendingForcedChoice?.cancelable &&
        G.pendingForcedChoice.playerId === pid
    ) {
        cancelForcedChoice(G, pid);
    }
}

/**
 * Entrée de phase (startOf* ou phase jouable) : coupe les restes d’interaction
 * de la phase précédente. Chaque onBegin rouvre ce dont il a besoin (AW, dual-wait…).
 *
 * Ne vide pas une fenêtre de réponse / file de blessures encore vivante
 * (fin de phase normalement bloquée tant qu’elles tournent).
 */
export function clearStaleInteractionOnPhaseEntry(G: GameState): void {
    G.actionWindow = undefined;
    G.pendingPlay = undefined;
    G.pendingWhenPlayed = undefined;
    G.pendingYouPlayQueue = undefined;
    G.pendingSiteStartAbility = undefined;
    G.pendingSiteMoveAbility = undefined;
    G.pendingSitePhaseAbility = undefined;
    G.pendingSitePhaseDesignation = undefined;
    G.pendingSiteFollowerTransfer = undefined;
    G.pendingFpDiscard = undefined;
    G.pendingSiteDepartureContinuation = undefined;
    G.pendingReveal = undefined;
    // Choix forcé d’une phase précédente (ne devrait plus être là).
    if (G.pendingForcedChoice) {
        G.pendingForcedChoice = undefined;
    }
    clearActionableFlags(G);
}
