// src/game/engine/canPlayCard.ts

import type { CardState, SiteCardState, GameState, CardType } from '../types';
import { checkPhases } from './validations/checkPhases';
import { checkToPlayConditions } from './validations/checkToPlayConditions';
import { cardMatchesTarget } from './validations/matchers';
import { canPayEventAbility, findEventAbilityForPhase } from './abilities/playEventAbility';
import { canActInActionWindow } from './actionWindow';
import {
    abilityMatchesTrigger,
    isResponseWindowOpen,
} from './responseWindow';
import { getMinimumTwilightCostWithToil } from '../logic/toil';
import { mandatoryPromptBlocksActor } from '../logic/interactionCleanup';
import { canDiscardToHeal } from '../logic/discardToHeal';

/* ==========================================================================
   TYPES & INTERFACES
   ========================================================================== */

export interface ValidationContext {
    G: GameState;
    ctx: { phase?: string; currentPlayer?: string };
    playerID: string;
}

export interface ValidationResult {
    valid: boolean;
    reason?: string;
}

export interface ValidationOptions {
    ignorePhase?: boolean;
    /** Le pool est contrôlé par l’appelant (réduction de coût, ex. Marshland). */
    ignoreTwilightPool?: boolean;
    /**
     * Sent Back : jouer une copie unique depuis la main même si une autre
     * est dans la pile de mort. L’unicité en jeu reste.
     */
    ignoreDeadPileUniqueness?: boolean;
}

/* ==========================================================================
   1. HELPERS D'ATTACHEMENT ET DE DESTINATION
   ========================================================================== */

export const requiresAttachmentTarget = (card: CardState): boolean => {
    // 1. Si c'est un Suivant transféré
    if (card.attachedViaAid) {
        return true;
    }

    // 2. Si attachedTo est renseigné (string OU tableau de strings)
    if (card.attachedTo) {
        if (Array.isArray(card.attachedTo)) {
            return card.attachedTo.length > 0;
        }
        return Boolean(card.attachedTo);
    }

    return false;
};

export const canDropInSupportArea = (card: CardState): boolean => {
    const { type } = card;
    if (!type) return false;

    if (type === 'ALLY' || type === 'FOLLOWER') return true;

    if (type === 'POSSESSION' || type === 'CONDITION' || type === 'ARTIFACT') {
        return !requiresAttachmentTarget(card);
    }

    return false;
};

export const canDropInFellowship = (type?: CardType): boolean => {
    return type === 'COMPANION';
};

/** Condition / possession qui se joue sur un site du chemin. */
export const attachesToSite = (card?: CardState | null): boolean => {
    if (!card || !requiresAttachmentTarget(card)) return false;
    const groups = card.attachedTo;
    if (!Array.isArray(groups)) return false;
    return groups.some(
        (group) =>
            Array.isArray(group) &&
            group.some((c) => String(c).toUpperCase() === 'SITE')
    );
};

export const canAttachToCharacter = (
    attachmentCard?: CardState | SiteCardState | null,
    targetCard?: CardState | SiteCardState | null,
    playerId?: string
): boolean => {
    if (!attachmentCard || !targetCard) return false;

    const attachment = attachmentCard as CardState;
    if (!requiresAttachmentTarget(attachment)) return false;

    // 1. Vérification DNF des cibles autorisées
    const matchesTarget = cardMatchesTarget(
        targetCard,
        attachment.attachedTo as unknown as string[][]
    );
    if (!matchesTarget) return false;

    const siteTarget = targetCard as SiteCardState;
    const isSiteTarget =
        (targetCard as CardState).type === 'SITE' ||
        siteTarget.siteNumber != null;

    if (isSiteTarget) {
        // « Plays on a site » = n’importe quel site du chemin (pas de filtre owner).
        // « Plays on a site you control »
        if (
            attachment.requiresControlledSite &&
            (!playerId || siteTarget.controlledBy !== playerId)
        ) {
            return false;
        }
        const existing = siteTarget.attachments || [];
        if (existing.some((a) => a && a.id === attachment.id)) {
            return false;
        }
        const text =
            attachment.i18n?.en?.gameText ||
            attachment.gameText ||
            '';
        if (/limit\s*1\s*per\s*site/i.test(text) && existing.length > 0) {
            return false;
        }
        return true;
    }

    // 2. Vérification de la limite de subtype (t minuscule)
    const target = targetCard as CardState;
    // A Shadow Rises animé : « cannot bear other cards ».
    if (target.animatedMinion?.cannotBearCards) return false;
    const newSubtype =
        (attachment as any).subtype ||
        (attachment as any).subType ||
        (attachment as any).itemClass;

    if (newSubtype && target.attachments && target.attachments.length > 0) {
        const sameSubtypeAttachments = target.attachments.filter((existing) => {
            const existingSubtype =
                (existing as any).subtype ||
                (existing as any).subType ||
                (existing as any).itemClass;
            return existingSubtype === newSubtype;
        });

        if (sameSubtypeAttachments.length > 0) {
            // Morgul Blade… : 2 armes de mêlée max si l’une autorise l’extra.
            if (newSubtype === 'HAND-WEAPON') {
                const allowsExtra =
                    Boolean(attachment.allowsExtraHandWeapon) ||
                    sameSubtypeAttachments.some((att) =>
                        Boolean(att?.allowsExtraHandWeapon)
                    );
                if (allowsExtra && sameSubtypeAttachments.length < 2) {
                    return true;
                }
            }
            return false;
        }
    }

    return true;
};

