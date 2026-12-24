import React, { useState } from 'react';
import * as S from './styles';
import type { Ctx } from 'boardgame.io';
import type { CardState, GameState } from '../../../../game/types';
import { canonicalPhaseName } from '../../canonicalPhaseName';
import { BiddingWidget } from '../BiddingWidget';
import { useTargeting } from '../../../../contexts/TargetingContext';
import { usePreferencesOptional } from '../../../../contexts/PreferencesContext';
import { useUiMessages } from '../../../../i18n/ui/useUiMessages';
import { shortPhaseLabel } from '../../../../i18n/ui';
import type { ChromeMessages } from '../../../../i18n/ui/chrome';
import { getInstructions } from '../../../../i18n/instructions';
import {
    formatStatusNotice,
    formatStoredStatus,
} from '../../../../i18n/status';
import { localizeGameTerms } from '../../../../i18n/terms';
import { findTargetCard } from '../../../../utils/cardUtils';
import { getAbilityToastClause, getCardText } from '../../../../utils/i18n';
import { FormattedText } from '../../../../utils/FormattedText';
import {
    findOptionalToasterResponseAbility,
    hasPendingSkirmishResponses,
} from '../../../../game/engine/responseWindow';
import { formatAbilityLabelParts } from '../../../../game/engine/abilities/collectAbilities';
import { getEligibleSitePhaseAbilities } from '../../../../game/logic/sitePhaseAbility';
import { movesRemainThisTurn } from '../../../../game/logic/moveLimit';
import { hasActionableStartOfPhaseCards } from '../../../../game/logic/hasActionableStartOfPhaseCards';
import {
    musterPendingFor,
    startOfPhasePendingFor,
    waitingOnOpponentStartOfRegroup,
} from '../../../../game/logic/startOfRegroupDual';
import {
    otherPlayerId,
    playerDisplayName,
} from '../../../../game/logic/playerName';
import { revealNeedsPlayerConfirm } from '../../../../game/logic/pendingReveal';
import { withToasterPlayerName } from '../../../../i18n/ui/toasterPlayerName';
import { submitLobbyLoadout } from '../../../../match/submitLobbyLoadout';
import { findUniqueCardByTargetId } from '../../../../game/engine/abilities/designation';
import { findPendingWhenPlayedAbility } from '../../../../game/engine/abilities/whenPlayed';
import { getCardById } from '../../../../game/cardsData';

function skirmishFighterLabels(
    G: GameState,
    skirmish: { companionId: string; minionIds: string[] },
    lang: 'fr' | 'en' | 'de' | 'it' | 'es'
): { companion: string; minion: string } {
    const fpId = G.fpPlayerId || '0';
    const companion =
        findUniqueCardByTargetId(
            G.players[fpId]?.fellowshipArea || [],
            skirmish.companionId
        ) || findTargetCard(G, skirmish.companionId);
    const minion =
        findUniqueCardByTargetId(G.battlefield || [], skirmish.minionIds[0] || '') ||
        (skirmish.minionIds[0]
            ? findTargetCard(G, skirmish.minionIds[0])
            : null);
    const companionName = companion
        ? getCardText(companion as CardState, lang).title || '…'
        : '…';
    const minionName = minion
        ? getCardText(minion as CardState, lang).title || '…'
        : '…';
    return { companion: companionName, minion: minionName };
}

/**
 * Titre toaster de fenêtre d’actions : jamais le calque « ESCARMOUCHE ».
 * Les titres moteur historiques restent mappés vers le chrome i18n.
 */
function actionWindowToastTitle(
    raw: string | undefined,
    c: ChromeMessages,
    fallback: string
): string {
    if (!raw) return fallback;
    const key = raw
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toUpperCase();
    if (
        key === 'ESCARMOUCHE' ||
        key === 'COMBAT' ||
        key === 'PHASE DE COMBAT'
    ) {
        return c.phases.skirmish.toUpperCase();
    }
    return raw;
}

/** Libellé court d'un mode de capacité de site « play… » (boutons du toaster). */
function sitePhaseModeLabel(ability: any, labels: ChromeMessages): string {
    const m = labels.toast.sitePhaseMode;
    const bits: string[] = [];
    const cost = ability?.cost?.[0] || {};
    (cost.spot || []).forEach((s: any) => {
        const target = (s.target?.[0] || []).join(' ').toLowerCase();
        bits.push(
            target === 'companion'
                ? m.designateCompanions(s.count)
                : m.designateTarget(s.count, target)
        );
    });
    if (cost.discardFromHand)
        bits.push(m.discardFromHand(cost.discardFromHand));
    if (cost.removeBurdens) bits.push(m.removeBurdens(cost.removeBurdens));
    (ability?.effects || []).forEach((e: any) => {
        if (e.type === 'PLAY_FROM_HAND' || e.type === 'PLAY_FROM_DECK_OR_DISCARD') {
            const target = (e.target?.[0] || []).join(' ').toLowerCase();
            bits.push(
                target === 'nazgul'
                    ? m.playNazgul
                    : target === 'minion'
                      ? m.playMinion
                      : m.playTarget(target)
            );
        } else if (e.type === 'DRAW') {
            bits.push(m.draw(e.count));
        } else if (e.type === 'DISCARD') {
            bits.push(m.discardCondition);
        }
    });
    if (bits.length === 0) return labels.common.activateEffect;
    return bits.join(' · ').replace(/^./, (c: string) => c.toUpperCase());
}

interface GameControlsProps {
    G: GameState;
    ctx: Ctx;
    playerID: string | null;
    isMyTurn?: boolean;
    statusMessage?: string;
    awaitingSite: boolean;
    /**
     * Après « Activer » d’un site début de phase : masquer Activer / Passer
     * pendant désignation / pioche.
     */
    siteStartChoiceLocked?: boolean;
    /**
     * Après « Activer » d’un when-played : masquer Activer / Passer
     * pendant la grille pioche/défausse ou la désignation d’hôte.
     */
    whenPlayedChoiceLocked?: boolean;
    moves: {
        submitBid?: (amount: number) => void;
        chooseFirstPlayer?: (wantToBeFirst: boolean) => void;
        submitMulliganChoice?: (doMulligan: boolean) => void;
        endFellowshipPhase?: () => void;
        endShadowPhase?: () => void;
        moveNextSite?: () => void;
        endTurnChoice?: () => void;
        confirmHandRefill?: () => void;
        passActionWindow?: () => void;
        passResponseWindow?: () => void;
        preventPendingEffect?: () => void;
        resolveWhenPlayedChoice?: (
            accept: boolean,
            discardedHandIds?: string[],
            chosenTargetId?: string | string[]
        ) => void;
        resolveSiteStartAbilityChoice?: (accept: boolean) => void;
        resolveSiteMoveAbilityChoice?: (accept: boolean) => void;
        resolveSitePhaseAbilityChoice?: (
            accept: boolean,
            discardedHandIds?: string[],
            chosenTargetId?: string,
            chosenAbilityId?: string
        ) => void;
        resolveSiteFollowerTransferAbilityChoice?: (
            accept: boolean,
            chosenTargetId?: string
        ) => void;
        /** Réponse site optionnelle (Starkhorn…) : Activer → activateAbility. */
        resolveSiteResponseAbilityChoice?: (accept: boolean) => void;
        confirmMuster?: () => void;
        confirmStartOfPhase?: () => void;
        yieldAssignmentToShadow?: () => void;
        passShadowAssignment?: () => void;
        [key: string]: ((...args: any[]) => void) | undefined;
    };
}

