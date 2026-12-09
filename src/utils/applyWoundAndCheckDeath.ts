import type { GameState, CardState } from '../game/types';
import { canCardTakeWound } from '../game/logic/sites';
import { notifyBoardCardsChanged } from '../game/logic/boardPassives';
import {
    getSkirmishWoundLimit,
    skirmishWoundsTaken,
} from '../game/logic/skirmishWoundLimit';
import { getEffectiveVitality } from './cardStats';

function enqueueCharacterDeath(G: GameState, card: CardState): void {
    const cardId = card.instanceId || card.id;
    if (!cardId) return;
    if (!G.pendingDeathQueue) G.pendingDeathQueue = [];
    if (!G.pendingDeathQueue.includes(cardId)) {
        G.pendingDeathQueue.push(cardId);
    }
    // Maraudeurs / Balrog… : mort = plus spotable → rescan immédiat.
    notifyBoardCardsChanged(G);
}

/**
 * Applique une mort directe par submersion (overwhelm).
 * Ne modifie PAS le compteur de blessures (card.wounds).
 * La carte reste en jeu jusqu’à `cleanupPendingDeaths` (anim).
 */
export const applyOverwhelmAndCheckDeath = (
    G: GameState,
    card: CardState
): void => {
    if (!card) return;

    const cardId = card.instanceId || card.id;

    // 1. Enregistrer l'ID pour déclencher le son et l'animation de baffe
    if (!G.lastWoundedCardIds) G.lastWoundedCardIds = [];
    if (cardId && !G.lastWoundedCardIds.includes(cardId)) {
        G.lastWoundedCardIds.push(cardId);
    }

    // 2. Marqueurs d'état pour le moteur de jeu et l'UI CSS
    card.isDead = true;
    card.isOverwhelmed = true;

    if (!G.pendingDeadCardIds) G.pendingDeadCardIds = [];
    if (cardId && !G.pendingDeadCardIds.includes(cardId)) {
        G.pendingDeadCardIds.push(cardId);
    }
    enqueueCharacterDeath(G, card);
};

/**
 * Tue un personnage (KILL) sans le retirer tout de suite du plateau —
 * même pipeline visuel que blessure fatale / submersion.
 */
export const applyKillAndCheckDeath = (
    G: GameState,
    card: CardState
): boolean => {
    if (!card || card.isDead) return false;
    const cardId = card.instanceId || card.id;
    if (!cardId) return false;

    if (!G.lastWoundedCardIds) G.lastWoundedCardIds = [];
    if (!G.lastWoundedCardIds.includes(cardId)) {
        G.lastWoundedCardIds.push(cardId);
    }

    card.isDead = true;
    if (!G.pendingDeadCardIds) G.pendingDeadCardIds = [];
    if (!G.pendingDeadCardIds.includes(cardId)) {
        G.pendingDeadCardIds.push(cardId);
    }
    enqueueCharacterDeath(G, card);
    return true;
};

export type ApplyWoundOptions = {
    /**
     * Affaiblissement : pose un jeton de blessure mais n’est **pas**
     * « takes a wound » (Promise Keeping, etc.).
     */
    fromExert?: boolean;
};

/**
 * Inflige N blessures dans G, enregistre les identifiants pour l'animation visuelle
 * et marque la carte si le coup est fatal.
 */
export const applyWoundAndCheckDeath = (
    G: GameState,
    card: CardState,
    woundsCount = 1,
    options?: ApplyWoundOptions
): boolean => {
    if (!card) return false;

    // Affaiblissement ≠ « takes a wound » (Uplands, etc. ne bloquent pas l’exert).
    if (!options?.fromExert && !canCardTakeWound(G, card)) {
        return false;
    }

    // Plafond par escarmouche (Armure de Pippin) : tronquer au reste
    // autorisé. Un affaiblissement n’est pas « prendre une blessure ».
    if (!options?.fromExert && woundsCount > 0) {
        const limit = getSkirmishWoundLimit(G, card);
        if (limit !== null && G.activeSkirmishId) {
            const already = skirmishWoundsTaken(card, G.activeSkirmishId);
            const allowed = Math.max(0, limit - already);
            if (allowed <= 0) return false;
            woundsCount = Math.min(woundsCount, allowed);
        }
    }

    // 1. Infliger les blessures sur la carte
    card.wounds = (card.wounds || 0) + woundsCount;
    if (!options?.fromExert && woundsCount > 0 && G.activeSkirmishId) {
        const already = skirmishWoundsTaken(card, G.activeSkirmishId);
        card.skirmishWounds = {
            skirmishId: G.activeSkirmishId,
            count: already + woundsCount,
        };
    }

    const cardId = card.instanceId || card.id;

    // 2. Marquer l'ID pour l'animation d'impact dans React
    if (!G.lastWoundedCardIds) G.lastWoundedCardIds = [];
    if (cardId && !G.lastWoundedCardIds.includes(cardId)) {
        G.lastWoundedCardIds.push(cardId);
    }

    // 2b. Réponses « each time … takes a wound » (Promise Keeping…)
    // Pas pour un affaiblissement (exert ≠ blessure).
    if (cardId && woundsCount > 0 && !options?.fromExert) {
        if (!G.takesWoundQueue) G.takesWoundQueue = [];
        const skirmishId = G.activeSkirmishId;
        for (let i = 0; i < woundsCount; i++) {
            G.takesWoundQueue.push({
                targetId: cardId,
                ...(skirmishId ? { skirmishId } : {}),
            });
        }
    }

    // 3. Vitalité calculée (base + attachements + While)
    const effectiveVitality = getEffectiveVitality(card, G);

    const isDead = effectiveVitality <= 0;

    // 4. Si la carte meurt, marquer le flag et alimenter pendingDeadCardIds
    if (isDead) {
        card.isDead = true;
        if (!G.pendingDeadCardIds) G.pendingDeadCardIds = [];
        if (cardId && !G.pendingDeadCardIds.includes(cardId)) {
            G.pendingDeadCardIds.push(cardId);
        }
        enqueueCharacterDeath(G, card);
    }

    return isDead;
};
