import { setRawStatus } from '../../i18n/status';
import type {
    LotrMoveContext,
    LotrPhaseContext,
    GameState,
} from '../types';
import { clearActionableFlags } from '../../utils/clearActionableFlags';
import { addThreats, getThreatLimit } from '../logic/threats';
import {
    placeCultureTokens,
    removeCultureTokensFromCard,
    resolveReinforceCulture,
    tokenCountOnCard,
} from '../logic/cultureTokens';
import { onStartOfFellowshipBegin } from '../logic/startOfFellowship';
import { applyDevPreset } from './presets';
import type { DevPresetType } from '../types';
import type { CardCulture } from '../types';
import { isRingBearerCard } from '../../utils/cardUtils';
import { applyHeal } from '../../utils/applyHeal';
import { tryOpenHealResponse } from '../engine/responseWindow';
import { openSkirmishActionWindow } from '../engine/abilities/startOfSkirmish';

/** État de machine de phase : toasters, fenêtres, sous-étapes. */
function resetPhaseMachine(G: GameState): void {
    G.actionWindow = undefined;
    G.responseWindow = undefined;
    G.pendingEvent = undefined;
    G.suspendedResponse = undefined;
    G.woundQueue = undefined;
    G.skirmishes = [];
    G.activeSkirmishId = undefined;
    G.maneuverStep = undefined;
    G.startOfPhaseState = undefined;
    G.musterState = undefined;
    G.assignmentStep = undefined;
    G.archeryState = undefined;
    G.archeryAssignStep = undefined;
    G.archeryWoundsToAssign = undefined;
    G.threatWoundsToAssign = undefined;
    G.archeryAfterResponses = undefined;
    G.pendingActionYieldPlayerId = undefined;
    G.pendingPhaseEnd = undefined;
    G.pendingPhaseAfterResponse = undefined;
    G.nextPhase = undefined;
    G.isFierceAssignment = false;
    G.pendingFierceAssignment = false;
    G.regroupStep = undefined;
    G.awaitingSiteSelection = false;
    G.sanctuaryHeal = undefined;
    G.pendingPlay = undefined;
    G.pendingWhenPlayed = undefined;
    G.pendingYouPlayQueue = undefined;
    G.pendingSiteStartAbility = undefined;
    G.pendingSiteMoveAbility = undefined;
    G.pendingSitePhaseAbility = undefined;
    G.pendingSiteFollowerTransfer = undefined;
    G.pendingFpDiscard = undefined;
    G.pendingDeadPileRemoval = undefined;
    G.sitePhaseAbilityOfferedThisPhase = false;
    G.pendingForcedChoice = undefined;
    G.pendingReveal = undefined;
    G.pendingPutsOnTheOneRing = false;
    G.wearingTheOneRing = undefined;
    G.pendingDeathQueue = undefined;
    clearActionableFlags(G);
}

