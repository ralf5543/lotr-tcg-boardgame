// src/game/engine/canUseAbility.ts

import type { CardState, GameState } from '../types';
import { findInPlayCardOwnerId } from '../../utils/cardUtils';
import { isCardActive } from '../logic/activeCards';
import { getKeywordValue } from './keywords/keywordUtils';
import { canActInActionWindow } from './actionWindow';
import {
    abilityMatchesPhase,
    collectProjectedAbilities,
} from './abilities/collectAbilities';
import { canPayAbilityCost } from './abilities/payAbilityCost';
import { abilityHasLegalEffectTarget } from './abilities/designation';
import { abilityMeetsPlayRestrictions } from './abilities/abilityRestrictions';
import {
    abilityMatchesTrigger,
    isResponseWindowOpen,
    responseAbilityStillAvailable,
} from './responseWindow';
import { areBearerSpecialAbilitiesForbidden } from '../logic/specialAbilityRestrictions';
import { mandatoryPromptBlocksActor } from '../logic/interactionCleanup';
export interface ValidationContext {
    G: GameState;
    ctx: { phase?: string; currentPlayer?: string };
    playerID: string;
}

export interface ValidationResult {
    valid: boolean;
    reason?: string;
}

/**
 * Vérifie si une carte DÉJÀ EN JEU (ou un attachement) peut utiliser un effet / capacité / mot-clé.
 */
