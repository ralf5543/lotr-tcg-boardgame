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
 * CR : seuls compagnons et alliés ont une résistance.
 * Les séides (et le reste) n’en ont pas — un gametext qui cible la
 * résistance ne les concerne pas.
 */
export const cardHasResistance = (
    card: CardState | null | undefined
): boolean => {
    if (!card) return false;
    return card.type === 'COMPANION' || card.type === 'ALLY';
};

export type ResistanceFilterOpts = {
    minResistance?: number;
    maxResistance?: number;
};

/**
 * Filtre « qui a résistance … » — hors séides (pas de caractéristique
 * résistance) et hors tout personnage qui n’en a pas.
 */
export const matchesResistanceFilter = (
    card: CardState,
    burdens: number = 0,
    opts: ResistanceFilterOpts,
    G?: GameState
): boolean => {
    const hasMin = typeof opts.minResistance === 'number';
    const hasMax = typeof opts.maxResistance === 'number';
    if (!hasMin && !hasMax) return true;
    if (!cardHasResistance(card)) return false;
    const res = getEffectiveResistance(card, burdens, G);
    if (hasMin && res < (opts.minResistance as number)) return false;
    if (hasMax && res > (opts.maxResistance as number)) return false;
    return true;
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
    // Séides / hors compagnon|allié : pas de caractéristique résistance.
    if (!cardHasResistance(card)) return 0;
    let resistance = Number(card.resistance) || 6;
    if (card.attachments) {
        card.attachments.forEach((att) => {
            if (att.resistance) {
                resistance += Number(att.resistance);
            }
        });
    }
    resistance -= burdens;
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