/* ==========================================================================
   2. CHECKS INTERNES
   ========================================================================== */

function checkTwilightCost(
    card: CardState,
    context: ValidationContext
): ValidationResult {
    if (!context || !context.G) {
        return { valid: false, reason: 'État du jeu (G) indisponible.' };
    }

    const { G, playerID } = context;
    const fpPlayerId = G.fpPlayerId || '0';

    if (playerID !== fpPlayerId && card.kind === 'SHADOW') {
        // Éreintement : seuil = coût mini (tous les affaiblissements possibles).
        const cost = getMinimumTwilightCostWithToil(
            G,
            playerID || '',
            card
        );
        if ((G.twilightPool || 0) < cost) {
            return {
                valid: false,
                reason: `Pool de Crépuscule insuffisant (${G.twilightPool || 0}/${cost}).`,
            };
        }
    }

    return { valid: true };
}

const getCardTitle = (c?: CardState | SiteCardState | null): string => {
    if (!c) return '';
    const card = c as CardState;
    return (
        card.title ||
        card.i18n?.fr?.title ||
        card.i18n?.en?.title ||
        (card as any).name ||
        ''
    )
        .trim()
        .toLowerCase();
};

function checkUniqueness(
    card: CardState,
    context: ValidationContext,
    options?: ValidationOptions
): ValidationResult {
    if (!card.isUnique) return { valid: true };

    const { G, playerID } = context;
    const cardTitle = getCardTitle(card);
    if (!cardTitle) return { valid: true };

    const isShadow = card.kind === 'SHADOW';

    if (isShadow) {
        const allShadowInPlay: CardState[] = [];
        if (G.battlefield) {
            G.battlefield.forEach((c) => {
                if (c) {
                    allShadowInPlay.push(c);
                    if (c.attachments) allShadowInPlay.push(...c.attachments);
                }
            });
        }

        Object.values(G.players || {}).forEach((p) => {
            if (p.supportArea) {
                p.supportArea.forEach((c) => {
                    if (c && c.kind === 'SHADOW') {
                        allShadowInPlay.push(c);
                        if (c.attachments)
                            allShadowInPlay.push(...c.attachments);
                    }
                });
            }
        });

        const existsInPlay = allShadowInPlay.some(
            (c) => c && c.isUnique && getCardTitle(c) === cardTitle
        );
        if (existsInPlay) {
            return {
                valid: false,
                reason: `La carte d'Ombre unique '${card.title || cardTitle}' est déjà sur le champ de bataille.`,
            };
        }
    } else {
        if (playerID && G.players?.[playerID]) {
            const player = G.players[playerID];
            const activePlayerInPlay: CardState[] = [];

            if (player.fellowshipArea) {
                player.fellowshipArea.forEach((c) => {
                    if (c) {
                        activePlayerInPlay.push(c);
                        if (c.attachments)
                            activePlayerInPlay.push(...c.attachments);
                    }
                });
            }
            if (player.supportArea) {
                player.supportArea.forEach((c) => {
                    if (c) {
                        activePlayerInPlay.push(c);
                        if (c.attachments)
                            activePlayerInPlay.push(...c.attachments);
                    }
                });
            }

            const existsInPlay = activePlayerInPlay.some(
                (c) => c && c.isUnique && getCardTitle(c) === cardTitle
            );
            if (existsInPlay) {
                return {
                    valid: false,
                    reason: `Vous avez déjà la carte unique '${card.title || cardTitle}' en jeu.`,
                };
            }
        }
    }

    if (
        !options?.ignoreDeadPileUniqueness &&
        playerID &&
        G.players?.[playerID]?.deadPile
    ) {
        const activePlayerDeadPile = G.players[playerID].deadPile;
        const existsInDeadPile = activePlayerDeadPile.some((c) => {
            if (!c || getCardTitle(c) !== cardTitle) return false;
            // La carte elle-même, jouée DEPUIS la pile de mort (Pinnacle…) :
            // ce n’est pas « une autre copie », le contrôle ne s’applique pas.
            if (c === card) return false;
            if (
                c.instanceId &&
                card.instanceId &&
                c.instanceId === card.instanceId
            ) {
                return false;
            }
            return true;
        });

        if (existsInDeadPile) {
            return {
                valid: false,
                reason: `La carte unique '${card.title || cardTitle}' est dans votre pile des morts.`,
            };
        }
    }

    return { valid: true };
}