export function canUseAbility(
    card: CardState,
    context: ValidationContext
): ValidationResult {
    const { ctx, playerID, G } = context;
    const rawPhase = ctx.phase || '';
    const currentPhase = rawPhase.toUpperCase();
    // camelCase boardgame.io ("startOfRegroup") → SNAKE_CASE ("START_OF_REGROUP")
    const normalizedPhase = rawPhase
        .replace(/([a-z])([A-Z])/g, '$1_$2')
        .toUpperCase();

    // 0. Carte inactive (soutien FP adverse, situations Ombre du FP…)
    if (
        card.kind !== 'SITE' &&
        card.type !== 'SITE' &&
        findInPlayCardOwnerId(G, card) != null &&
        !isCardActive(G, card)
    ) {
        return {
            valid: false,
            reason: 'Cette carte est inactive ce tour.',
        };
    }

    // 1. Contrôle du joueur (Peuples Libres vs Ombre)
    const pid = String(playerID);
    const fpId = String(G.fpPlayerId || '0');
    if (card.kind === 'FREE_PEOPLE' && pid !== fpId) {
        return {
            valid: false,
            reason: 'Seul le joueur des Peuples Libres peut utiliser cette capacité.',
        };
    }
    if (card.kind === 'SHADOW' && pid === fpId) {
        return {
            valid: false,
            reason: "Seul le joueur de l'Ombre peut utiliser cette capacité.",
        };
    }
    // Propriétaire de zone : pas activer la situation adverse dans *sa*
    // zone. Exception : attachement / condition Ombre sur un hôte FP
    // (Désertion…) — le kind règle déjà qui peut l’activer.
    if (card.kind !== 'SITE' && card.type !== 'SITE') {
        const zoneOwnerId = findInPlayCardOwnerId(G, card);
        if (zoneOwnerId != null && String(zoneOwnerId) !== pid) {
            const shadowId = fpId === '0' ? '1' : '0';
            const crossFactionAttach =
                (card.kind === 'SHADOW' && pid === shadowId) ||
                (card.kind === 'FREE_PEOPLE' && pid === fpId);
            if (!crossFactionAttach) {
                return {
                    valid: false,
                    reason: 'Cette carte appartient à l’adversaire.',
                };
            }
        }
    }
    // Site : FP par défaut ; Ombre si capacité de phase jouable (Shadow /
    // Skirmish / Maneuver / Regroup…) — pas le début de fellowship.
    if (card.kind === 'SITE' || card.type === 'SITE') {
        if (pid !== fpId) {
            const shadowUsable = (card.abilities || []).some((ability) => {
                if (!abilityMatchesPhase(ability, rawPhase)) return false;
                const phases = (ability.phases || []).map((p) =>
                    p.toUpperCase()
                );
                if (
                    phases.some(
                        (p) =>
                            p === 'START_OF_FELLOWSHIP' ||
                            p === 'FELLOWSHIP' ||
                            p === 'START_OF_MANEUVER'
                    )
                ) {
                    return false;
                }
                return true;
            });
            if (!shadowUsable) {
                return {
                    valid: false,
                    reason: 'Aucune capacité de site utilisable par l’Ombre ici.',
                };
            }
        }
    }

    // Sauron’s Gaze : pas de capacités spéciales du porteur pour le FP.
    if (areBearerSpecialAbilitiesForbidden(G, card, pid)) {
        return {
            valid: false,
            reason:
                'Le joueur des Peuples Libres ne peut pas utiliser les capacités spéciales de ce porteur.',
        };
    }

    // Blessures de menaces : rien d’autre tant que le FP n’a pas fini d’assigner.
    if ((G.threatWoundsToAssign ?? 0) > 0) {
        return {
            valid: false,
            reason: 'Assignez d’abord les blessures des menaces.',
        };
    }

    if (G.pendingSiteCharacterWounds) {
        return {
            valid: false,
            reason: 'Assignez d’abord les blessures du site.',
        };
    }

    const mandatoryBlock = mandatoryPromptBlocksActor(G, pid);
    if (mandatoryBlock) {
        return { valid: false, reason: mandatoryBlock };
    }

    if (isResponseWindowOpen(G)) {
        if (!canActInActionWindow(G, pid)) {
            return {
                valid: false,
                reason: "Ce n'est pas à vous de répondre.",
            };
        }
        const ownMatch = (card.abilities || []).some(
            (ability) =>
                abilityMatchesPhase(ability, 'RESPONSE') &&
                responseAbilityStillAvailable(G, card, ability) &&
                abilityMatchesTrigger(ability, G.pendingEvent, card, G) &&
                canPayAbilityCost(G, card, ability.cost)
        );
        if (ownMatch) return { valid: true };

        const attachmentMatch = (card.attachments || []).some((att) =>
            (att.abilities || []).some(
                (ability) =>
                    abilityMatchesPhase(ability, 'RESPONSE') &&
                    responseAbilityStillAvailable(G, att, ability) &&
                    abilityMatchesTrigger(ability, G.pendingEvent, att, G) &&
                    canPayAbilityCost(G, att, ability.cost)
            )
        );
        if (attachmentMatch) return { valid: true };

        const projectedMatch = collectProjectedAbilities(G, card).some(
            ({ source, ability }) =>
                abilityMatchesPhase(ability, 'RESPONSE') &&
                responseAbilityStillAvailable(G, source, ability) &&
                abilityMatchesTrigger(ability, G.pendingEvent, source, G) &&
                canPayAbilityCost(G, source, ability.cost)
        );
        if (projectedMatch) return { valid: true };
        return {
            valid: false,
            reason: 'Aucune réponse éligible sur cette carte.',
        };
    }

    // 2. Mot-clé MUSTER (halo UI / main) — pas une capacité activateAbility.
    // Le dual-wait début de ralliement ignore ce cas (hasActionableStartOfPhaseCards).
    if (
        currentPhase === 'START_OF_REGROUP' ||
        currentPhase === 'REGROUP' ||
        normalizedPhase === 'START_OF_REGROUP' ||
        normalizedPhase === 'REGROUP'
    ) {
        const hasMuster = getKeywordValue(card, 'MUSTER') >= 0;
        if (hasMuster) {
            return { valid: true };
        }
    }

    // Pendant l'attribution des blessures d'archerie (FP puis Ombre), plus aucune action.
    if (
        (currentPhase === 'ARCHERY' || normalizedPhase === 'ARCHERY') &&
        G.archeryState?.step &&
        G.archeryState.step !== 'ACTIONS'
    ) {
        return {
            valid: false,
            reason: "Les capacités d'archerie ne sont plus jouables pendant l'attribution des flèches.",
        };
    }

    if (
        (currentPhase === 'ASSIGNMENT' || normalizedPhase === 'ASSIGNMENT') &&
        G.assignmentStep !== 'ACTIONS'
    ) {
        return {
            valid: false,
            reason: 'Les actions d’affectation se jouent avant l’attribution des séides.',
        };
    }

    // Skirmish : actions / capacités seulement une fois un combat sélectionné
    // (paire d’adversaires), pas pendant le choix du prochain combat.
    if (
        (currentPhase === 'SKIRMISH' || normalizedPhase === 'SKIRMISH') &&
        !G.activeSkirmishId
    ) {
        return {
            valid: false,
            reason: 'Choisissez d’abord un combat avant de jouer des actions de combat.',
        };
    }

    const projectedForPhase = collectProjectedAbilities(G, card).some(
        ({ ability }) => abilityMatchesPhase(ability, rawPhase)
    );

    // Dual-wait startOf* : les deux camps agissent — ignorer une AW qui traîne.
    const isStartOfPhaseDualWait =
        Boolean(rawPhase.startsWith('startOf')) ||
        normalizedPhase.startsWith('START_OF_');

    // 3. Traitement des capacités avec phases explicites (actionPhases)
    //    — carte OU attachements (Anneau Unique en combat, etc.)
    const ownActionPhases = (card.actionPhases || []).map((p) =>
        p.toUpperCase()
    );
    const attachmentActionPhases = (card.attachments || []).flatMap((att) =>
        (att.actionPhases || []).map((p) => p.toUpperCase())
    );
    const allowedActionPhases = [
        ...new Set([...ownActionPhases, ...attachmentActionPhases]),
    ];

    if (allowedActionPhases.length > 0) {
        const ownPhaseOk =
            allowedActionPhases.includes(currentPhase) ||
            allowedActionPhases.includes(normalizedPhase);

        if (!ownPhaseOk && !projectedForPhase) {
            return {
                valid: false,
                reason: `Cette capacité ne peut être activée qu'en phase : ${[
                    ...(card.actionPhases || []),
                    ...(card.attachments || []).flatMap(
                        (att) => att.actionPhases || []
                    ),
                ].join(', ')}.`,
            };
        }

        if (ownPhaseOk) {
            if (!isStartOfPhaseDualWait && !canActInActionWindow(G, pid)) {
                return {
                    valid: false,
                    reason: "Ce n'est pas à vous d'agir.",
                };
            }
            const phaseAbilities = (card.abilities || []).filter(
                (ability) =>
                    abilityMatchesPhase(ability, rawPhase) &&
                    abilityMeetsPlayRestrictions(G, card, ability) &&
                    canPayAbilityCost(G, card, ability.cost, pid) &&
                    abilityHasLegalEffectTarget(G, card, ability, pid)
            );
            const attachmentPhaseAbilities = (card.attachments || []).flatMap(
                (att) =>
                    (att.abilities || [])
                        .filter(
                            (ability) =>
                                abilityMatchesPhase(ability, rawPhase) &&
                                abilityMeetsPlayRestrictions(G, att, ability) &&
                                canPayAbilityCost(G, att, ability.cost, pid) &&
                                abilityHasLegalEffectTarget(G, att, ability, pid)
                        )
                        .map((ability) => ({ att, ability }))
            );

            if (
                phaseAbilities.length === 0 &&
                attachmentPhaseAbilities.length === 0 &&
                !projectedForPhase
            ) {
                return {
                    valid: false,
                    reason: 'Aucune capacité activable pour cette carte dans la phase actuelle.',
                };
            }
            if (
                phaseAbilities.length > 0 ||
                attachmentPhaseAbilities.length > 0 ||
                projectedForPhase
            ) {
                return { valid: true };
            }
        }
    }

    const hasMatchingAbility = (card.abilities || []).some(
        (ability) =>
            abilityMatchesPhase(ability, rawPhase) &&
            abilityHasLegalEffectTarget(G, card, ability, pid)
    );
    if (hasMatchingAbility || projectedForPhase) {
        if (!isStartOfPhaseDualWait && !canActInActionWindow(G, pid)) {
            return {
                valid: false,
                reason: "Ce n'est pas à vous d'agir.",
            };
        }
        return { valid: true };
    }

    return {
        valid: false,
        reason: 'Aucune capacité activable pour cette carte dans la phase actuelle.',
    };
}