export const devMoves = {
    devSetTwilight: ({ G }: LotrMoveContext, amount: number) => {
        G.twilightPool = Math.max(0, amount);
    },

    devSetBurdens: ({ G }: LotrMoveContext, deltaOrAmount: number) => {
        const fpId = G.fpPlayerId || '0';
        const fpPlayer = G.players[fpId];
        if (!fpPlayer) return;

        if (Math.abs(deltaOrAmount) === 1) {
            fpPlayer.burdens = Math.max(0, fpPlayer.burdens + deltaOrAmount);
        } else {
            fpPlayer.burdens = Math.max(0, deltaOrAmount);
        }
        setRawStatus(G, `[DEV] Burdens ajustés à ${fpPlayer.burdens}.`);
    },

    devSetThreats: ({ G }: LotrMoveContext, delta: number) => {
        const added = addThreats(G, delta);
        const fpId = G.fpPlayerId || '0';
        const threats = G.players[fpId]?.threats ?? 0;
        const limit = getThreatLimit(G);

        if (delta > 0 && added === 0) {
            setRawStatus(G, `[DEV] Menaces déjà au plafond (${threats}/${limit} compagnons).`);
            return;
        }

        setRawStatus(G, `[DEV] Menaces ajustées à ${threats}/${limit}.`);
    },

    /** ±1 blessure : déjà blessé, sinon 1er non–porteur, sinon 1er compagnon. */
    devAdjustWounds: ({ G }: LotrMoveContext, delta: number) => {
        const fpId = G.fpPlayerId || '0';
        const fpPlayer = G.players[fpId];
        if (!fpPlayer) return;
        const fellowship = fpPlayer.fellowshipArea || [];
        const wounded = fellowship.find((c) => (c.wounds || 0) > 0);
        const nonRingBearer = fellowship.find((c) => !isRingBearerCard(c));
        const card = wounded || nonRingBearer || fellowship[0];
        if (!card) {
            setRawStatus(G, '[DEV] Aucun compagnon FP pour les blessures.');
            return;
        }
        // Soin DEV = vrai soin (file HEAL → Enquëa…), pas un simple compteur.
        if (delta < 0) {
            const removed = applyHeal(G, card, Math.abs(delta), {
                byFreePeoples: true,
            });
            if (removed > 0) {
                tryOpenHealResponse(G);
            }
            setRawStatus(G, `[DEV] ${card.title || card.id} : ${card.wounds || 0} blessure(s).`);
            return;
        }
        const next = Math.max(0, (card.wounds || 0) + delta);
        card.wounds = next;
        setRawStatus(G, `[DEV] ${card.title || card.id} : ${next} blessure(s).`);
    },

    /** ±1 crépuscule imprimé du site courant (test pulse badge site). */
    devAdjustSiteTwilight: ({ G }: LotrMoveContext, delta: number) => {
        const index =
            G.players[G.fpPlayerId || '0']?.currentSiteIndex ??
            G.currentSiteIndex ??
            0;
        const site = G.path?.[index];
        if (!site) {
            setRawStatus(G, '[DEV] Aucun site courant.');
            return;
        }
        site.twilightCost = Math.max(0, (site.twilightCost ?? 0) + delta);
        setRawStatus(G, `[DEV] Site ${index + 1} crépuscule → ${site.twilightCost}.`);
    },

    /** ±1 jeton sur la 1ʳᵉ condition zone de soutien FP qui en a (ou la 1ʳᵉ). */
    devAdjustCultureTokens: ({ G }: LotrMoveContext, delta: number) => {
        const fpId = G.fpPlayerId || '0';
        const fpPlayer = G.players[fpId];
        if (!fpPlayer) return;
        const support = fpPlayer.supportArea || [];
        const withTokens = support.find(
            (card) => tokenCountOnCard(card, 'ANY') > 0
        );
        const card = withTokens || support[0];
        if (!card) {
            setRawStatus(G, '[DEV] Aucune carte en zone de soutien FP pour les jetons.');
            return;
        }
        const culture =
            resolveReinforceCulture(card, 'ANY') ||
            (card.culture as CardCulture);
        if (delta > 0) {
            placeCultureTokens(card, culture, delta);
        } else {
            removeCultureTokensFromCard(card, culture, -delta);
        }
        setRawStatus(G, `[DEV] ${card.title || card.id} : ${tokenCountOnCard(card, 'ANY')} jeton(s) ${culture}.`);
    },

    devSetArchery: ({ G }: LotrMoveContext, amount: number) => {
        const newAmount = Math.max(0, amount);

        if (!G.archeryState) {
            G.archeryState = {
                step: newAmount > 0 ? 'FP_ASSIGN' : 'COMPLETE',
                fpTotal: newAmount,
                shadowTotal: 0,
                fpRemainingWounds: newAmount,
                shadowRemainingWounds: 0,
            };
        } else {
            G.archeryState.fpTotal = newAmount;
            G.archeryState.fpRemainingWounds = newAmount;
            G.archeryState.step =
                newAmount > 0 ? 'FP_ASSIGN' : G.archeryState.step;
        }
        G.archeryWoundsToAssign = newAmount;

        setRawStatus(G, `[DEV] Archerie FP forcée à : ${newAmount}`);
    },

    /** Place la compagnie sur l’emplacement 0–8 du chemin (sites déjà posés ou non). */
    devSetCurrentSite: ({ G }: LotrMoveContext, siteIndex: number) => {
        const index = Math.max(0, Math.min(8, Math.floor(siteIndex)));
        Object.values(G.players).forEach((player) => {
            if (player) player.currentSiteIndex = index;
        });
        G.currentSiteIndex = index;

        const site = G.path?.[index];
        const label =
            site?.name ||
            (site as { title?: string } | null)?.title ||
            site?.id;
        setRawStatus(G, site
            ? `[DEV] Téléport site ${index + 1} : ${label} (pas de crépuscule ni effets move)`
            : `[DEV] Téléport emplacement ${index + 1} (vide)`);
    },

    devSetPhase: ({ G, events }: LotrPhaseContext, targetPhase: string) => {
        resetPhaseMachine(G);

        if (targetPhase === 'regroup') {
            G.regroupStep = 'SHADOW_REFILL';
            if (!G.movesThisTurn) {
                G.movesThisTurn = 1;
            }
        }

        setRawStatus(G, `[DEV] Phase forcée : ${targetPhase}`);
        events?.setPhase?.(targetPhase);

        // setPhase ne rejoue pas onBegin si on est déjà sur cette phase.
        if (targetPhase === 'startOfFellowship' && !G.sanctuaryHeal) {
            onStartOfFellowshipBegin(G, events);
        }
    },

    /**
     * Charge un terrain de playtest DEV (vague en cours, cf. presets.ts).
     * Phase d’atterrissage = celle renvoyée par le preset (défaut Compagnie).
     */
    devLoadPreset: (
        { G, ctx, events }: LotrPhaseContext,
        presetType: DevPresetType
    ) => {
        resetPhaseMachine(G);
        let { startPhase } = applyDevPreset(G, presetType);
        // setPhase vers la phase déjà active : ctx.phase passe à null et
        // onEnd combat vide les skirmishes. Passer est alors refusé
        // (« player not active »).
        if (ctx.phase !== startPhase) {
            events?.setPhase?.(startPhase);
            // onEnd / onBegin de la phase quittée peuvent avoir vidé le terrain.
            ({ startPhase } = applyDevPreset(G, presetType));
        }
        if (startPhase === 'startOfFellowship' && !G.sanctuaryHeal) {
            onStartOfFellowshipBegin(G, events);
        }
        if (startPhase === 'skirmish' && G.activeSkirmishId) {
            openSkirmishActionWindow(G);
        }
    },

    devForceEndPhase: ({ events }: LotrMoveContext) => {
        if (events) {
            events.setActivePlayers?.({ value: { '0': 'play', '1': 'play' } });
            events.endPhase?.();
        }
    },
};