import type { GameState } from '../types';
import { hasActionableStartOfPhaseCards } from './hasActionableStartOfPhaseCards';
import { exitStartOf } from './phaseEntry';
import { setStatus } from '../../i18n/status';

type PhaseEvents = { setPhase?: (phase: string) => void };

/** Muster encore ouvert pour au moins un camp. */
export function musterStillPending(G: GameState): boolean {
    const muster = G.musterState?.players;
    if (!muster) return false;
    return Object.values(muster).some((p) => p && !p.isDone);
}

/**
 * Quitte `startOfRegroup` seulement si muster terminé **et** dual-wait
 * début de phase terminé (Worthy of Mordor, etc.).
 * Sinon rafraîchit `startOfPhaseState` et reste sur place.
 */
export function tryExitStartOfRegroup(
    G: GameState,
    events?: PhaseEvents
): boolean {
    if (musterStillPending(G)) return false;

    // Muster fini : on peut le retirer.
    if (G.musterState) {
        G.musterState = undefined;
        if (G.regroupStep === 'MUSTER_STEP') {
            G.regroupStep = undefined;
        }
    }

    const fpId = G.fpPlayerId || '0';
    const shadowId = fpId === '0' ? '1' : '0';
    const fpHasCards = hasActionableStartOfPhaseCards(
        G.players[fpId],
        G,
        fpId,
        'startOfRegroup'
    );
    const shadowHasCards = hasActionableStartOfPhaseCards(
        G.players[shadowId],
        G,
        shadowId,
        'startOfRegroup'
    );

    const prev = G.startOfPhaseState?.players;
    const fpDone = Boolean(prev?.[fpId]?.isDone) || !fpHasCards;
    const shadowDone = Boolean(prev?.[shadowId]?.isDone) || !shadowHasCards;

    if (fpDone && shadowDone) {
        G.startOfPhaseState = undefined;
        exitStartOf(events, 'regroup');
        return true;
    }

    G.startOfPhaseState = {
        players: {
            [fpId]: { isDone: fpDone },
            [shadowId]: { isDone: shadowDone },
        },
    };
    const keepDev = G.statusMessage?.startsWith('[DEV]');
    if (!keepDev) {
        setStatus(G, 'REGROUP_START');
    }
    return false;
}