export const GameControls: React.FC<GameControlsProps> = ({
    statusMessage,
    ctx,
    playerID,
    awaitingSite,
    siteStartChoiceLocked = false,
    whenPlayedChoiceLocked = false,
    moves,
    G,
}) => {
    const {
        isTargetingActive,
        targetingKind,
        message: targetingMessage,
        onConfirm: targetingOnConfirm,
        confirmLabel: targetingConfirmLabel,
        requestConfirm,
        stopTargeting,
    } = useTargeting();
    const prefs = usePreferencesOptional();
    const cardLanguage = prefs?.cardLanguage ?? 'fr';
    const uiLanguage = prefs?.uiLanguage ?? 'fr';
    const ui = useUiMessages();
    const c = ui.chrome;
    const [lobbyError, setLobbyError] = useState<string | null>(null);
    const ins = getInstructions(uiLanguage);

    if (!G || !ctx) return null;

    const currentPlayerId = playerID ?? '0';
    const opponentPlayerId = otherPlayerId(currentPlayerId);
    const opponentName = playerDisplayName(G, opponentPlayerId);
    /** Phrase toaster avec le nom adversaire dans un span stylable. */
    const named = (format: (name: string) => string) =>
        withToasterPlayerName(format, opponentName);

    // 🟢 RÔLES DYNAMIQUES
    const fpPlayerId = G.fpPlayerId || '0';
    const shadowPlayerId = fpPlayerId === '0' ? '1' : '0';

    // 🟢 PHASE D'ENCHÈRE / SETUP
    const setupStep = G.setupState?.step;
    const isSetupPhase =
        ctx.phase === 'setup' && Boolean(setupStep) && setupStep !== 'COMPLETE';

    const isLobbyStep = isSetupPhase && setupStep === 'LOBBY';
    const isBiddingStep = isSetupPhase && setupStep === 'BIDDING';
    const isChoosingFirstStep = isSetupPhase && setupStep === 'CHOOSING_FIRST';
    const isMulliganStep = isSetupPhase && setupStep === 'MULLIGAN';
    const lobbyReady =
        Boolean(G.setupState?.loadouts?.[currentPlayerId]?.ready);

    const currentBid = G.setupState?.bids?.[currentPlayerId];
    const hasAlreadyBid = currentBid !== null && currentBid !== undefined;

    const mulliganChoice = G.setupState?.mulligans?.[currentPlayerId];
    const hasMadeMulliganChoice =
        mulliganChoice !== null && mulliganChoice !== undefined;

    const isAuctionWinner = G.setupState?.auctionWinnerId === currentPlayerId;

    // 🟢 MUSTER STATE
    const isMusterStep =
        ctx.phase === 'startOfRegroup' &&
        (G.regroupStep === 'MUSTER_STEP' ||
            G.regroupStep === 'START_OF_REGROUP') &&
        Boolean(G.musterState);
    const myMusterState = isMusterStep
        ? G.musterState?.players?.[currentPlayerId]
        : null;

    // 🟢 START OF PHASE (MÉCANIQUE UNIVERSELLE DE DÉBUT DE PHASE)
    const isStartOfPhaseStep =
        (ctx.phase?.startsWith('startOf') ?? false) ||
        G.regroupStep === 'START_OF_REGROUP' ||
        G.maneuverStep === 'MANEUVER_START';

    const myStartOfPhaseState = isStartOfPhaseStep
        ? G.startOfPhaseState?.players?.[currentPlayerId]
        : null;
    const startOfPhaseHasActions =
        Boolean(isStartOfPhaseStep) &&
        Boolean(myStartOfPhaseState) &&
        !myStartOfPhaseState?.isDone &&
        hasActionableStartOfPhaseCards(
            G.players[currentPlayerId],
            G,
            currentPlayerId,
            ctx.phase || ''
        );

    const targetSiteIdx =
        G.players[fpPlayerId]?.currentSiteIndex ?? G.currentSiteIndex ?? 0;

    const siteSelectorPlayerId =
        targetSiteIdx === 0 ? fpPlayerId : shadowPlayerId;

    // 🟢 1. DÉTERMINATION DU JOUEUR QUI DOIT AGIR
    const isActionWindowActive = G.actionWindow?.isOpen ?? false;
    const isResponseWindowActive = G.responseWindow?.isOpen ?? false;
    const isWhenPlayedChoiceActive = Boolean(G.pendingWhenPlayed);
    const isSiteStartAbilityActive = Boolean(G.pendingSiteStartAbility);
    const isSiteMoveAbilityActive = Boolean(G.pendingSiteMoveAbility);
    const isSitePhaseAbilityActive = Boolean(G.pendingSitePhaseAbility);
    const isSiteFollowerTransferActive = Boolean(
        G.pendingSiteFollowerTransfer
    );
    const isFpDiscardActive = Boolean(G.pendingFpDiscard);
    const isDeadPileRemovalActive = Boolean(G.pendingDeadPileRemoval);
    const isSitePhaseDesignationActive = Boolean(
        G.pendingSitePhaseDesignation
    );
    const sitePhaseModes = isSitePhaseAbilityActive
        ? getEligibleSitePhaseAbilities(G)
        : [];
    const isForcedChoiceActive = Boolean(G.pendingForcedChoice);
    const isRevealActive = Boolean(G.pendingReveal);
    const optionalResponseCandidate =
        isResponseWindowActive && G.responseWindow?.activePlayerId != null
            ? findOptionalToasterResponseAbility(
                  G,
                  String(G.responseWindow.activePlayerId)
              )
            : null;
    const isOptionalResponseToasterActive = Boolean(
        optionalResponseCandidate
    );

    const isAwaitingSiteActive =
        awaitingSite &&
        (ctx.phase === 'setup' ||
            ctx.phase === 'fellowship' ||
            ctx.phase === 'regroup');

    const isShadowActing =
        ctx.phase === 'shadow' ||
        G.regroupStep === 'SHADOW_REFILL' ||
        (ctx.phase === 'assignment' && G.assignmentStep === 'SHADOW_ASSIGN');

    const actingPlayerId = isSetupPhase
        ? currentPlayerId
        : isRevealActive
          ? revealNeedsPlayerConfirm(G, currentPlayerId)
            ? currentPlayerId
            : opponentPlayerId
        : isResponseWindowActive
          ? G.responseWindow!.activePlayerId
          : isForcedChoiceActive
            ? G.pendingForcedChoice!.playerId
          : G.pendingSiteCharacterWounds
            ? G.pendingSiteCharacterWounds.playerId
          : isSiteStartAbilityActive
            ? G.pendingSiteStartAbility!.playerId
          : isSiteMoveAbilityActive
            ? G.pendingSiteMoveAbility!.playerId
          : isSitePhaseAbilityActive
            ? G.pendingSitePhaseAbility!.playerId
          : isSitePhaseDesignationActive
            ? G.pendingSitePhaseDesignation!.playerId
          : isSiteFollowerTransferActive
            ? G.pendingSiteFollowerTransfer!.playerId
          : isFpDiscardActive
            ? G.pendingFpDiscard!.playerId
          : isDeadPileRemovalActive
            ? G.pendingDeadPileRemoval!.playerId
          : isWhenPlayedChoiceActive
            ? G.pendingWhenPlayed!.playerId
          : isActionWindowActive
            ? G.actionWindow!.activePlayerId
            : isAwaitingSiteActive
              ? siteSelectorPlayerId
              : isShadowActing
                ? shadowPlayerId
                : fpPlayerId;

    const actingPlayer = G.players?.[actingPlayerId];
    const isMyTurnToAct =
        String(currentPlayerId) === String(actingPlayerId);

    // 🟢 2. ÉTAPE DE REGROUPEMENT SPÉCIFIQUE
    const threatWoundsPending = (G.threatWoundsToAssign ?? 0) > 0;
    const siteCharacterWoundsPending = Boolean(G.pendingSiteCharacterWounds);

    const isRegroupDecision =
        !threatWoundsPending &&
        !siteCharacterWoundsPending &&
        !isSiteMoveAbilityActive &&
        !isActionWindowActive &&
        !isResponseWindowActive &&
        ctx.phase === 'regroup' &&
        G.regroupStep === 'FP_DECISION' &&
        currentPlayerId === fpPlayerId;

    // Étape regroupement fait foi : ne pas masquer refill si une AW /
    // réponse orpheline traîne (sinon l’Ombre « saute » toute sa tranche).
    const isShadowRefill =
        !threatWoundsPending &&
        !siteCharacterWoundsPending &&
        ctx.phase === 'regroup' &&
        G.regroupStep === 'SHADOW_REFILL' &&
        currentPlayerId === shadowPlayerId;

    const isFpRefill =
        !threatWoundsPending &&
        !siteCharacterWoundsPending &&
        ctx.phase === 'regroup' &&
        G.regroupStep === 'FP_REFILL' &&
        currentPlayerId === fpPlayerId;

    // 🟢 3. AUTRES ACTIONS STANDARD DE PHASE
    const isFellowshipAction =
        !threatWoundsPending &&
        !siteCharacterWoundsPending &&
        !isActionWindowActive &&
        !isResponseWindowActive &&
        !isAwaitingSiteActive &&
        ctx.phase === 'fellowship' &&
        currentPlayerId === fpPlayerId;

    const isShadowAction =
        !threatWoundsPending &&
        !siteCharacterWoundsPending &&
        !isSitePhaseAbilityActive &&
        !isActionWindowActive &&
        !isResponseWindowActive &&
        ctx.phase === 'shadow' &&
        currentPlayerId === shadowPlayerId;

    // 🟢 4. CONFIGURATION DYNAMIQUE DU TOASTER
    let toastConfig: {
        show: boolean;
        title: string;
        body: React.ReactNode;
        showPassButton: boolean;
        forcedOptionLabels?: string[];
        cancelableChoice?: boolean;
        type?:
            | 'LOBBY'
            | 'BIDDING'
            | 'CHOOSING_FIRST'
            | 'MULLIGAN'
            | 'MUSTER'
            | 'START_OF_PHASE'
            | 'SITE_START_ABILITY'
            | 'SITE_MOVE_ABILITY'
            /** Après Activer : désignation (reinforce / heal…) — Passer = refuser l’effet. */
            | 'SITE_MOVE_DESIGNATION'
            | 'SITE_PHASE_ABILITY'
            | 'SITE_PHASE_DESIGNATION'
            | 'SITE_FOLLOWER_TRANSFER'
            | 'SITE_FOLLOWER_TRANSFER_DESIGNATION'
            | 'FP_DISCARD'
            | 'DEAD_PILE_REMOVAL'
            | 'OPTIONAL_RESPONSE_ABILITY'
            | 'ASSIGNMENT_YIELD'
            | 'ASSIGNMENT_PASS'
            | 'RESPONSE'
            | 'WHEN_PLAYED_CHOICE'
            | 'FORCED_CHOICE'
            | 'TARGETING_CANCEL'
            | 'STANDARD';
    } = {
        show: false,
        title: c.toast.actionRequired,
        body: '',
        showPassButton: false,
        type: 'STANDARD',
    };

    if (isLobbyStep) {
        toastConfig = {
            show: true,
            title: c.toast.lobby,
            body: (
                <>
                    {lobbyReady
                        ? named(c.toast.lobbyReadyWaiting)
                        : c.toast.lobbyWaiting}
                    <br />
                    {c.toast.lobbyCampsHint}
                    {lobbyError && !lobbyReady && (
                        <>
                            <br />
                            <span style={{ color: '#ff8f8f' }}>
                                {c.toast.lobbyDeckInvalid(lobbyError)}
                            </span>
                        </>
                    )}
                </>
            ),
            showPassButton: false,
            type: 'LOBBY',
        };
    } else if (isBiddingStep && !hasAlreadyBid) {
        // Toaster = widget de mise seulement. Après mise → bandeau d’attente.
        toastConfig = {
            show: true,
            title: c.toast.burdenBid,
            body: c.toast.burdenBidBody,
            showPassButton: false,
            type: 'BIDDING',
        };
    } else if (isChoosingFirstStep) {
        toastConfig = {
            show: true,
            title: c.toast.chooseFirst,
            body: isAuctionWinner
                ? c.toast.chooseFirstWin
                : named(c.toast.chooseFirstWaitNamed),
            showPassButton: false,
            type: 'CHOOSING_FIRST',
        };
    } else if (isMulliganStep) {
        toastConfig = {
            show: true,
            title: c.toast.mulligan,
            body: hasMadeMulliganChoice
                ? named(c.common.waitingFor)
                : c.toast.mulliganBody,
            showPassButton: false,
            type: 'MULLIGAN',
        };
    } else if (
        isMusterStep &&
        musterPendingFor(G, currentPlayerId)
    ) {
        // Rassembleur encore à faire — parallèle avec l’adversaire.
        toastConfig = {
            show: true,
            title: c.toast.muster,
            body: c.toast.musterBody(myMusterState!.allowedCount),
            showPassButton: false,
            type: 'MUSTER',
        };
    } else if (isForcedChoiceActive && !isMyTurnToAct) {
        toastConfig = {
            show: true,
            title: G.pendingForcedChoice?.title || c.toast.forcedChoice,
            body: named(c.common.waitingFor),
            showPassButton: false,
            type: 'STANDARD',
        };
    } else if (
        isForcedChoiceActive &&
        isMyTurnToAct &&
        !G.pendingForcedChoice?.needsHandDiscard &&
        !G.pendingForcedChoice?.needsExertTargets
    ) {
        // Avant « début de phase » : sinon Pelennor Flat (etc.) reste invisible
        // derrière un dual-wait startOfPhase.
        const forcedSource = G.pendingForcedChoice
            ? (findTargetCard(
                  G,
                  G.pendingForcedChoice.sourceInstanceId
              ) as CardState | null)
            : null;
        const forcedAbility = forcedSource?.abilities?.find(
            (ab) => ab.id === G.pendingForcedChoice?.abilityId
        );
        const chooseOne = forcedAbility?.effects?.find(
            (e) => e.type === 'CHOOSE_ONE'
        );
        const optionLabels =
            G.pendingForcedChoice?.options?.map((o) => o.label) ||
            (chooseOne && chooseOne.type === 'CHOOSE_ONE'
                ? chooseOne.options.map((o) => o.label)
                : []);
        const isToPlayCost =
            G.pendingForcedChoice?.abilityId === '__TO_PLAY_COST__';
        toastConfig = {
            show: true,
            title: isToPlayCost
                ? c.toast.toPlayCost
                : !G.pendingForcedChoice?.title ||
                    G.pendingForcedChoice.title === 'CHOIX FORCÉ'
                  ? c.toast.forcedChoice
                  : G.pendingForcedChoice.title,
            body:
                formatStoredStatus(
                    uiLanguage,
                    G.statusNotice,
                    G.statusMessage
                ) ||
                localizeGameTerms(
                    G.pendingForcedChoice?.message || '',
                    uiLanguage
                ) ||
                c.toast.chooseOption,
            showPassButton: false,
            type: 'FORCED_CHOICE',
            forcedOptionLabels: optionLabels,
            cancelableChoice: Boolean(G.pendingForcedChoice?.cancelable),
        };
    } else if (
        isForcedChoiceActive &&
        isMyTurnToAct &&
        (G.pendingForcedChoice?.needsHandDiscard ||
            G.pendingForcedChoice?.needsExertTargets)
    ) {
        toastConfig = {
            show: true,
            title:
                G.pendingForcedChoice?.title ||
                (G.pendingForcedChoice?.needsExertTargets
                    ? c.toast.exert
                    : c.toast.discard),
            body:
                formatStoredStatus(
                    uiLanguage,
                    G.statusNotice,
                    G.statusMessage
                ) ||
                (G.pendingForcedChoice?.needsExertTargets
                    ? ins.forcedChoiceExert(
                          G.pendingForcedChoice.needsExertTargets
                      )
                    : ins.forcedChoiceHand(
                          G.pendingForcedChoice.needsHandDiscard || 0
                      )),
            showPassButton: false,
            type: 'FORCED_CHOICE',
        };
    } else if (isSiteStartAbilityActive && isMyTurnToAct) {
        const siteSource = G.pendingSiteStartAbility
            ? (findTargetCard(
                  G,
                  G.pendingSiteStartAbility.siteInstanceId
              ) as CardState | null)
            : null;
        const siteAbility = siteSource?.abilities?.find(
            (ab) => ab.id === G.pendingSiteStartAbility?.abilityId
        );
        const siteClause = getAbilityToastClause(siteAbility, siteSource, cardLanguage);
        // Flux en cours (désignation / pioche) : info seule, plus Activer / Passer.
        toastConfig = {
            show: true,
            title: c.toast.siteEffect,
            body: siteClause ? (
                <FormattedText text={siteClause} />
            ) : (
                formatStoredStatus(
                    uiLanguage,
                    G.statusNotice,
                    G.statusMessage
                ) || c.toast.siteEffectOptional
            ),
            showPassButton: false,
            type: siteStartChoiceLocked
                ? 'STANDARD'
                : 'SITE_START_ABILITY',
        };
    } else if (isSiteStartAbilityActive && !isMyTurnToAct) {
        toastConfig = {
            show: true,
            title: c.toast.siteEffect,
            body: named(c.toast.siteDecideWait),
            showPassButton: false,
            type: 'STANDARD',
        };
    } else if (isSiteMoveAbilityActive && isMyTurnToAct && !isTargetingActive) {
        const siteSource = G.pendingSiteMoveAbility
            ? (findTargetCard(
                  G,
                  G.pendingSiteMoveAbility.siteInstanceId
              ) as CardState | null)
            : null;
        const siteAbility = siteSource?.abilities?.find(
            (ab) => ab.id === G.pendingSiteMoveAbility?.abilityId
        );
        const siteClause = getAbilityToastClause(siteAbility, siteSource, cardLanguage);
        toastConfig = {
            show: true,
            title: G.pendingSiteMoveAbility?.fromDeparture
                ? c.toast.siteEffectLeft
                : c.toast.siteEffect,
            body: siteClause ? (
                <FormattedText text={siteClause} />
            ) : (
                formatStoredStatus(
                    uiLanguage,
                    G.statusNotice,
                    G.statusMessage
                ) || c.toast.siteEffectOptional
            ),
            showPassButton: false,
            type: 'SITE_MOVE_ABILITY',
        };
    } else if (isSiteMoveAbilityActive && !isMyTurnToAct) {
        toastConfig = {
            show: true,
            title: c.toast.siteEffect,
            body: named(c.toast.siteDecideWait),
            showPassButton: false,
            type: 'STANDARD',
        };
    } else if (isSitePhaseAbilityActive && isMyTurnToAct) {
        const siteSource = G.pendingSitePhaseAbility
            ? (findTargetCard(
                  G,
                  G.pendingSitePhaseAbility.siteInstanceId
              ) as CardState | null)
            : null;
        const siteAbility = siteSource?.abilities?.find(
            (ab) => ab.id === G.pendingSitePhaseAbility?.abilityId
        );
        const siteClause = getAbilityToastClause(siteAbility, siteSource, cardLanguage);
        toastConfig = {
            show: true,
            title: c.toast.siteEffect,
            body: siteClause ? (
                <FormattedText text={siteClause} />
            ) : (
                formatStoredStatus(
                    uiLanguage,
                    G.statusNotice,
                    G.statusMessage
                ) || c.toast.siteEffectOptional
            ),
            showPassButton: false,
            type: 'SITE_PHASE_ABILITY',
        };
    } else if (isSitePhaseAbilityActive && !isMyTurnToAct) {
        toastConfig = {
            show: true,
            title: c.toast.siteEffect,
            body: named(c.toast.siteDecideWait),
            showPassButton: false,
            type: 'STANDARD',
        };
    } else if (isSiteFollowerTransferActive && isMyTurnToAct && !isTargetingActive) {
        const siteSource = G.pendingSiteFollowerTransfer
            ? (findTargetCard(
                  G,
                  G.pendingSiteFollowerTransfer.siteInstanceId
              ) as CardState | null)
            : null;
        const siteAbility = siteSource?.abilities?.find(
            (ab) => ab.id === G.pendingSiteFollowerTransfer?.abilityId
        );
        const siteClause = getAbilityToastClause(siteAbility, siteSource, cardLanguage);
        toastConfig = {
            show: true,
            title: c.toast.siteEffect,
            body: siteClause ? (
                <FormattedText text={siteClause} />
            ) : (
                formatStoredStatus(
                    uiLanguage,
                    G.statusNotice,
                    G.statusMessage
                ) || c.toast.siteFollowerExert
            ),
            showPassButton: false,
            type: 'SITE_FOLLOWER_TRANSFER',
        };
    } else if (isSiteFollowerTransferActive && !isMyTurnToAct) {
        toastConfig = {
            show: true,
            title: c.toast.siteEffect,
            body: named(c.toast.siteDecideWait),
            showPassButton: false,
            type: 'STANDARD',
        };
    } else if (isFpDiscardActive && isMyTurnToAct) {
        const fpExert = G.pendingFpDiscard?.kind === 'EXERT';
        toastConfig = {
            show: true,
            title: fpExert ? c.toast.exert : c.toast.discard,
            body:
                formatStoredStatus(
                    uiLanguage,
                    G.statusNotice,
                    G.statusMessage
                ) ||
                (fpExert
                    ? c.toast.exertAMan
                    : c.toast.discardPossessionOrCondition),
            showPassButton: false,
            type: 'FP_DISCARD',
        };
    } else if (isFpDiscardActive && !isMyTurnToAct) {
        const fpExert = G.pendingFpDiscard?.kind === 'EXERT';
        toastConfig = {
            show: true,
            title: fpExert ? c.toast.exert : c.toast.discard,
            body: fpExert
                ? c.toast.fpChooseExertMan
                : c.toast.fpChooseDiscard,
            showPassButton: false,
            type: 'STANDARD',
        };
    } else if (isSitePhaseDesignationActive && isMyTurnToAct) {
        toastConfig = {
            show: true,
            title: c.toast.siteEffect,
            body:
                formatStoredStatus(
                    uiLanguage,
                    G.statusNotice,
                    G.statusMessage
                ) || c.toast.discardConditionInPlay,
            showPassButton: false,
            type: 'SITE_PHASE_DESIGNATION',
        };
    } else if (isSitePhaseDesignationActive && !isMyTurnToAct) {
        toastConfig = {
            show: true,
            title: c.toast.siteEffect,
            body: c.toast.shadowChooseCondition,
            showPassButton: false,
            type: 'STANDARD',
        };
    } else if (isDeadPileRemovalActive && isMyTurnToAct) {
        toastConfig = {
            show: true,
            title: c.toast.siteEffect,
            body:
                formatStoredStatus(
                    uiLanguage,
                    G.statusNotice,
                    G.statusMessage
                ) || c.toast.deadPileRemoveYou,
            showPassButton: false,
            type: 'DEAD_PILE_REMOVAL',
        };
    } else if (isDeadPileRemovalActive && !isMyTurnToAct) {
        toastConfig = {
            show: true,
            title: c.toast.siteEffect,
            body: c.toast.deadPileRemoveWait,
            showPassButton: false,
            type: 'STANDARD',
        };
    } else if (
        isStartOfPhaseStep &&
        startOfPhasePendingFor(G, currentPlayerId)
    ) {
        toastConfig = {
            show: true,
            title: c.toast.startOfPhase,
            body: startOfPhaseHasActions
                ? ins.startOfPhaseAct
                : ins.startOfPhaseValidate,
            showPassButton: false,
            type: 'START_OF_PHASE',
        };
    } else if (waitingOnOpponentStartOfRegroup(G, currentPlayerId)) {
        // Uniquement quand MOI j’ai tout fini et l’adversaire non (dual parallèle).
        toastConfig = {
            show: true,
            title: '',
            body: named(c.common.waitingFor),
            showPassButton: false,
            type: 'STANDARD',
        };
    } else if (isShadowRefill) {
        // Avant les réponses : l’étape SHADOW_REFILL ne doit pas rester invisible.
        toastConfig = {
            show: true,
            title: c.toast.shadowRefill,
            body: c.toast.shadowRefillBody,
            showPassButton: false,
            type: 'STANDARD',
        };
    } else if (isFpRefill) {
        toastConfig = {
            show: true,
            title: c.toast.fpRefill,
            body: c.toast.fpRefillBody,
            showPassButton: false,
            type: 'STANDARD',
        };
    } else if (
        isResponseWindowActive &&
        isMyTurnToAct &&
        isOptionalResponseToasterActive &&
        optionalResponseCandidate
    ) {
        const { source, ability } = optionalResponseCandidate;
        const isSiteSource =
            source.kind === 'SITE' || source.type === 'SITE';
        const parts = formatAbilityLabelParts(
            ability,
            source,
            undefined,
            uiLanguage
        );
        const shortClause = [parts.cost, parts.effect]
            .filter(Boolean)
            .join(' : ');
        const siteClause = getAbilityToastClause(ability, source, cardLanguage);
        const bodyText =
            shortClause ||
            siteClause ||
            formatStoredStatus(
                uiLanguage,
                G.statusNotice,
                G.statusMessage
            ) || c.toast.optionalEffectHint;
        toastConfig = {
            show: true,
            title: isSiteSource ? c.toast.siteEffect : c.toast.response,
            body: <FormattedText text={bodyText} />,
            showPassButton: false,
            type: 'OPTIONAL_RESPONSE_ABILITY',
        };
    } else if (isResponseWindowActive && isMyTurnToAct) {
        const windowNotice = G.responseWindow?.notice;
        const responseBody =
            (windowNotice?.key
                ? formatStatusNotice(
                      uiLanguage,
                      windowNotice.key,
                      windowNotice.params
                  )
                : '') ||
            G.responseWindow?.message ||
            formatStoredStatus(
                uiLanguage,
                G.statusNotice,
                G.statusMessage
            ) ||
            c.toast.respondOrPass;
        toastConfig = {
            show: true,
            title: c.toast.response,
            body: responseBody,
            showPassButton: G.responseWindow?.canPass ?? true,
            type: 'RESPONSE',
        };
    } else if (isResponseWindowActive && !isMyTurnToAct) {
        const pendingType = G.pendingEvent?.type;
        const waitingBody =
            pendingType === 'ABOUT_TO_FORCE_ASSIGN'
                ? c.toast.preventAssignWait
                : pendingType === 'ABOUT_TO_EXHAUST'
                  ? c.toast.preventExhaustWait
                  : pendingType === 'ABOUT_TO_ADD_THREATS'
                    ? c.toast.preventThreatsWait
                    : pendingType === 'ABOUT_TO_CANCEL_SKIRMISH'
                      ? named(c.toast.preventCancelSkirmishWait)
                      : named(ins.responseWait);
        toastConfig = {
            show: true,
            title: c.toast.response,
            body: waitingBody,
            showPassButton: false,
            type: 'RESPONSE',
        };
    } else if (
        isWhenPlayedChoiceActive &&
        isMyTurnToAct &&
        whenPlayedChoiceLocked &&
        !isTargetingActive
    ) {
        // Grille ouverte : la modal porte la consigne, plus de toaster.
        toastConfig = {
            show: false,
            title: '',
            body: '',
            showPassButton: false,
            type: 'STANDARD',
        };
    } else if (
        isWhenPlayedChoiceActive &&
        isMyTurnToAct &&
        !whenPlayedChoiceLocked
    ) {
        const whenPlayedSource = G.pendingWhenPlayed
            ? (findTargetCard(
                  G,
                  G.pendingWhenPlayed.sourceInstanceId
              ) as CardState | null)
            : null;
        const whenPlayedAbility = findPendingWhenPlayedAbility(
            whenPlayedSource,
            G.pendingWhenPlayed
        );
        const fromSite = Boolean(G.pendingWhenPlayed?.fromSite);
        const triggerType = whenPlayedAbility?.trigger?.type;
        const isStartOfSkirmish = triggerType === 'START_OF_SKIRMISH';
        // YOU_PLAY = réponse optionnelle : titre RÉPONSE (le corps a déjà
        // « Chaque fois… » — pas un second bandeau « CHAQUE FOIS »).
        // Suite de victoire (Hope is Kindled…) : même registre.
        const isYouPlayResponse =
            triggerType === 'YOU_PLAY' ||
            Boolean(G.pendingWhenPlayed?.syntheticAbility);
        const clauseCard = G.pendingWhenPlayed?.clauseCardId
            ? getCardById(G.pendingWhenPlayed.clauseCardId)
            : undefined;
        // Clause de l’ability seule (pas tout le gametext) — textFr ou alignement EN→FR.
        const clause = getAbilityToastClause(
            whenPlayedAbility,
            clauseCard || whenPlayedSource,
            cardLanguage
        );
        toastConfig = {
            show: true,
            title: fromSite
                ? 'EFFET DU SITE'
                : isStartOfSkirmish
                  ? c.toast.startOfSkirmish
                  : isYouPlayResponse
                    ? c.toast.response
                    : c.toast.whenYouPlay,
            body: clause ? (
                <FormattedText text={clause} />
            ) : (
                formatStoredStatus(
                    uiLanguage,
                    G.statusNotice,
                    G.statusMessage
                ) || c.toast.optionalEffectHint
            ),
            showPassButton: false,
            type: 'WHEN_PLAYED_CHOICE',
        };
    } else if (isWhenPlayedChoiceActive && !isMyTurnToAct) {
        const whenPlayedSource = G.pendingWhenPlayed
            ? (findTargetCard(
                  G,
                  G.pendingWhenPlayed.sourceInstanceId
              ) as CardState | null)
            : null;
        const whenPlayedAbility = findPendingWhenPlayedAbility(
            whenPlayedSource,
            G.pendingWhenPlayed
        );
        const isStartOfSkirmish =
            whenPlayedAbility?.trigger?.type === 'START_OF_SKIRMISH';
        toastConfig = {
            show: true,
            title: isStartOfSkirmish
                ? c.toast.startOfSkirmish
                : c.toast.optionalEffect,
            body: named(c.common.waitingFor),
            showPassButton: false,
            type: 'STANDARD',
        };
    } else if (G.pendingReveal) {
        const revealViewer =
            G.pendingReveal.viewerId || G.pendingReveal.playerId;
        const revealZone = G.pendingReveal.zone || 'DECK_TOP';
        const iMustConfirmReveal = revealNeedsPlayerConfirm(
            G,
            currentPlayerId
        );
        if (G.pendingReveal.choosingBonusTarget) {
            toastConfig = {
                show: true,
                title: c.toast.reveal,
                body:
                    revealViewer === currentPlayerId
                        ? c.toast.revealChooseBonus
                        : named(c.toast.revealWaitOtherConfirm),
                showPassButton: false,
                type: 'STANDARD',
            };
        } else if (G.pendingReveal.ordering) {
            toastConfig = {
                show: true,
                title: c.toast.reveal,
                body:
                    revealViewer === currentPlayerId
                        ? c.toast.revealOrderBottom
                        : named(c.toast.revealWaitOtherConfirm),
                showPassButton: false,
                type: 'STANDARD',
            };
        } else if (iMustConfirmReveal) {
            const mayDiscard =
                Boolean(G.pendingReveal?.aftermath?.mayDiscardOne) &&
                revealViewer === currentPlayerId;
            toastConfig = {
                show: true,
                title: c.toast.reveal,
                body:
                    revealZone === 'HAND'
                        ? mayDiscard
                            ? c.toast.revealHandMayDiscard
                            : c.toast.revealHandView
                        : G.pendingReveal.keepOnTop
                          ? c.toast.revealOwnDeckTop
                          : c.toast.revealDeckTop,
                showPassButton: false,
                type: 'STANDARD',
            };
        } else {
            toastConfig = {
                show: true,
                title: c.toast.reveal,
                body: named(c.toast.revealWaitOtherConfirm),
                showPassButton: false,
                type: 'STANDARD',
            };
        }
    } else if ((G.threatWoundsToAssign ?? 0) > 0) {
        const remaining = G.threatWoundsToAssign ?? 0;
        toastConfig = {
            show: true,
            title: c.toast.threats,
            body:
                currentPlayerId === fpPlayerId
                    ? c.toast.threatWoundsAssign(remaining)
                    : c.toast.threatWoundsWait,
            showPassButton: false,
            type: 'STANDARD',
        };
    } else if (G.pendingSiteCharacterWounds) {
        const pending = G.pendingSiteCharacterWounds;
        const isAssigner = String(currentPlayerId) === String(pending.playerId);
        toastConfig = {
            show: true,
            title: c.toast.siteWounds,
            body: isAssigner
                ? c.toast.siteWoundsAssign(pending.remaining)
                : named(c.toast.siteWoundsWait),
            showPassButton: false,
            type: 'STANDARD',
        };
    } else if (isActionWindowActive && isMyTurnToAct) {
        const phaseForAct = shortPhaseLabel(
            c,
            canonicalPhaseName(ctx.phase)
        );
        toastConfig = {
            show: true,
            title: actionWindowToastTitle(
                G.actionWindow?.title,
                c,
                c.toast.yourTurnToRespond
            ),
            // Message moteur = « Au tour de {nom}… » (vue partagée) ;
            // côté local : actions/cartes de la phase courante.
            body: c.toast.actOrPass(phaseForAct),
            showPassButton: G.actionWindow?.canPass ?? true,
            type: 'STANDARD',
        };
    } else if (isActionWindowActive && !isMyTurnToAct) {
        toastConfig = {
            show: true,
            title: actionWindowToastTitle(
                G.actionWindow?.title,
                c,
                c.toast.yourTurnToAct
            ),
            body: named(c.common.waitingFor),
            showPassButton: false,
            type: 'STANDARD',
        };
    } else if (
        isAwaitingSiteActive &&
        currentPlayerId === siteSelectorPlayerId
    ) {
        const siteNumber = targetSiteIdx + 1;
        toastConfig = {
            show: true,
            title: c.toast.siteChoiceN(siteNumber),
            body:
                targetSiteIdx === 0
                    ? c.toast.placeSite1Body
                    : c.toast.placeNextSiteBody,
            showPassButton: false,
            type: 'STANDARD',
        };
    } else if (isAwaitingSiteActive) {
        toastConfig = {
            show: true,
            title: c.toast.siteChoice,
            body: named(c.common.waitingFor),
            showPassButton: false,
            type: 'STANDARD',
        };
    } else if (
        !isResponseWindowActive &&
        ctx.phase === 'assignment' &&
        G.assignmentStep === 'FP_ASSIGN' &&
        currentPlayerId === fpPlayerId
    ) {
        toastConfig = {
            show: true,
            title: c.toast.assignment,
            body: c.toast.yieldAssignmentAsk,
            showPassButton: false,
            type: 'ASSIGNMENT_YIELD',
        };
    } else if (
        !isResponseWindowActive &&
        ctx.phase === 'assignment' &&
        G.assignmentStep === 'SHADOW_ASSIGN'
    ) {
        toastConfig =
            currentPlayerId === shadowPlayerId
                ? {
                      show: true,
                      title: c.toast.assignment,
                      body: c.toast.shadowAssignYou,
                      showPassButton: false,
                      type: 'ASSIGNMENT_PASS',
                  }
                : {
                      show: true,
                      title: c.toast.assignment,
                      body: c.toast.shadowAssignWait,
                      showPassButton: false,
                      type: 'STANDARD',
                  };
    }

    // Désignation après Activer (Morannon reinforce, Crossroads heal…) :
    // même famille de toaster que Activer/Passer, pas un « CHOIX DE CIBLE » à part.
    if (
        isSiteMoveAbilityActive &&
        isMyTurnToAct &&
        isTargetingActive &&
        targetingKind === 'DESIGNATION'
    ) {
        toastConfig = {
            show: true,
            title: c.toast.siteEffect,
            body: (
                <FormattedText
                    text={targetingMessage || c.toast.chooseTargetBody}
                />
            ),
            showPassButton: false,
            type: 'SITE_MOVE_DESIGNATION',
        };
    } else if (
        isSiteFollowerTransferActive &&
        isMyTurnToAct &&
        isTargetingActive &&
        targetingKind === 'DESIGNATION'
    ) {
        toastConfig = {
            show: true,
            title: c.toast.siteEffect,
            body: (
                <FormattedText
                    text={
                        targetingMessage || c.toast.chooseExertCompanion
                    }
                />
            ),
            showPassButton: false,
            type: 'SITE_FOLLOWER_TRANSFER_DESIGNATION',
        };
    } else if (
        isTargetingActive &&
        (targetingKind === 'DESIGNATION' ||
            targetingKind === 'HAND_DISCARD' ||
            targetingKind === 'HAND_PICK' ||
            targetingKind === 'SITE_REPLACE' ||
            targetingKind === 'SITE_REPLACE_PATH' ||
            targetingKind === 'SITE_ATTACH' ||
            targetingKind === 'SITE_STACK' ||
            targetingKind === 'STACK_PLAY' ||
            targetingKind === 'SANCTUARY_HEAL') &&
        targetingMessage
    ) {
        toastConfig = {
            show: true,
            title:
                targetingKind === 'HAND_DISCARD'
                    ? c.toast.discard
                    : targetingKind === 'HAND_PICK'
                      ? c.toast.stack
                      : targetingKind === 'SITE_REPLACE'
                        ? c.toast.replaceSite
                        : targetingKind === 'SITE_REPLACE_PATH'
                          ? c.toast.replaceSite
                          : targetingKind === 'SITE_ATTACH'
                            ? c.toast.playOnSite
                            : targetingKind === 'SITE_STACK'
                              ? c.toast.stackOnSite
                              : targetingKind === 'STACK_PLAY'
                                ? c.toast.playFromStack
                                : targetingKind === 'SANCTUARY_HEAL'
                                  ? c.toast.sanctuary
                                  : c.toast.chooseTarget,
            body: (
                <>
                    <FormattedText text={targetingMessage} />
                    {targetingKind === 'SANCTUARY_HEAL'
                        ? null
                        : c.toast.escapeCancelHint}
                </>
            ),
            showPassButton: false,
            // SITE_ATTACH / désignation de coût : bouton Annuler explicite
            // (Tempête conjurée…), en plus d’Échap.
            type:
                targetingKind === 'SITE_ATTACH' ||
                targetingKind === 'DESIGNATION' ||
                targetingKind === 'SITE_REPLACE' ||
                targetingKind === 'SITE_REPLACE_PATH'
                    ? 'TARGETING_CANCEL'
                    : 'STANDARD',
        };
    } else if (G.pendingPlay && G.pendingPlay.playerId !== currentPlayerId) {
        toastConfig = {
            show: true,
            title: c.toast.pendingCard,
            body: named(ins.opponentDesignating),
            showPassButton: false,
            type: 'STANDARD',
        };
    }

    // 🟢 5. OBTENTION DE LA CONSIGNE CONTEXTUELLE DU JOUEUR LOCAL
    const getInstructionText = (): string => {
        if (isBiddingStep) {
            return hasAlreadyBid
                ? ins.bidWait(opponentName)
                : ins.bidChoose;
        }

        if (isChoosingFirstStep) {
            return isAuctionWinner
                ? ins.chooseSideWin
                : ins.chooseSideWait(opponentName);
        }

        if (isMulliganStep) {
            return hasMadeMulliganChoice
                ? ins.mulliganRecorded
                : ins.mulliganDecide;
        }

        if (musterPendingFor(G, currentPlayerId) && myMusterState) {
            return ins.musterProgress(
                myMusterState.discardedCount,
                myMusterState.allowedCount
            );
        }

        if (isForcedChoiceActive) {
            return isMyTurnToAct
                ? G.pendingForcedChoice?.needsExertTargets
                    ? ins.forcedChoiceExert(
                          G.pendingForcedChoice.needsExertTargets
                      )
                    : G.pendingForcedChoice?.needsHandDiscard
                      ? ins.forcedChoiceHand(
                            G.pendingForcedChoice.needsHandDiscard
                        )
                      : ins.forcedChoicePick
                : ins.forcedChoiceWait(opponentName);
        }

        if (startOfPhasePendingFor(G, currentPlayerId)) {
            return startOfPhaseHasActions
                ? ins.startOfPhaseAct
                : ins.startOfPhaseValidate;
        }

        if (waitingOnOpponentStartOfRegroup(G, currentPlayerId)) {
            return c.common.waitingFor(opponentName);
        }

        if (G.sanctuaryHeal) {
            const remaining = G.sanctuaryHeal.remaining;
            return currentPlayerId === fpPlayerId
                ? ins.sanctuaryHealYou(remaining)
                : ins.sanctuaryHealWait;
        }

        if ((G.threatWoundsToAssign ?? 0) > 0) {
            const remaining = G.threatWoundsToAssign ?? 0;
            return currentPlayerId === fpPlayerId
                ? ins.threatWoundsYou(remaining)
                : ins.threatWoundsWait;
        }

        if (G.pendingSiteCharacterWounds) {
            const pending = G.pendingSiteCharacterWounds;
            return String(currentPlayerId) === String(pending.playerId)
                ? ins.siteWoundsYou(pending.remaining)
                : ins.siteWoundsWait(opponentName);
        }

        if (isTargetingActive && targetingKind === 'SKIRMISH_SELECT') {
            const fpName = playerDisplayName(G, fpPlayerId);
            // Consigne de choix : les deux camps (PL agit, Ombre attend).
            return currentPlayerId === fpPlayerId
                ? ins.skirmishSelectYou
                : ins.skirmishSelectWait(fpName);
        }

        if (
            isTargetingActive &&
            (targetingKind === 'DESIGNATION' ||
                targetingKind === 'HAND_DISCARD' ||
                targetingKind === 'SANCTUARY_HEAL' ||
                targetingKind === 'SITE_CHARACTER_WOUND')
        ) {
            return (
                targetingMessage ||
                (targetingKind === 'HAND_DISCARD'
                    ? ins.clickDiscardHand
                    : ins.clickDesignate)
            );
        }

        if (G.pendingPlay && G.pendingPlay.playerId !== currentPlayerId) {
            return ins.opponentDesignating(opponentName);
        }

        if (isSiteMoveAbilityActive) {
            if (
                isMyTurnToAct &&
                isTargetingActive &&
                targetingKind === 'DESIGNATION'
            ) {
                return targetingMessage || ins.siteMoveClick;
            }
            return isMyTurnToAct
                ? ins.siteMoveYou
                : ins.siteMoveWait(opponentName);
        }

        if (isSitePhaseAbilityActive) {
            return isMyTurnToAct ? ins.sitePhaseYou : ins.sitePhaseWait;
        }

        if (isSitePhaseDesignationActive) {
            return isMyTurnToAct
                ? c.toast.discardConditionInPlay
                : c.toast.shadowChooseCondition;
        }

        if (isWhenPlayedChoiceActive) {
            return isMyTurnToAct
                ? ins.optionalEffectYou
                : ins.optionalEffectWait(opponentName);
        }

        if (isResponseWindowActive) {
            if (isMyTurnToAct) {
                return c.toast.respondOrPass;
            }
            if (G.pendingEvent?.type === 'ABOUT_TO_FORCE_ASSIGN') {
                return ins.preventAssignWait(opponentName);
            }
            return ins.responseWait(opponentName);
        }

        if (isActionWindowActive) {
            return isMyTurnToAct
                ? c.toast.actOrPass(
                      shortPhaseLabel(c, canonicalPhaseName(ctx.phase))
                  )
                : ins.actionWait(opponentName);
        }

        if (isAwaitingSiteActive) {
            const isMyTurnToPlaceSite =
                currentPlayerId === siteSelectorPlayerId;
            if (isMyTurnToPlaceSite) {
                return targetSiteIdx === 0
                    ? ins.placeSite1
                    : ins.placeNextSite;
            }
            return ins.waitingSite;
        }

        if (ctx.phase === 'fellowship') {
            return currentPlayerId === fpPlayerId
                ? ins.fellowshipYou
                : ins.fellowshipWait;
        }

        if (ctx.phase === 'shadow') {
            return currentPlayerId === shadowPlayerId
                ? ins.shadowYou
                : ins.shadowWait;
        }

        if (ctx.phase === 'archery') {
            const archeryStep = G.archeryState?.step;
            if (archeryStep === 'FP_ASSIGN') {
                const remaining = G.archeryState?.fpRemainingWounds ?? 0;
                return currentPlayerId === fpPlayerId
                    ? ins.archeryFpYou(remaining)
                    : ins.archeryFpWait(remaining);
            }
            if (archeryStep === 'SHADOW_ASSIGN') {
                const remaining = G.archeryState?.shadowRemainingWounds ?? 0;
                return currentPlayerId === shadowPlayerId
                    ? ins.archeryShadowYou(remaining)
                    : ins.archeryShadowWait(remaining);
            }
            return ins.archeryOngoing;
        }

        if (ctx.phase === 'assignment') {
            const step = G.assignmentStep;
            if (step === 'FP_ASSIGN') {
                return currentPlayerId === fpPlayerId
                    ? ins.assignFpYou
                    : ins.assignFpWait;
            }
            if (step === 'SHADOW_ASSIGN') {
                return currentPlayerId === shadowPlayerId
                    ? ins.assignShadowYou
                    : ins.assignShadowWait;
            }
            // COMPLETED (fin d’affectation, phase pas encore basculée) :
            // déjà la consigne de choix de combat si des combats existent.
            if (step === 'COMPLETED') {
                const ready = (G.skirmishes || []).some(
                    (s) => !s.resolved && (s.minionIds?.length || 0) > 0
                );
                if (ready) {
                    const fpName = playerDisplayName(G, fpPlayerId);
                    return currentPlayerId === fpPlayerId
                        ? ins.skirmishSelectYou
                        : ins.skirmishSelectWait(fpName);
                }
            }
            return ins.assignOngoing;
        }

        if (ctx.phase === 'skirmish') {
            const pendingSkirmishes = (G.skirmishes || []).filter(
                (s) => !s.resolved && (s.minionIds?.length || 0) > 0
            );
            const active = (G.skirmishes || []).find(
                (s) => s.id === G.activeSkirmishId
            );
            // Combat courant déjà résolu (anim / cleanup) : on attend le choix
            // du suivant — seulement après les réponses WINS/LOSES/mort…
            const needsSelect =
                pendingSkirmishes.length > 0 &&
                (!G.activeSkirmishId || Boolean(active?.resolved)) &&
                !hasPendingSkirmishResponses(G);
            if (needsSelect) {
                const fpName = playerDisplayName(G, fpPlayerId);
                return currentPlayerId === fpPlayerId
                    ? ins.skirmishSelectYou
                    : ins.skirmishSelectWait(fpName);
            }
            if (active && !active.resolved && active.minionIds?.length) {
                const { companion, minion } = skirmishFighterLabels(
                    G,
                    active,
                    cardLanguage
                );
                return ins.skirmishActive(companion, minion);
            }
        }

        if (ctx.phase === 'regroup') {
            if (G.regroupStep === 'SHADOW_REFILL') {
                return currentPlayerId === shadowPlayerId
                    ? ins.regroupShadowRefillYou
                    : ins.regroupShadowRefillWait;
            }
            if (G.regroupStep === 'FP_REFILL') {
                return currentPlayerId === fpPlayerId
                    ? ins.regroupFpRefillYou
                    : ins.regroupFpRefillWait;
            }
            // Fenêtre d’actions : ne pas afficher le texte « décider le voyage »
            // (sinon l’Ombre croit que sa tranche est déjà zappée).
            if (
                G.regroupStep === 'ACTION_WINDOW' ||
                G.actionWindow?.isOpen
            ) {
                const activeId = String(
                    G.actionWindow?.activePlayerId ?? fpPlayerId
                );
                return String(currentPlayerId) === activeId
                    ? ins.regroupActionsYou
                    : ins.regroupActionsWait(
                          playerDisplayName(G, activeId)
                      );
            }
            if (G.regroupStep === 'FP_DECISION') {
                return currentPlayerId === fpPlayerId
                    ? ins.regroupDecideYou
                    : ins.regroupDecideWait;
            }
            return '';
        }

        return '';
    };

    const instructionText = getInstructionText();

    // Toaster ouvert = source live → on masque souvent le bandeau.
    // Exception : combat engagé — garder « Combat en cours entre X et Y »
    // même si la fenêtre d’action est ouverte.
    const keepBannerWithToast =
        Boolean(instructionText) &&
        ((ctx.phase === 'skirmish' &&
            (Boolean(G.activeSkirmishId) ||
                targetingKind === 'SKIRMISH_SELECT')) ||
            isBiddingStep);
    const bannerMessage =
        !toastConfig.show || keepBannerWithToast
            ? instructionText || c.toast.gameInProgress
            : null;

    const phaseLabelKey = canonicalPhaseName(ctx.phase);
    const phaseLabel =
        shortPhaseLabel(c, phaseLabelKey) ||
        phaseLabelKey.toUpperCase() ||
        c.phases.short.setup;

    return (
        <>
            {/* 1. Bandeau supérieur */}
            <S.ControlsContainer>
                <S.PhaseBanner>
                    <S.InfoGroup>
                        <S.PhaseBadge>{c.banner.phase} {phaseLabel}</S.PhaseBadge>

                        <S.PlayerBadge $isCurrentPlayer={isMyTurnToAct}>
                            {c.banner.activePlayer}{' '}
                            <strong>
                                {playerDisplayName(G, actingPlayerId)}
                            </strong>
                        </S.PlayerBadge>

                        {actingPlayer?.profile?.avatar && (
                            <img
                                src={actingPlayer.profile.avatar}
                                alt={
                                    actingPlayer.profile?.name ||
                                    'Avatar joueur'
                                }
                                style={{
                                    width: 38,
                                    height: 38,
                                    borderRadius: '50%',
                                }}
                            />
                        )}
                    </S.InfoGroup>

                    {/* Zone de Texte : consigne locale ou récit partagé
                        (masquée quand un toaster porte l’info live). */}
                    <div
                        style={{
                            flex: 1,
                            textAlign: 'center',
                            padding: '0 12px',
                        }}
                    >
                        {bannerMessage && (
                            <S.MessageText>{bannerMessage}</S.MessageText>
                        )}
                    </div>

                    <S.ActionGroup>
                        {/* Phase Fellowship */}
                        {isFellowshipAction && (
                            <S.ActionButton
                                onClick={() => moves.endFellowshipPhase?.()}
                            >
                                {c.banner.endFellowship}
                            </S.ActionButton>
                        )}

                        {/* Phase Shadow */}
                        {isShadowAction && (
                            <S.ActionButton
                                onClick={() => moves.endShadowPhase?.()}
                            >
                                {c.banner.endShadow}
                            </S.ActionButton>
                        )}

                        {/* Regroup Step 1: Ombre Reconstitution */}
                        {isShadowRefill && (
                            <S.ActionButton
                                onClick={() => moves.confirmHandRefill?.()}
                            >
                                {c.banner.validateShadowHand}
                            </S.ActionButton>
                        )}

                        {/* Regroup Step 2: FP Choix Ré-avancer / Fin */}
                        {isRegroupDecision && (
                            <>
                                {movesRemainThisTurn(G) && (
                                    <S.ActionButton
                                        $variant={
                                            G.forceChooseMoveAgain
                                                ? undefined
                                                : 'choice'
                                        }
                                        onClick={() => moves.moveNextSite?.()}
                                    >
                                        {c.banner.moveToSite}
                                    </S.ActionButton>
                                )}
                                {!G.forceChooseMoveAgain && (
                                    <S.ActionButton
                                        $variant="choice"
                                        onClick={() => moves.endTurnChoice?.()}
                                    >
                                        {c.banner.endTurn}
                                    </S.ActionButton>
                                )}
                            </>
                        )}

                        {/* Regroup Step 3: FP Reconstitution & Fin de tour */}
                        {isFpRefill && (
                            <S.ActionButton
                                onClick={() => moves.confirmHandRefill?.()}
                            >
                                {c.banner.validateHandEndTurn}
                            </S.ActionButton>
                        )}
                    </S.ActionGroup>
                </S.PhaseBanner>
            </S.ControlsContainer>

            {/* 2. Toaster DYNAMIQUE multi-usages */}
            {toastConfig.show && (
                <S.ToastWidget>
                    <S.ToastHeader>
                        <span>{toastConfig.title}</span>
                    </S.ToastHeader>
                    <S.ToastBody>
                        <p>{toastConfig.body}</p>

                        {/* RENDU DU WIDGET D'ENCHÈRE */}
                        {toastConfig.type === 'LOBBY' && !lobbyReady && (
                            <div
                                style={{
                                    display: 'flex',
                                    gap: '8px',
                                    marginTop: '12px',
                                }}
                            >
                                <S.ActionButton
                                    $variant="choice"
                                    onClick={() => {
                                        void submitLobbyLoadout(
                                            moves.readyWithLoadout
                                        ).then((result) => {
                                            if (!result.ok) {
                                                setLobbyError(result.error);
                                                return;
                                            }
                                            setLobbyError(null);
                                        });
                                    }}
                                >
                                    {c.toast.lobbyConfirmDeck}
                                </S.ActionButton>
                            </div>
                        )}

                        {toastConfig.type === 'BIDDING' && (
                            <BiddingWidget
                                onSubmitBid={(amount) =>
                                    moves.submitBid?.(amount)
                                }
                            />
                        )}

                        {/* CHOIX DU PREMIER JOUEUR */}
                        {toastConfig.type === 'CHOOSING_FIRST' &&
                            isAuctionWinner && (
                                <div
                                    style={{
                                        display: 'flex',
                                        gap: '8px',
                                        marginTop: '12px',
                                    }}
                                >
                                    <S.ActionButton
                                        $variant="choice"
                                        onClick={() =>
                                            moves.chooseFirstPlayer?.(true)
                                        }
                                    >
                                        {c.toast.playFirstFp}
                                    </S.ActionButton>
                                    <S.ActionButton
                                        $variant="choice"
                                        onClick={() =>
                                            moves.chooseFirstPlayer?.(false)
                                        }
                                    >
                                        {c.toast.playSecondShadow}
                                    </S.ActionButton>
                                </div>
                            )}

                        {/* CHOIX DU MULLIGAN */}
                        {toastConfig.type === 'MULLIGAN' &&
                            !hasMadeMulliganChoice && (
                                <div
                                    style={{
                                        display: 'flex',
                                        gap: '8px',
                                        marginTop: '12px',
                                    }}
                                >
                                    <S.ActionButton
                                        $variant="choice"
                                        onClick={() =>
                                            moves.submitMulliganChoice?.(false)
                                        }
                                    >
                                        {c.toast.keepHand}
                                    </S.ActionButton>
                                    <S.ActionButton
                                        $variant="choice"
                                        onClick={() =>
                                            moves.submitMulliganChoice?.(true)
                                        }
                                    >
                                        {c.toast.mulliganDraw}
                                    </S.ActionButton>
                                </div>
                            )}

                        {/* BOUTON DE VALIDATION DU MUSTER */}
                        {toastConfig.type === 'MUSTER' &&
                            myMusterState &&
                            !myMusterState.isDone && (
                                <S.ActionButton
                                    style={{ marginTop: '12px', width: '100%' }}
                                    onClick={() => {
                                        moves.confirmMuster?.();
                                    }}
                                >
                                    {myMusterState.discardedCount > 0
                                        ? c.toast.validateDrawn(
                                              myMusterState.discardedCount
                                          )
                                        : c.toast.ignoreMuster}
                                </S.ActionButton>
                            )}

                        {/* BOUTON DE VALIDATION DU DÉBUT DE PHASE */}
                        {toastConfig.type === 'START_OF_PHASE' &&
                            myStartOfPhaseState &&
                            !myStartOfPhaseState.isDone && (
                                <S.ActionButton
                                    style={{ marginTop: '12px', width: '100%' }}
                                    onClick={() => {
                                        moves.confirmStartOfPhase?.();
                                    }}
                                >
                                    {c.toast.endStartOfPhase}
                                </S.ActionButton>
                            )}

                        {/* CESSION D’AFFECTATION AU JOUEUR DE L’OMBRE */}
                        {toastConfig.type === 'ASSIGNMENT_YIELD' && (
                            <S.ActionButton
                                style={{ marginTop: '12px', width: '100%' }}
                                onClick={() => {
                                    moves.yieldAssignmentToShadow?.();
                                }}
                            >
                                Valider
                            </S.ActionButton>
                        )}

                        {/* Ombre : laisser des séides hors combat */}
                        {toastConfig.type === 'ASSIGNMENT_PASS' && (
                            <S.ActionButton
                                style={{ marginTop: '12px', width: '100%' }}
                                onClick={() => {
                                    moves.passShadowAssignment?.();
                                }}
                            >
                                {c.toast.proceedToSkirmishes}
                            </S.ActionButton>
                        )}

                        {toastConfig.type === 'WHEN_PLAYED_CHOICE' && (
                            <>
                                <S.ActionButton
                                    style={{ marginTop: '12px', width: '100%' }}
                                    onClick={() => {
                                        moves.resolveWhenPlayedChoice?.(true);
                                    }}
                                >
                                    {c.common.activateEffect}
                                </S.ActionButton>
                                <S.ActionButton
                                    $variant="secondary"
                                    style={{ marginTop: '8px', width: '100%' }}
                                    onClick={() => {
                                        moves.resolveWhenPlayedChoice?.(false);
                                    }}
                                >
                                    {c.common.pass}
                                </S.ActionButton>
                            </>
                        )}

                        {toastConfig.type === 'SITE_START_ABILITY' && (
                            <>
                                <S.ActionButton
                                    style={{ marginTop: '12px', width: '100%' }}
                                    onClick={() => {
                                        moves.resolveSiteStartAbilityChoice?.(
                                            true
                                        );
                                    }}
                                >
                                    {c.common.activateEffect}
                                </S.ActionButton>
                                <S.ActionButton
                                    $variant="secondary"
                                    style={{ marginTop: '8px', width: '100%' }}
                                    onClick={() => {
                                        moves.resolveSiteStartAbilityChoice?.(
                                            false
                                        );
                                    }}
                                >
                                    {c.common.pass}
                                </S.ActionButton>
                            </>
                        )}

                        {toastConfig.type === 'SITE_MOVE_ABILITY' && (
                            <>
                                <S.ActionButton
                                    style={{ marginTop: '12px', width: '100%' }}
                                    onClick={() => {
                                        moves.resolveSiteMoveAbilityChoice?.(
                                            true
                                        );
                                    }}
                                >
                                    {c.common.activateEffect}
                                </S.ActionButton>
                                <S.ActionButton
                                    $variant="secondary"
                                    style={{ marginTop: '8px', width: '100%' }}
                                    onClick={() => {
                                        moves.resolveSiteMoveAbilityChoice?.(
                                            false
                                        );
                                    }}
                                >
                                    {c.common.pass}
                                </S.ActionButton>
                            </>
                        )}

                        {toastConfig.type === 'SITE_MOVE_DESIGNATION' && (
                            <S.ActionButton
                                $variant="secondary"
                                style={{ marginTop: '12px', width: '100%' }}
                                onClick={() => {
                                    stopTargeting();
                                    moves.resolveSiteMoveAbilityChoice?.(false);
                                }}
                            >
                                {c.common.pass}
                            </S.ActionButton>
                        )}

                        {toastConfig.type === 'SITE_PHASE_ABILITY' && (
                            <>
                                {sitePhaseModes.length > 1 ? (
                                    sitePhaseModes.map((mode) => (
                                        <S.ActionButton
                                            key={mode.ability.id}
                                            $variant="choice"
                                            style={{
                                                marginTop: '12px',
                                                width: '100%',
                                            }}
                                            onClick={() => {
                                                moves.resolveSitePhaseAbilityChoice?.(
                                                    true,
                                                    undefined,
                                                    undefined,
                                                    mode.ability.id
                                                );
                                            }}
                                        >
                                            {sitePhaseModeLabel(
                                                mode.ability,
                                                c
                                            )}
                                        </S.ActionButton>
                                    ))
                                ) : (
                                    <S.ActionButton
                                        style={{
                                            marginTop: '12px',
                                            width: '100%',
                                        }}
                                        onClick={() => {
                                            moves.resolveSitePhaseAbilityChoice?.(
                                                true
                                            );
                                        }}
                                    >
                                        {c.common.activateEffect}
                                    </S.ActionButton>
                                )}
                                <S.ActionButton
                                    $variant="secondary"
                                    style={{ marginTop: '8px', width: '100%' }}
                                    onClick={() => {
                                        moves.resolveSitePhaseAbilityChoice?.(
                                            false
                                        );
                                    }}
                                >
                                    {c.common.pass}
                                </S.ActionButton>
                            </>
                        )}

                        {toastConfig.type === 'SITE_FOLLOWER_TRANSFER' && (
                            <>
                                <S.ActionButton
                                    style={{ marginTop: '12px', width: '100%' }}
                                    onClick={() => {
                                        moves.resolveSiteFollowerTransferAbilityChoice?.(
                                            true
                                        );
                                    }}
                                >
                                    {c.common.activateEffect}
                                </S.ActionButton>
                                <S.ActionButton
                                    $variant="secondary"
                                    style={{ marginTop: '8px', width: '100%' }}
                                    onClick={() => {
                                        moves.resolveSiteFollowerTransferAbilityChoice?.(
                                            false
                                        );
                                    }}
                                >
                                    {c.common.pass}
                                </S.ActionButton>
                            </>
                        )}

                        {toastConfig.type ===
                            'SITE_FOLLOWER_TRANSFER_DESIGNATION' && (
                            <S.ActionButton
                                $variant="secondary"
                                style={{ marginTop: '12px', width: '100%' }}
                                onClick={() => {
                                    stopTargeting();
                                    moves.resolveSiteFollowerTransferAbilityChoice?.(
                                        false
                                    );
                                }}
                            >
                                {c.common.pass}
                            </S.ActionButton>
                        )}

                        {toastConfig.type === 'OPTIONAL_RESPONSE_ABILITY' && (
                            <>
                                <S.ActionButton
                                    style={{ marginTop: '12px', width: '100%' }}
                                    onClick={() => {
                                        moves.resolveSiteResponseAbilityChoice?.(
                                            true
                                        );
                                    }}
                                >
                                    {c.common.activateEffect}
                                </S.ActionButton>
                                <S.ActionButton
                                    $variant="secondary"
                                    style={{ marginTop: '8px', width: '100%' }}
                                    onClick={() => {
                                        moves.resolveSiteResponseAbilityChoice?.(
                                            false
                                        );
                                    }}
                                >
                                    {c.common.pass}
                                </S.ActionButton>
                            </>
                        )}

                        {toastConfig.type === 'FORCED_CHOICE' &&
                            (toastConfig.forcedOptionLabels || []).map(
                                (label, index) => (
                                    <S.ActionButton
                                        key={`forced-${index}`}
                                        $variant="choice"
                                        style={{
                                            marginTop:
                                                index === 0 ? '12px' : '8px',
                                            width: '100%',
                                        }}
                                        onClick={() => {
                                            moves.resolveForcedChoiceMove?.(
                                                index
                                            );
                                        }}
                                    >
                                        <FormattedText text={label} />
                                    </S.ActionButton>
                                )
                            )}
                        {toastConfig.type === 'FORCED_CHOICE' &&
                            toastConfig.cancelableChoice && (
                                <S.ActionButton
                                    $variant="secondary"
                                    style={{ marginTop: '8px', width: '100%' }}
                                    onClick={() => {
                                        moves.cancelForcedChoiceMove?.();
                                    }}
                                >
                                    {c.common.cancel}
                                </S.ActionButton>
                            )}

                        {G.pendingReveal &&
                            !G.pendingReveal.ordering &&
                            revealNeedsPlayerConfirm(G, currentPlayerId) && (
                                <S.ActionButton
                                    style={{ marginTop: '12px', width: '100%' }}
                                    onClick={() => {
                                        moves.confirmPendingRevealMove?.();
                                    }}
                                >
                                    {G.pendingReveal.aftermath?.mayDiscardOne &&
                                    (G.pendingReveal.viewerId ||
                                        G.pendingReveal.playerId) ===
                                        currentPlayerId
                                        ? c.toast.validateWithoutDiscard
                                        : c.toast.validateReveal}
                                </S.ActionButton>
                            )}

                        {/* Empêcher : uniquement pour le joueur actif de la fenêtre
                            (pas le toaster « en attente » de l’adversaire). */}
                        {toastConfig.type === 'RESPONSE' &&
                            isMyTurnToAct &&
                            G.pendingEvent?.type ===
                                'ABOUT_TO_CANCEL_SKIRMISH' && (
                                <S.ActionButton
                                    style={{ marginTop: '12px', width: '100%' }}
                                    onClick={() => {
                                        moves.preventPendingEffect?.();
                                    }}
                                >
                                    {c.toast.preventTwilight(G.pendingEvent.removeTwilight)}
                                </S.ActionButton>
                            )}

                        {toastConfig.type === 'RESPONSE' &&
                            isMyTurnToAct &&
                            G.pendingEvent?.type === 'ABOUT_TO_EXHAUST' && (
                                <S.ActionButton
                                    style={{ marginTop: '12px', width: '100%' }}
                                    onClick={() => {
                                        moves.preventPendingEffect?.();
                                    }}
                                >
                                    {c.toast.preventBurdens(G.pendingEvent.addBurdens)}
                                </S.ActionButton>
                            )}

                        {toastConfig.type === 'RESPONSE' &&
                            isMyTurnToAct &&
                            G.pendingEvent?.type ===
                                'ABOUT_TO_FORCE_ASSIGN' && (
                                <S.ActionButton
                                    style={{ marginTop: '12px', width: '100%' }}
                                    onClick={() => {
                                        moves.preventPendingEffect?.();
                                    }}
                                >
                                    {G.pendingEvent.preventDiscardUnbound
                                        ? c.toast.preventDiscardUnbound
                                        : c.toast.preventExertCompanion}
                                </S.ActionButton>
                            )}

                        {toastConfig.type === 'RESPONSE' &&
                            isMyTurnToAct &&
                            G.pendingEvent?.type ===
                                'ABOUT_TO_ADD_THREATS' && (
                                <S.ActionButton
                                    style={{ marginTop: '12px', width: '100%' }}
                                    onClick={() => {
                                        moves.preventPendingEffect?.();
                                    }}
                                >
                                    {c.toast.preventWoundBearer}
                                </S.ActionButton>
                            )}

                        {toastConfig.type === 'RESPONSE' &&
                            isMyTurnToAct &&
                            G.pendingEvent?.type === 'ABOUT_TO_DISCARD' &&
                            typeof G.pendingEvent.addTwilight === 'number' &&
                            G.pendingEvent.addTwilight > 0 && (
                                <S.ActionButton
                                    style={{ marginTop: '12px', width: '100%' }}
                                    onClick={() => {
                                        moves.preventPendingEffect?.();
                                    }}
                                >
                                    {c.toast.preventTwilight(G.pendingEvent.addTwilight)}
                                </S.ActionButton>
                            )}

                        {toastConfig.type === 'RESPONSE' &&
                            isMyTurnToAct &&
                            G.pendingEvent?.type === 'ABOUT_TO_DISCARD' &&
                            typeof G.pendingEvent.addBurdens === 'number' &&
                            G.pendingEvent.addBurdens > 0 && (
                                <S.ActionButton
                                    style={{ marginTop: '12px', width: '100%' }}
                                    onClick={() => {
                                        moves.preventPendingEffect?.();
                                    }}
                                >
                                    {c.toast.preventBurdens(G.pendingEvent.addBurdens)}
                                </S.ActionButton>
                            )}

                        {targetingOnConfirm && (
                            <S.ActionButton
                                style={{ marginTop: '12px', width: '100%' }}
                                onClick={() => {
                                    if (targetingKind === 'HAND_DISCARD') {
                                        requestConfirm();
                                        return;
                                    }
                                    targetingOnConfirm();
                                }}
                            >
                                {targetingConfirmLabel || c.toast.validate}
                            </S.ActionButton>
                        )}

                        {toastConfig.type === 'TARGETING_CANCEL' &&
                            isMyTurnToAct && (
                                <S.ActionButton
                                    $variant="secondary"
                                    style={{ marginTop: '8px', width: '100%' }}
                                    onClick={() => {
                                        stopTargeting();
                                        moves.cancelPendingPlay?.();
                                    }}
                                >
                                    {c.common.cancel}
                                </S.ActionButton>
                            )}

                        {/* ACTION PASSER STANDARD */}
                        {toastConfig.showPassButton && (
                            <S.ActionButton
                                $variant="secondary"
                                style={{ marginTop: '8px', width: '100%' }}
                                onClick={() => {
                                    if (G.responseWindow?.isOpen) {
                                        moves.passResponseWindow?.();
                                    } else {
                                        moves.passActionWindow?.();
                                    }
                                }}
                            >
                                {c.toast.passPlayNothing}
                            </S.ActionButton>
                        )}
                    </S.ToastBody>
                </S.ToastWidget>
            )}
        </>
    );
};