/* ==========================================================================
   3. POINT D'ENTRÉE PRINCIPAL (canPlayCard)
   ========================================================================== */

export function canPlayCard(
    card: CardState,
    context: ValidationContext,
    targetId?: string,
    targetCard?: CardState | SiteCardState | null,
    options?: ValidationOptions
): ValidationResult {
    if (!card || !context || !context.G) {
        return { valid: false, reason: 'Données de validation manquantes.' };
    }

    if ((context.G.threatWoundsToAssign ?? 0) > 0) {
        return {
            valid: false,
            reason: 'Assignez d’abord les blessures des menaces.',
        };
    }

    if (context.G.pendingSiteCharacterWounds) {
        return {
            valid: false,
            reason: 'Assignez d’abord les blessures du site.',
        };
    }

    const mandatoryBlock = mandatoryPromptBlocksActor(
        context.G,
        context.playerID
    );
    if (mandatoryBlock) {
        return { valid: false, reason: mandatoryBlock };
    }

    // 1. Phase et rôle des joueurs
    if (!options?.ignorePhase) {
        const phaseCheck = checkPhases(card, context);
        if (!phaseCheck.valid) return phaseCheck;
    }

    if (!canActInActionWindow(context.G, context.playerID)) {
        return {
            valid: false,
            reason: "Ce n'est pas à vous d'agir.",
        };
    }

    // Défausse→soin (compagnie) : pas de crépuscule / pas bloqué par l’unicité.
    if (
        canDiscardToHeal(
            context.G,
            context.playerID,
            card,
            context.ctx.phase
        )
    ) {
        return { valid: true };
    }

    if (isResponseWindowOpen(context.G)) {
        if (card.type !== 'EVENT') {
            return {
                valid: false,
                reason: 'Pendant une réponse, seules les cartes Événement Réponse sont jouables.',
            };
        }
        const responseAbility = findEventAbilityForPhase(card, 'RESPONSE');
        if (
            !responseAbility ||
            !abilityMatchesTrigger(
                responseAbility,
                context.G.pendingEvent,
                card,
                context.G
            )
        ) {
            return {
                valid: false,
                reason: 'Cette carte ne répond pas à cet événement.',
            };
        }
    } else if (
        card.type === 'EVENT' &&
        Array.isArray(card.phases) &&
        card.phases.some((p) => p.toUpperCase() === 'RESPONSE') &&
        !card.phases.some((p) => p.toUpperCase() !== 'RESPONSE')
    ) {
        return {
            valid: false,
            reason: 'Cet événement Réponse ne peut être joué que lorsqu’une réponse est possible.',
        };
    }

    // 2. Coût en crépuscule
    if (!options?.ignoreTwilightPool) {
        const twilightCheck = checkTwilightCost(card, context);
        if (!twilightCheck.valid) return twilightCheck;
    }

    // 3. Unicité
    const uniquenessCheck = checkUniqueness(card, context, options);
    if (!uniquenessCheck.valid) return uniquenessCheck;

    // 4. Conditions prérequis "To Play" (spot, exert, burdens, discard...)
    const toPlayCheck = checkToPlayConditions(card, context);
    if (!toPlayCheck.valid) return toPlayCheck;

    // 4b. Événement : coût d'ability parsé (Exert Sam, etc.) — play depuis la main
    const eventAbilityCheck = canPayEventAbility(
        context.G,
        card,
        context.ctx.phase || ''
    );
    if (!eventAbilityCheck.valid) return eventAbilityCheck;

    // 5. Destination : un événement se défausse, il n'a pas de zone / d'hôte.
    if (targetId && card.type !== 'EVENT') {
        if (targetId === 'fellowshipArea') {
            if (!canDropInFellowship(card.type)) {
                return {
                    valid: false,
                    reason: 'Seuls les compagnons vont dans l’aire de Compagnie.',
                };
            }
        } else if (targetId === 'supportArea') {
            if (!canDropInSupportArea(card)) {
                return {
                    valid: false,
                    reason: 'Cette carte doit être attachée à un personnage et ne peut pas aller en zone de soutien.',
                };
            }
        } else if (targetId === 'battlefield') {
            if (card.kind !== 'SHADOW' || card.type !== 'MINION') {
                return {
                    valid: false,
                    reason: "Seuls les Séides de l'Ombre vont sur le champ de bataille.",
                };
            }
        } else {
            if (!targetCard) {
                return {
                    valid: false,
                    reason: "Cible d'attachement introuvable.",
                };
            }
            if (!canAttachToCharacter(card, targetCard, context.playerID)) {
                return {
                    valid: false,
                    reason: "Cible d'attachement invalide pour cette carte.",
                };
            }
        }
    }

    return { valid: true };
}
