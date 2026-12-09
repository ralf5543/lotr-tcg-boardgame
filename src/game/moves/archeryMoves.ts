import type { LotrMoveContext, CardState, GameState } from '../types';
import { setStatus } from '../../i18n/status';
import { getEffectiveVitality } from '../../utils/cardStats';
import { requestWounds } from '../engine/responseWindow';
import { enterPhase } from '../logic/phaseEntry';
import { canCardTakeWound } from '../logic/sites';
import { appendWoundTakenJournal } from '../logic/journal';

function livingCompanions(G: GameState, fpId: string): CardState[] {
    const fpPlayer = G.players[fpId];
    return (fpPlayer?.fellowshipArea || []).filter(
        (c: CardState) => !c.isDead && getEffectiveVitality(c, G) > 0
    );
}

function livingMinions(G: GameState): CardState[] {
    return (G.battlefield || []).filter(
        (c: CardState) =>
            c.kind === 'SHADOW' &&
            c.type === 'MINION' &&
            !c.isDead &&
            getEffectiveVitality(c, G) > 0
    );
}

function livingMinionsForArchery(G: GameState): CardState[] {
    return livingMinions(G).filter((c) => canCardTakeWound(G, c));
}

function responsePending(G: GameState): boolean {
    return Boolean(G.responseWindow?.isOpen || G.pendingEvent);
}

function pauseArcheryForResponses(
    G: GameState,
    next: NonNullable<GameState['archeryAfterResponses']>
): void {
    G.archeryAfterResponses = next;
}

function beginShadowArcheryAssign(G: GameState): void {
    const shadowWoundsToAssign = G.archeryState?.fpTotal ?? 0;
    G.archeryAssignStep = 'SHADOW';
    G.archeryWoundsToAssign = shadowWoundsToAssign;
    if (G.archeryState) {
        G.archeryState.step = 'SHADOW_ASSIGN';
        G.archeryState.shadowRemainingWounds = shadowWoundsToAssign;
        G.archeryState.fpRemainingWounds = 0;
    }
    setStatus(G, 'ARCHERY_TO_SHADOW_ASSIGN');
}

function endArcheryPhase(G: GameState, noMinionsLeft: boolean): void {
    G.archeryAssignStep = undefined;
    if (G.archeryState) G.archeryState.step = 'COMPLETE';
    G.pendingPhaseEnd = true;
    G.nextPhase = noMinionsLeft
        ? enterPhase('regroup')
        : enterPhase('assignment');
    setStatus(G, noMinionsLeft ? 'ARCHERY_NO_MINIONS' : 'ARCHERY_DONE');
}

export const assignArcheryWound = (
    { G, playerID }: LotrMoveContext,
    targetCardId: string
) => {
    if (responsePending(G)) return 'INVALID_MOVE';

    const fpId = G.fpPlayerId || '0';
    const shadowId = fpId === '0' ? '1' : '0';

    const assignStep = G.archeryAssignStep || G.archeryState?.step;
    if (!assignStep) return 'INVALID_MOVE';

    if (assignStep === 'FP' || assignStep === 'FP_ASSIGN') {
        if (playerID !== fpId) return 'INVALID_MOVE';

        const fpPlayer = G.players[fpId];
        const companion = fpPlayer?.fellowshipArea?.find(
            (c: CardState) =>
                c.id === targetCardId || c.instanceId === targetCardId
        );

        if (
            !companion ||
            companion.isDead ||
            getEffectiveVitality(companion, G) <= 0
        ) {
            return 'INVALID_MOVE';
        }
        const woundResult = requestWounds(G, companion, 1);
        if (woundResult === 'APPLIED' && !G.responseWindow?.isOpen) {
            appendWoundTakenJournal(G, companion, { source: 'archery' });
        }

        if (G.archeryWoundsToAssign !== undefined) G.archeryWoundsToAssign -= 1;
        if (G.archeryState?.fpRemainingWounds !== undefined)
            G.archeryState.fpRemainingWounds -= 1;

        const remainingWounds =
            G.archeryState?.fpRemainingWounds ?? G.archeryWoundsToAssign ?? 0;
        const remainingCompanions = livingCompanions(G, fpId);

        if (remainingWounds <= 0 || remainingCompanions.length === 0) {
            const shadowWoundsToAssign = G.archeryState?.fpTotal ?? 0;
            const assignable = livingMinionsForArchery(G);
            const goToShadow =
                shadowWoundsToAssign > 0 && assignable.length > 0;

            if (responsePending(G)) {
                pauseArcheryForResponses(
                    G,
                    goToShadow ? 'SHADOW_ASSIGN' : 'END'
                );
            } else if (goToShadow) {
                beginShadowArcheryAssign(G);
            } else {
                endArcheryPhase(G, livingMinions(G).length === 0);
            }
        } else {
            setStatus(G, 'ARCHERY_FP_REMAINING', { count: remainingWounds });
        }
        return;
    }

    if (assignStep === 'SHADOW' || assignStep === 'SHADOW_ASSIGN') {
        if (playerID !== shadowId) return 'INVALID_MOVE';

        const minion = (G.battlefield || []).find(
            (c: CardState) =>
                c.id === targetCardId || c.instanceId === targetCardId
        );

        if (!minion || minion.isDead || getEffectiveVitality(minion, G) <= 0) {
            return 'INVALID_MOVE';
        }
        if (!canCardTakeWound(G, minion)) {
            return 'INVALID_MOVE';
        }
        const woundResult = requestWounds(G, minion, 1);
        if (woundResult === 'APPLIED' && !G.responseWindow?.isOpen) {
            appendWoundTakenJournal(G, minion, { source: 'archery' });
        }

        if (G.archeryWoundsToAssign !== undefined) G.archeryWoundsToAssign -= 1;
        if (G.archeryState?.shadowRemainingWounds !== undefined)
            G.archeryState.shadowRemainingWounds -= 1;

        const remainingWounds =
            G.archeryState?.shadowRemainingWounds ??
            G.archeryWoundsToAssign ??
            0;
        const remaining = livingMinionsForArchery(G);

        if (remainingWounds <= 0 || remaining.length === 0) {
            if (responsePending(G)) {
                pauseArcheryForResponses(G, 'END');
            } else {
                endArcheryPhase(G, remaining.length === 0);
                if (remaining.length === 0) {
                    setStatus(G, 'ARCHERY_ALL_MINIONS_DEAD');
                }
            }
        } else {
            setStatus(G, 'ARCHERY_SHADOW_REMAINING', {
                count: remainingWounds,
            });
        }
    }
};

export const archeryMoves = {
    assignArcheryWound,
};
