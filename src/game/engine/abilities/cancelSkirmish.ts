import { setStatus } from '../../../i18n/status';
import type {
    AbilityEffect,
    AbilityTargetRef,
    CardState,
    GameState,
    SkirmishState,
} from '../../types';
import { getEffectiveVitality } from '../../../utils/cardStats';
import { isRingBearerCard } from '../../../utils/cardUtils';
import { cardMatchesTarget } from '../validations/matchers';
import {
    findBearer,
    forEachInPlayCard,
} from './resolveCostTarget';
import { displayTitle } from '../../../decks/cardMeta';
import { canCancelRingBearerSkirmish } from '../../../decks/formatRules';
import { appendJournalNotice } from '../../logic/journal';
import {
    getEffectiveResistance,
    getEffectiveStrength,
} from '../../../utils/cardStats';

const matchId = (card: CardState, targetId: string) =>
    card.instanceId === targetId || card.id === targetId;

function findInPlayById(G: GameState, targetId: string): CardState | null {
    let found: CardState | null = null;
    forEachInPlayCard(G, (card) => {
        if (!found && matchId(card, targetId)) found = card;
    });
    return found;
}

function clearSkirmishTemps(G: GameState): void {
    forEachInPlayCard(G, (card) => {
        if (!card.tempKeywords || card.tempKeywords.length === 0) return;
        card.tempKeywords = card.tempKeywords.filter(
            (mod) => mod.expiresAtPhase !== 'SKIRMISH'
        );
        if (card.tempKeywords.length === 0) {
            delete card.tempKeywords;
        }
    });
    if (G.tempModifiers && G.tempModifiers.length > 0) {
        G.tempModifiers = G.tempModifiers.filter(
            (mod) => mod.expiresAtPhase !== 'SKIRMISH'
        );
        if (G.tempModifiers.length === 0) {
            delete G.tempModifiers;
        }
    }
}

function resolveInvolvingCards(
    G: GameState,
    source: CardState,
    involving: AbilityTargetRef
): CardState[] {
    if (involving === 'SELF') return [source];
    if (involving === 'BEARER') {
        const bearer = findBearer(G, source);
        return bearer ? [bearer] : [];
    }
    if (involving === 'SKIRMISHING' || involving === 'WINNER') return [];
    if (Array.isArray(involving)) {
        const matches: CardState[] = [];
        forEachInPlayCard(G, (card) => {
            if (cardMatchesTarget(card, involving)) matches.push(card);
        });
        return matches;
    }
    return [];
}

function skirmishHasParticipant(
    skirmish: SkirmishState,
    card: CardState
): boolean {
    const id = card.instanceId || card.id;
    if (!id) return false;
    if (skirmish.companionId === id) return true;
    return skirmish.minionIds.some((minionId) => minionId === id);
}

/** L’escarmouche implique-t-elle au moins une carte du filtre « involving » ? */
export function skirmishMatchesInvolving(
    G: GameState,
    skirmish: SkirmishState,
    source: CardState,
    involving: AbilityTargetRef
): boolean {
    return resolveInvolvingCards(G, source, involving).some((card) =>
        skirmishHasParticipant(skirmish, card)
    );
}

/** Début de combat : involving + éventuellement un second participant blessé. */
export function skirmishMatchesStartTrigger(
    G: GameState,
    skirmish: SkirmishState,
    source: CardState,
    trigger: {
        involving: AbilityTargetRef;
        alsoInvolving?: AbilityTargetRef;
        alsoInvolvingWounded?: boolean;
    }
): boolean {
    if (!skirmishMatchesInvolving(G, skirmish, source, trigger.involving)) {
        return false;
    }
    if (trigger.alsoInvolving) {
        if (
            !skirmishMatchesInvolving(
                G,
                skirmish,
                source,
                trigger.alsoInvolving
            )
        ) {
            return false;
        }
    }
    if (trigger.alsoInvolvingWounded) {
        const minionIds =
            skirmish.minionIds ||
            (skirmish.minionId ? [skirmish.minionId] : []);
        const wounded = minionIds.some((minionId) => {
            const minion = findInPlayById(G, minionId);
            if (!minion || minion.isDead) return false;
            if ((minion.wounds || 0) <= 0) return false;
            if (
                trigger.alsoInvolving &&
                Array.isArray(trigger.alsoInvolving) &&
                !cardMatchesTarget(minion, trigger.alsoInvolving)
            ) {
                return false;
            }
            return true;
        });
        if (!wounded) return false;
    }
    return true;
}

