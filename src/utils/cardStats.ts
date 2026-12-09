import type { CardState, GameState } from '../game/types';
import { getCalculatedStrength } from '../game/logic/stats/statCalculator';
import {
    getWhileResistanceBonus,
    getWhileVitalityBonus,
} from '../game/logic/stats/mechanics/whileModifier';

/**
 * 1. Vitalité Maximale (Base + Attachments [+ passifs While si G])
 */
export const getMaxVitality = (card: CardState, G?: GameState): number => {
    let max = Number(card.vitality) || 0;
    if (card.attachments) {
        card.attachments.forEach((att) => {
            if (att.vitality) {
                max += Number(att.vitality);
            }
        });
    }
    if (G) {
        max += getWhileVitalityBonus(G, card);
    }
    return max;
};

/**
 * 2. Vitalité Effective / PV restants (Max - Wounds)
 */
export const getEffectiveVitality = (
    card: CardState,
    G?: GameState
): number => {
    if (!card) return 0;
    const wounds = Number(card.wounds) || 0;
    return Math.max(0, getMaxVitality(card, G) - wounds);
};

/**
 * Personnage « exhaust » (CR) : 1 vitalité restante (pas mort).
 * Un personnage à 0 est mort, pas exhaust.
 */
export const isExhausted = (card: CardState, G?: GameState): boolean => {
    if (!card || card.isDead) return false;
    return getEffectiveVitality(card, G) === 1;
};

/**
 * 4. Force Effective (Base + Attachments)
 */
/**
 * Calcule la force effective d'une carte.
 * Si G est fourni, prend en compte l'état global du jeu (Escarmouches, Hunter, TempModifiers).
 * Si G n'est pas fourni, retombe automatiquement sur (Base + Attachments).
 */
export const getEffectiveStrength = (card: CardState, G?: GameState): number => {
    return getCalculatedStrength(G, card);
};

/**
 * 5. Résistance Effective (Base + Attachments - Burdens [+ passifs While si G])
 */
export const getEffectiveResistance = (
    card: CardState,
    burdens: number = 0,
    G?: GameState
): number => {
    if (!card) return 0;
    let resistance = Number(card.resistance) || 6;
    if (card.attachments) {
        card.attachments.forEach((att) => {
            if (att.resistance) {
                resistance += Number(att.resistance);
            }
        });
    }
    if (card.type === 'COMPANION' || card.type === 'ALLY') {
        resistance -= burdens;
    }
    if (G) {
        resistance += getWhileResistanceBonus(G, card);
        const cardId = card.instanceId || card.id;
        if (cardId && G.tempModifiers) {
            for (const mod of G.tempModifiers) {
                if (mod.targetCardId !== cardId) continue;
                if (mod.stat !== 'RESISTANCE') continue;
                resistance += mod.value;
            }
        }
    }
    return Math.max(0, resistance);
};