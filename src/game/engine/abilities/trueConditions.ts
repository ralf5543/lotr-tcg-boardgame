import type { CardState, GameState, TrueCondition } from '../../types';
import { getEffectiveResistance } from '../../../utils/cardStats';

export type { TrueCondition };
import { isAtSiteWithKeyword } from '../../logic/sites';
import { cardMatchesTarget } from '../validations/matchers';
import { resolveCostTarget } from './resolveCostTarget';
import { isMinionRoaming } from '../../../utils/roamingDetection';

function opponentMatchesFilter(
    G: GameState,
    opp: CardState,
    filter: string[][]
): boolean {
    const fpId = G.fpPlayerId || '0';
    const siteIndex =
        G.players[fpId]?.currentSiteIndex ?? G.currentSiteIndex ?? 0;
    return filter.some((group) => {
        const needsRoaming = group.some(
            (token) => String(token).toUpperCase() === 'ROAMING'
        );
        const rest = group.filter(
            (token) => String(token).toUpperCase() !== 'ROAMING'
        );
        if (rest.length > 0 && !cardMatchesTarget(opp, [rest])) return false;
        if (needsRoaming && !isMinionRoaming(opp, siteIndex)) return false;
        return rest.length > 0 || needsRoaming;
    });
}

function skirmishOpponents(G: GameState, card: CardState): CardState[] {
    const id = card.instanceId || card.id;
    if (!id) return [];
    const found: CardState[] = [];
    for (const skirmish of G.skirmishes || []) {
        if (skirmish.resolved) continue;
        const minionIds =
            skirmish.minionIds ||
            (skirmish.minionId ? [skirmish.minionId] : []);
        const inThis =
            skirmish.companionId === id || minionIds.includes(id);
        if (!inThis) continue;
        const fpId = G.fpPlayerId || '0';
        if (skirmish.companionId && skirmish.companionId !== id) {
            const companion = (G.players[fpId]?.fellowshipArea || []).find(
                (c) =>
                    c &&
                    (c.instanceId || c.id) === skirmish.companionId &&
                    !c.isDead
            );
            if (companion) found.push(companion);
        }
        for (const minionId of minionIds) {
            if (minionId === id) continue;
            const minion = (G.battlefield || []).find(
                (c) => c && (c.instanceId || c.id) === minionId && !c.isDead
            );
            if (minion) found.push(minion);
        }
    }
    return found;
}

function conditionHolds(
    G: GameState,
    source: CardState,
    target: CardState,
    condition: TrueCondition
): boolean {
    const fpId = G.fpPlayerId || '0';
    const burdens = G.players[fpId]?.burdens || 0;
    switch (condition.kind) {
        case 'skirmishingCompanionMinResistance':
            return skirmishOpponents(G, target).some(
                (opp) =>
                    (opp.type === 'COMPANION' || opp.type === 'ALLY') &&
                    getEffectiveResistance(opp, burdens, G) >= condition.min
            );
        case 'targetWounded':
            return (target.wounds || 0) > 0;
        case 'spot':
            return resolveCostTarget(G, source, condition.target).some(
                (card) => card && !card.isDead
            );
        case 'fellowshipAtSiteKeyword':
            return isAtSiteWithKeyword(G, condition.keyword);
        case 'targetMinResistance':
            return (
                getEffectiveResistance(target, burdens, G) >= condition.min
            );
        case 'targetAtSiteKeyword':
            return condition.keywords.some((kw) =>
                isAtSiteWithKeyword(G, kw)
            );
        case 'targetBearing':
            return (target.attachments || []).some(
                (att) => att && cardMatchesTarget(att, condition.attachment)
            );
        case 'skirmishingMatch':
            return skirmishOpponents(G, target).some((opp) =>
                opponentMatchesFilter(G, opp, condition.match)
            );
        case 'fierceSkirmish':
            return Boolean(G.isFierceAssignment);
        default:
            return false;
    }
}

export function countTrueConditions(
    G: GameState,
    source: CardState,
    target: CardState,
    conditions: TrueCondition[]
): number {
    return conditions.filter((condition) =>
        conditionHolds(G, source, target, condition)
    ).length;
}

export function cardIsSkirmishingWith(
    G: GameState,
    card: CardState,
    filter: string[][]
): boolean {
    const id = card.instanceId || card.id;
    if (!id) return false;
    return skirmishOpponents(G, card).some((opp) =>
        opponentMatchesFilter(G, opp, filter)
    );
}
