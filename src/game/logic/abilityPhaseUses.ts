import type { Ability, CardState, GameState } from '../types';

function useKey(source: CardState, ability: Ability): string {
    return `${source.instanceId || source.id}::${ability.id}`;
}

function isStartOfPhaseAbility(ability: Ability): boolean {
    return (ability.phases || []).some((phase) =>
        String(phase).toUpperCase().startsWith('START_OF_')
    );
}

/**
 * Plafond d’usages dans la phase courante.
 * `(limit N)` imprimé, sinon 1 pour tout effet de début de phase
 * (il n’y a qu’un seul début). Plusieurs cartes distinctes restent
 * utilisables, chacune une fois.
 */
export function abilityPhaseUseLimit(ability: Ability): number | undefined {
    if (ability.limitPerPhase && ability.limitPerPhase > 0) {
        return ability.limitPerPhase;
    }
    if (isStartOfPhaseAbility(ability)) return 1;
    return undefined;
}

/** Remise à zéro en début de phase (via `appendPhaseJournal`). */
export function clearAbilityPhaseUses(G: GameState): void {
    G.abilityUsesThisPhase = {};
}

export function getAbilityUsesThisPhase(
    G: GameState,
    source: CardState,
    ability: Ability
): number {
    return G.abilityUsesThisPhase?.[useKey(source, ability)] || 0;
}

/** True si la capacité n’a pas de limite, ou si elle n’est pas encore atteinte. */
export function abilityWithinPhaseLimit(
    G: GameState,
    source: CardState,
    ability: Ability
): boolean {
    const limit = abilityPhaseUseLimit(ability);
    if (!limit) return true;
    return getAbilityUsesThisPhase(G, source, ability) < limit;
}

/** Compte un usage (après paiement du coût / engagement de la capacité). */
export function recordAbilityUseThisPhase(
    G: GameState,
    source: CardState,
    ability: Ability
): void {
    if (!abilityPhaseUseLimit(ability)) return;
    const key = useKey(source, ability);
    if (!G.abilityUsesThisPhase) G.abilityUsesThisPhase = {};
    G.abilityUsesThisPhase[key] = (G.abilityUsesThisPhase[key] || 0) + 1;
}