function skirmishHasMinionWeakerThanCompanionResistance(
    G: GameState,
    skirmish: SkirmishState,
    source: CardState,
    involving: AbilityTargetRef
): boolean {
    const companions = resolveInvolvingCards(G, source, involving).filter(
        (card) => skirmishHasParticipant(skirmish, card)
    );
    if (companions.length === 0) return false;
    const burdens = G.players[G.fpPlayerId || '0']?.burdens || 0;
    const minionIds =
        skirmish.minionIds ||
        (skirmish.minionId ? [skirmish.minionId] : []);
    return companions.some((companion) => {
        const resistance = getEffectiveResistance(companion, burdens, G);
        return minionIds.some((minionId) => {
            const minion = findInPlayById(G, minionId);
            if (!minion || minion.isDead) return false;
            return getEffectiveStrength(minion, G) < resistance;
        });
    });
}

/**
 * Escarmouche à annuler : l’active si elle matche, sinon l’unique match.
 * Plusieurs matchs hors active → indécidable (inerte / pas légal).
 *
 * `requiresFierce` = combat **acharné** (`G.isFierceAssignment`).
 */
export function findSkirmishToCancel(
    G: GameState,
    source: CardState,
    involving: AbilityTargetRef,
    opts?: {
        requiresFierce?: boolean;
        requiresMinionStrengthLessThanCompanionResistance?: boolean;
    }
): SkirmishState | null {
    if (opts?.requiresFierce && !G.isFierceAssignment) {
        return null;
    }
    const open = (G.skirmishes || []).filter((s) => !s.resolved);
    const allowRbCancel = canCancelRingBearerSkirmish(
        G.setupState?.matchFormat
    );
    const matches = open.filter((s) => {
        if (!skirmishMatchesInvolving(G, s, source, involving)) return false;
        if (!allowRbCancel) {
            const companion = findInPlayById(G, s.companionId);
            if (companion && isRingBearerCard(companion)) return false;
        }
        if (
            opts?.requiresMinionStrengthLessThanCompanionResistance &&
            !skirmishHasMinionWeakerThanCompanionResistance(
                G,
                s,
                source,
                involving
            )
        ) {
            return false;
        }
        return true;
    });
    if (matches.length === 0) return null;
    if (G.activeSkirmishId) {
        const active = matches.find((s) => s.id === G.activeSkirmishId);
        if (active) return active;
    }
    if (matches.length === 1) return matches[0];
    return null;
}

/**
 * Vitalité du personnage > somme des vitalités des séides de son escarmouche
 * (Sneaking! — « more vitality than the minion or minions »).
 */
export function hasMoreVitalityThanSkirmishingMinions(
    G: GameState,
    character: CardState
): boolean {
    if (character.isDead) return false;
    const skirmish = findSkirmishToCancel(G, character, 'SELF');
    if (!skirmish) return false;
    const minionIds =
        skirmish.minionIds ||
        (skirmish.minionId ? [skirmish.minionId] : []);
    if (minionIds.length === 0) return false;
    let minionVitality = 0;
    for (const minionId of minionIds) {
        const minion = findInPlayById(G, minionId);
        if (!minion || minion.isDead) continue;
        minionVitality += getEffectiveVitality(minion, G);
    }
    return getEffectiveVitality(character, G) > minionVitality;
}

/** Condition Sneaking! sur une option CHOOSE_ONE (via son CANCEL_SKIRMISH). */
export function chooseOneOptionMeetsVitalityGate(
    G: GameState,
    source: CardState,
    option: {
        effects: AbilityEffect[];
        requiresMoreVitalityThanSkirmishingMinions?: boolean;
    }
): boolean {
    if (!option.requiresMoreVitalityThanSkirmishingMinions) return true;
    const cancel = option.effects.find((e) => e.type === 'CANCEL_SKIRMISH');
    if (!cancel || cancel.type !== 'CANCEL_SKIRMISH') return false;
    const involving = resolveInvolvingCards(G, source, cancel.involving);
    return involving.some((card) =>
        hasMoreVitalityThanSkirmishingMinions(G, card)
    );
}

/** Annule sans vainqueur ni blessures. Les personnages restent en jeu. */
export function cancelSkirmish(G: GameState, skirmishId: string): boolean {
    const idx = (G.skirmishes || []).findIndex((s) => s.id === skirmishId);
    if (idx === -1) return false;

    const companion = findInPlayById(G, G.skirmishes[idx].companionId);
    const name = companion ? displayTitle(companion) : 'ce personnage';

    G.skirmishes.splice(idx, 1);
    if (G.activeSkirmishId === skirmishId) {
        G.activeSkirmishId = undefined;
        G.actionWindow = undefined;
    }
    clearSkirmishTemps(G);
    appendJournalNotice(G, 'SKIRMISH_CANCELLED', { card: name });
    setStatus(G, 'SKIRMISH_CANCELLED', { card: name });
    return true;
}
