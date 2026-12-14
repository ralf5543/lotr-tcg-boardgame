// src/game/engine/validations/checkPhases.ts

import type { CardState } from '../../types';
import { getKeywordValue } from '../keywords/keywordUtils';
import { isSkirmishActionForbidden } from '../../logic/skirmishActionRestrictions';

export interface ValidationContext {
    G: any;
    ctx: { phase?: string; currentPlayer?: string };
    playerID: string;
}

export function checkPhases(
    card: CardState,
    context: ValidationContext
): { valid: boolean; reason?: string } {
    const { ctx, playerID, G } = context;
    const currentPhase = (ctx.phase || '').toUpperCase();
    const fpPlayerId = G.fpPlayerId || '0';

    // 1. Vérification du Rôle Joueur (Free People vs Shadow)
    if (card.kind === 'FREE_PEOPLE') {
        if (playerID !== fpPlayerId) {
            return {
                valid: false,
                reason: 'Seul le joueur des Peuples Libres peut jouer cette carte.',
            };
        }
    } else if (card.kind === 'SHADOW') {
        if (playerID === fpPlayerId) {
            return {
                valid: false,
                reason: "Seul le joueur de l'Ombre peut jouer cette carte.",
            };
        }
    }

    // 2. RÈGLE D'ÉQUIVALENCE MUSTER POUR START_OF_REGROUP
    if (currentPhase === 'START_OF_REGROUP') {
        const hasMuster = getKeywordValue(card, 'MUSTER') >= 0;
        if (hasMuster) {
            return { valid: true };
        }
    }

    // 3. ÉVÉNEMENTS (utilisent le champ "phases" pour la pose)
    if (card.type === 'EVENT') {
        if (Array.isArray(card.phases) && card.phases.length > 0) {
            const allowedPhases = card.phases.map((p) => p.toUpperCase());
            if (
                allowedPhases.includes('RESPONSE') &&
                G.responseWindow?.isOpen
            ) {
                return { valid: true };
            }
            // Exception papier (« you may … to play this event during the X
            // phase ») : ability avec `phases: [X]` sans élargir le bandeau Class.
            const exceptionPhases = (card.abilities || [])
                .flatMap((ability) => ability.phases || [])
                .map((p) => String(p).toUpperCase())
                .filter(
                    (p) =>
                        p &&
                        p !== 'RESPONSE' &&
                        !p.startsWith('START_OF_') &&
                        !allowedPhases.includes(p)
                );
            if (
                !allowedPhases.includes(currentPhase) &&
                !exceptionPhases.includes(currentPhase)
            ) {
                return {
                    valid: false,
                    reason: `Cet Événement ne peut être joué qu'en phase : ${card.phases.join(', ')}.`,
                };
            }
        }
        if (
            currentPhase === 'ASSIGNMENT' &&
            G.assignmentStep !== 'ACTIONS'
        ) {
            return {
                valid: false,
                reason: 'Les événements d’affectation se jouent avant l’attribution des séides.',
            };
        }
        if (currentPhase === 'SKIRMISH' && !G.activeSkirmishId) {
            return {
                valid: false,
                reason: 'Choisissez d’abord un combat avant de jouer un événement de combat.',
            };
        }
        if (
            currentPhase === 'SKIRMISH' &&
            isSkirmishActionForbidden(G, playerID, 'EVENT')
        ) {
            return {
                valid: false,
                reason: 'Les événements de combat sont interdits pour le moment.',
            };
        }
        return { valid: true };
    }

    // 4. CAPACITÉS / ACTIONS SUR CARTE EN JEU (utilisent "actionPhases")
    // ⚠️ Ne s'applique que si la carte est DÉJÀ en jeu (activation d'effet)
    if (
        card.inPlay &&
        Array.isArray(card.actionPhases) &&
        card.actionPhases.length > 0
    ) {
        const allowedActionPhases = card.actionPhases.map((p) =>
            p.toUpperCase()
        );
        if (!allowedActionPhases.includes(currentPhase)) {
            return {
                valid: false,
                reason: `Cette capacité ne peut être activée qu'en phase : ${card.actionPhases.join(', ')}.`,
            };
        }
    }

    // 5. POSE DE CARTES PERMANENTES DEPUIS LA MAIN (!card.inPlay)
    if (!card.inPlay) {
        if (card.kind === 'FREE_PEOPLE' && currentPhase !== 'FELLOWSHIP') {
            return {
                valid: false,
                reason: 'Les cartes Peuples Libres se jouent en phase de compagnie.',
            };
        }

        if (card.kind === 'SHADOW' && currentPhase !== 'SHADOW') {
            return {
                valid: false,
                reason: "Les cartes de l'Ombre se jouent en phase d'Ombre (Shadow).",
            };
        }
    }

    // Si tout est OK côté phase, on valide la phase (canPlayCard prendra le relais pour la destination)
    return { valid: true };
}
