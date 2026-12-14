import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { CardState, CardType, GameState } from '../../../../game/types';
import { Card } from '../Card';
import * as S from './styles';
import { useDrag } from '../../../../contexts/DragContext';
import { useHoverCard } from '../../../../contexts/HoverCardContext';
import { useTargeting } from '../../../../contexts/TargetingContext';
import { useTargetingArrowSync } from '../TargetingArrow/TargetingArrowSync';
import { canPlayCard, canAttachToCharacter } from '../../../../game/engine/canPlayCard';
import { SkirmishClash } from './SkirmishClash';
import { getEffectiveVitality } from '../../../../utils/cardStats';
import { canTransferAid } from '../../../../game/engine/validations/canTransferAid';
import { isInPlayCardDraggable } from './isInPlayCardDraggable';
import { canCompanionBeAssigned } from '../../../../game/logic/assignment';
import { mandatoryPromptBlocksActor } from '../../../../game/logic/interactionCleanup';
import { useAssignedMinionsTrack } from '../PlayerArea/AssignedMinionsTrackContext';
import { isCostlessPlayFromCardStack } from '../../../../game/engine/abilities/applyAbilityEffect';
import { abilityMatchesPhase } from '../../../../game/engine/abilities/collectAbilities';
import {
    abilityHasLegalEffectTarget,
    getEffectDesignationCandidates,
} from '../../../../game/engine/abilities/designation';
import { canPayAbilityCost } from '../../../../game/engine/abilities/payAbilityCost';

/** Aperçus visibles sur l’hôte ; le reste via pastille ×N → grille. */
const MAX_STACK_PEEKS = 4;

interface BoardCharacterStackProps {
    character: CardState;
    index: number;
    isOpponent?: boolean;
    currentSiteIndex?: number;
    onStartDrag?: (e: React.PointerEvent) => void;
    phase?: string;
    isSkirmishPhase?: boolean;
    isActionable?: boolean;
    skirmishId?: string;
    assignedMinions?: CardState[];
    onSelectSkirmish?: (skirmishId: string) => void;
    isSelectedSkirmish?: boolean;
    isSelectionAllowed?: boolean;
    isWounded?: boolean;
    isDead?: boolean;
    isDisabled?: boolean;
    burdens: number;
    isFaceDown: boolean;
    G: GameState;
    playerID: string;
    /**
     * Copies identiques (aire de soutien) : pile visuelle décalée à gauche +
     * enregistrement de ciblage pour chaque instanceId du groupe.
     */
    duplicateCount?: number;
    duplicateInstanceIds?: string[];
    onActivateAbility?: (
        sourceInstanceId: string,
        abilityId: string,
        chosenTargetId?: string
    ) => void;
}

export const BoardCharacterStack: React.FC<BoardCharacterStackProps> = ({
    character,
    G,
    playerID,
    index,
    isOpponent = false,
    currentSiteIndex,
    onStartDrag,
    isActionable,
    phase,
    isSkirmishPhase = false,
    skirmishId,
    assignedMinions = [],
    onSelectSkirmish,
    isSelectedSkirmish = false,
    isSelectionAllowed = true,
    isWounded = false,
    isDead = false,
    isDisabled = false,
    burdens = 0,
    isFaceDown = false,
    duplicateCount = 1,
    duplicateInstanceIds,
    onActivateAbility,
}) => {
    const { registerTarget, registerArrowAnchor, activeTargetId, dragged, startDrag, isOverHandCancel } =
        useDrag();
    const { setHoveredCard } = useHoverCard();
    const {
        isCardTargetable,
        selectCard,
        targetingKind,
        hoveredTargetId,
        arrowFromCardId,
    } = useTargeting();
    const arrowSync = useTargetingArrowSync();
    const remoteTargetId = arrowSync?.remote?.toCardId;

    const stackedCards = character.stacked || [];
    const stackTruncated = stackedCards.length > MAX_STACK_PEEKS;
    const stackPeeks = stackTruncated
        ? stackedCards.slice(stackedCards.length - MAX_STACK_PEEKS)
        : stackedCards;
    const stackPeekOffset = stackedCards.length - stackPeeks.length;

    /** Play from stack sans coût (Web / Goblin Swarms) : drag comme depuis la main. */
    const directStackPlay = useMemo(() => {
        if (!G || !phase || isOpponent) return null;
        const ability = (character.abilities || []).find(
            (ab) =>
                isCostlessPlayFromCardStack(ab) &&
                abilityMatchesPhase(ab, phase) &&
                canPayAbilityCost(G, character, ab.cost) &&
                abilityHasLegalEffectTarget(G, character, ab)
        );
        if (!ability) return null;
        // Même filtre que le runtime (crépuscule inclus) — halo seulement si jouable.
        const candidates = getEffectDesignationCandidates(
            G,
            character,
            ability
        );
        if (candidates.length === 0) return null;
        return { ability, candidates };
    }, [G, phase, isOpponent, character]);

    const directStackPlayIds = useMemo(() => {
        if (!directStackPlay) return null;
        return new Set(
            directStackPlay.candidates.flatMap((c) =>
                [c.instanceId, c.id].filter(Boolean) as string[]
            )
        );
    }, [directStackPlay]);

    const cardKey = character.instanceId || character.id;
    const isTargetable =
        isCardTargetable(cardKey) ||
        isCardTargetable(character.id) ||
        (duplicateInstanceIds || []).some((id) => isCardTargetable(id));
    const dragDesignationIds = dragged?.designationTargetIds;
    const isDragDesignating =
        Boolean(dragDesignationIds?.length) && !isOverHandCancel;
    const isDragDesignationCandidate = (id: string, altId?: string) =>
        Boolean(
            isDragDesignating &&
                (dragDesignationIds!.includes(id) ||
                    (altId && dragDesignationIds!.includes(altId)))
        );
    const isDesignationTarget =
        (isTargetable &&
            (targetingKind === 'DESIGNATION' ||
                targetingKind === 'SANCTUARY_HEAL')) ||
        isDragDesignationCandidate(cardKey, character.id);

    /**
     * Rouge = attaque / blessure (archerie, menaces, désignation avec flèche,
     * drag d’event d’attaque). Or = choix neutre (soin, attache, combat…).
     */
    const isHostileTargeting =
        targetingKind === 'ARCHERY' ||
        targetingKind === 'THREAT_WOUND' ||
        targetingKind === 'SITE_CHARACTER_WOUND' ||
        (targetingKind === 'DESIGNATION' && Boolean(arrowFromCardId)) ||
        isDragDesignating;

    /** Halo plateau : or = choix ; rouge = blessure / attaque. */
    const resolveHaloTone = (
        targetable: boolean,
        designation: boolean,
        choiceHost = false
    ): 'choice' | 'hostile' | null => {
        if (choiceHost) return 'choice';
        if (!targetable && !designation) return null;
        if (isHostileTargeting) return 'hostile';
        return 'choice';
    };

    // 🟢 Extraction distincte du TYPE et du SUBTYPE
    const draggedType = (dragged?.card as CardState)?.type as
        | CardType
        | undefined;

    const isBeingDragged =
        Boolean(dragged?.card) &&
        (dragged!.card.instanceId || dragged!.card.id) === cardKey;

    const isFpOwner = playerID === (G.fpPlayerId || '0');

    const canDragCharacter = isInPlayCardDraggable({
        card: character,
        phase,
        assignmentStep: G.assignmentStep,
        isOpponent,
        isDisabled,
        isTargetable,
        isFpOwner,
        G,
        playerID,
    });

    const isMinionAssignment =
        dragged?.origin === 'BATTLEFIELD' && draggedType === 'MINION';
    const canReceiveAssignment =
        isMinionAssignment &&
        phase === 'assignment' &&
        (G.assignmentStep === 'FP_ASSIGN' ||
            G.assignmentStep === 'SHADOW_ASSIGN') &&
        (character.type === 'COMPANION' || character.type === 'ALLY') &&
        canCompanionBeAssigned(character) &&
        !mandatoryPromptBlocksActor(G, String(playerID));

    // On récupère la carte complète en cours de drag
    const draggedCard = dragged?.card as CardState | undefined;

    // Validation d'attachement adaptative (Main = canPlayCard / SupportArea = canTransferAid)
    let canAttach = false;
    if (draggedCard) {
        if (draggedCard.type === 'EVENT') {
            canAttach = false;
        } else if (dragged?.origin === 'HAND') {
            canAttach = canPlayCard(
                draggedCard,
                { G, ctx: {} as any, playerID },
                character.id,
                character,
                { ignorePhase: true }
            ).valid;
        } else if (dragged?.origin === 'ATTACHMENT') {
            const parentId = dragged.parentId;
            const sameHost =
                parentId === character.instanceId || parentId === character.id;
            canAttach =
                !sameHost && canAttachToCharacter(draggedCard, character);
        } else if (draggedCard.type === 'FOLLOWER') {
            canAttach = canTransferAid(
                draggedCard,
                character,
                G,
                playerID
            ).valid;
        }
    }

    const matchesAimedCard = (id: string, altId?: string) => {
        const aimedIds = [remoteTargetId, hoveredTargetId];
        if (isDragDesignating) {
            aimedIds.push(activeTargetId);
        }
        return aimedIds.some(
            (aimedId) => aimedId && (aimedId === id || aimedId === altId)
        );
    };

    // 🎯 Matching avec instanceId prioritaire, sinon id
    const currentId = character.instanceId || character.id;
    const isAimedByArrow = matchesAimedCard(currentId, character.id);
    /** Rouge viseur / flèche seulement — pas le survol d’attache (reste or). */
    const isTargeted = isAimedByArrow;
    const isChoiceHost =
        !isOverHandCancel && (canAttach || canReceiveAssignment);

    // Règle de sélection de combat (pas le combat déjà actif / en réponses).
    const canSelectThisSkirmish =
        isSkirmishPhase &&
        Boolean(skirmishId) &&
        assignedMinions.length > 0 &&
        isSelectionAllowed &&
        !isSelectedSkirmish;

    const characterHaloTone = canSelectThisSkirmish
        ? null
        : resolveHaloTone(isTargetable, isDesignationTarget, isChoiceHost);

    const handleStackClick = (e: React.MouseEvent) => {
        e.stopPropagation();

        // Menaces / flèches / désignation : le clic sert au ciblage, pas au combat.
        if (
            targetingKind === 'THREAT_WOUND' ||
            targetingKind === 'ARCHERY' ||
            targetingKind === 'SITE_CHARACTER_WOUND' ||
            targetingKind === 'DESIGNATION' ||
            targetingKind === 'SANCTUARY_HEAL'
        ) {
            return;
        }

        if (!canSelectThisSkirmish || isSelectedSkirmish) return;

        if (isSkirmishPhase && skirmishId && onSelectSkirmish) {
            onSelectSkirmish(skirmishId);
        }
    };

    const companionAnchorRef = useRef<HTMLDivElement | null>(null);
    const { track, scroller } = useAssignedMinionsTrack();
    const [overlayPos, setOverlayPos] = useState<{
        left: number;
        top: number;
    } | null>(null);
    const [pairHovered, setPairHovered] = useState(false);
    const pairHoverLeaveTimer = useRef<ReturnType<typeof setTimeout> | null>(
        null
    );

    const enterPairHover = () => {
        if (pairHoverLeaveTimer.current != null) {
            clearTimeout(pairHoverLeaveTimer.current);
            pairHoverLeaveTimer.current = null;
        }
        setPairHovered(true);
    };

    /** Délai court : le portail sépare compagnon et séides (gap ~26px). */
    const leavePairHover = () => {
        if (pairHoverLeaveTimer.current != null) {
            clearTimeout(pairHoverLeaveTimer.current);
        }
        pairHoverLeaveTimer.current = setTimeout(() => {
            pairHoverLeaveTimer.current = null;
            setPairHovered(false);
        }, 40);
    };

    // Ids stables : éviter de relancer place() à chaque nouveau tableau filter().
    const assignedMinionKey = assignedMinions
        .map((m) => m.instanceId || m.id)
        .join('|');

    useLayoutEffect(() => {
        if (!assignedMinionKey) {
            setOverlayPos((prev) => (prev === null ? prev : null));
            return;
        }
        let raf = 0;
        const place = () => {
            const layer = track;
            const anchor = companionAnchorRef.current;
            if (!layer || !anchor) return;
            const lr = layer.getBoundingClientRect();
            const ar = anchor.getBoundingClientRect();
            const scale = lr.width / Math.max(layer.offsetWidth, 1);
            // Arrondi : les sous-pixels + scale CSS faisaient osciller setState.
            const left = Math.round(
                (ar.left + ar.width / 2 - lr.left) / scale
            );
            const top = Math.round(
                isOpponent
                    ? (ar.bottom - lr.top) / scale + 26
                    : (ar.top - lr.top) / scale - 26
            );
            setOverlayPos((prev) => {
                if (prev && prev.left === left && prev.top === top) {
                    return prev;
                }
                return { left, top };
            });
        };
        const schedulePlace = () => {
            if (raf) cancelAnimationFrame(raf);
            raf = requestAnimationFrame(place);
        };

        place();
        const ro = new ResizeObserver(schedulePlace);
        // Ne pas observer `track` : l’overlay y est porté → feedback ResizeObserver.
        if (companionAnchorRef.current) ro.observe(companionAnchorRef.current);
        scroller?.addEventListener('scroll', schedulePlace, { passive: true });
        window.addEventListener('resize', schedulePlace);
        return () => {
            if (raf) cancelAnimationFrame(raf);
            ro.disconnect();
            scroller?.removeEventListener('scroll', schedulePlace);
            window.removeEventListener('resize', schedulePlace);
        };
    }, [assignedMinionKey, isOpponent, track, scroller]);

    useLayoutEffect(() => {
        return () => {
            if (pairHoverLeaveTimer.current != null) {
                clearTimeout(pairHoverLeaveTimer.current);
            }
        };
    }, []);

    const showPairHalo = pairHovered && canSelectThisSkirmish;

    return (
        <S.SkirmishGroup
            $isSelected={isSelectedSkirmish}
            $isOpponent={isOpponent}
            $isSelectable={canSelectThisSkirmish}
            $isPairHovered={showPairHalo}
            onClick={handleStackClick}
            onMouseEnter={enterPairHover}
            onMouseLeave={leavePairHover}
        >
            <S.CharacterStack $isBeingDragged={isBeingDragged}>
                {/* 🟢 SÉIDES ASSIGNÉS — hors du CardScroller, collés au compagnon */}
                {assignedMinions.length > 0 &&
                    overlayPos &&
                    track &&
                    createPortal(
                    <S.AssignedMinionsContainer
                        $isOpponent={isOpponent}
                        $portaled
                        $isPairHovered={showPairHalo}
                        className="assigned-minions-group"
                        style={{ left: overlayPos.left, top: overlayPos.top }}
                        onMouseEnter={enterPairHover}
                        onMouseLeave={leavePairHover}
                        onClick={handleStackClick}
                    >
                        <S.MinionsPyramid $isOpponent={isOpponent}>
                        {assignedMinions.map((minion) => {
                            const minionKey = minion.instanceId || minion.id;
                            const isMinionTargetable =
                                isCardTargetable(minionKey) ||
                                isCardTargetable(minion.id);
                            const isMinionDesignationTarget =
                                (isMinionTargetable &&
                                    targetingKind === 'DESIGNATION') ||
                                isDragDesignationCandidate(
                                    minionKey,
                                    minion.id
                                );
                            const minionHaloTone = resolveHaloTone(
                                isMinionTargetable,
                                isMinionDesignationTarget
                            );
                            const isMinionWounded = Boolean(
                                minion.wounds && minion.wounds > 0
                            );
                            const isMinionDead =
                                getEffectiveVitality(minion, G) <= 0;
                            const isMinionAimed = matchesAimedCard(
                                minionKey,
                                minion.id
                            );

                            return (
                                <S.MinionWrapper
                                    key={minion.instanceId || minion.id}
                                    data-board-card-id={minionKey}
                                    ref={(el) => {
                                        registerArrowAnchor(minionKey, el);
                                        if (
                                            minion.id &&
                                            minion.id !== minionKey
                                        ) {
                                            registerArrowAnchor(minion.id, el);
                                        }
                                        if (
                                            (isMinionDesignationTarget ||
                                                isMinionTargetable) &&
                                            el
                                        ) {
                                            registerTarget(minionKey, el);
                                        } else {
                                            registerTarget(minionKey, null);
                                        }
                                        // Jamais l’id imprimé : deux Gobelins
                                        // identiques s’écraseraient.
                                        if (
                                            minion.id &&
                                            minion.id !== minionKey
                                        ) {
                                            registerTarget(minion.id, null);
                                        }
                                    }}
                                    $haloTone={minionHaloTone}
                                    $isTargeted={isMinionAimed}
                                    /* Zoom OK en désignation ; off seulement si le groupe de combat gère le survol. */
                                    $suppressHoverScale={
                                        canSelectThisSkirmish && !minionHaloTone
                                    }
                                    onClick={(e) => {
                                        if (isMinionTargetable) {
                                            e.stopPropagation();
                                            selectCard(minionKey);
                                        }
                                    }}
                                >
                                    {/* 1. Carte du séide */}
                                    <Card
                                        card={minion}
                                        size="sm"
                                        isDraggable={false}
                                        isWounded={isMinionWounded}
                                        isDead={isMinionDead}
                                        isDisabled={isDisabled}
                                        isOpponent={!isOpponent}
                                        isActionable={isActionable}
                                        G={G}
                                        phase={phase}
                                        playerID={playerID}
                                        onActivateAbility={onActivateAbility}
                                    />

                                    {/* 2. Attachements portés par ce séide assigné */}
                                    {minion.attachments &&
                                        minion.attachments.length > 0 && (
                                            <S.AttachmentsContainer className="attachments-group">
                                                {minion.attachments.map(
                                                    (attachment, attachIdx) => {
                                                        const attKey =
                                                            attachment.instanceId ||
                                                            attachment.id;
                                                        const attTargetable =
                                                            isCardTargetable(
                                                                attKey
                                                            ) ||
                                                            isCardTargetable(
                                                                attachment.id
                                                            );
                                                        const attDesignation =
                                                            (attTargetable &&
                                                                (targetingKind ===
                                                                    'DESIGNATION' ||
                                                                    targetingKind ===
                                                                        'SANCTUARY_HEAL')) ||
                                                            isDragDesignationCandidate(
                                                                attKey,
                                                                attachment.id
                                                            );
                                                        return (
                                                            <S.AttachmentWrapper
                                                                key={attKey}
                                                                $index={
                                                                    attachIdx
                                                                }
                                                                $haloTone={resolveHaloTone(
                                                                    attTargetable,
                                                                    attDesignation
                                                                )}
                                                                ref={(el) => {
                                                                    registerTarget(
                                                                        attKey,
                                                                        el
                                                                    );
                                                                    if (
                                                                        attachment.id &&
                                                                        attachment.id !==
                                                                            attKey
                                                                    ) {
                                                                        registerTarget(
                                                                            attachment.id,
                                                                            el
                                                                        );
                                                                    }
                                                                }}
                                                                onPointerDown={(
                                                                    e
                                                                ) => {
                                                                    if (
                                                                        !attTargetable ||
                                                                        (targetingKind !==
                                                                            'DESIGNATION' &&
                                                                            targetingKind !==
                                                                                'SANCTUARY_HEAL')
                                                                    ) {
                                                                        return;
                                                                    }
                                                                    e.stopPropagation();
                                                                    selectCard(
                                                                        isCardTargetable(
                                                                            attKey
                                                                        )
                                                                            ? attKey
                                                                            : attachment.id
                                                                    );
                                                                }}
                                                            >
                                                                <Card
                                                                    card={
                                                                        attachment
                                                                    }
                                                                    size="sm"
                                                                    isDisabled={
                                                                        isDisabled
                                                                    }
                                                                    isActionable={
                                                                        isActionable
                                                                    }
                                                                    isDraggable={
                                                                        false
                                                                    }
                                                                    G={G}
                                                                />
                                                            </S.AttachmentWrapper>
                                                        );
                                                    }
                                                )}
                                            </S.AttachmentsContainer>
                                        )}
                                </S.MinionWrapper>
                            );
                        })}
                        </S.MinionsPyramid>
                        {isSelectedSkirmish && (
                            <SkirmishClash $isOpponent={isOpponent} />
                        )}
                    </S.AssignedMinionsContainer>,
                    track
                )}

                {/* CARTE PRINCIPALE (Compagnon ou Séide solo) */}
                <S.SupportDuplicateStack
                    $underCount={Math.max(0, duplicateCount - 1)}
                    onMouseEnter={
                        duplicateCount > 1
                            ? () => setHoveredCard(character)
                            : undefined
                    }
                    onMouseLeave={
                        duplicateCount > 1
                            ? () => setHoveredCard(null)
                            : undefined
                    }
                >
                    {duplicateCount > 1 &&
                        Array.from(
                            { length: duplicateCount - 1 },
                            (_, i) => (
                                <S.SupportDuplicateLayer
                                    key={`support-dup-${character.instanceId || character.id}-${i}`}
                                    $index={i}
                                    aria-hidden
                                >
                                    <Card
                                        card={character}
                                        size="sm"
                                        visualOnly
                                        suppressHover
                                        isDisabled={isDisabled}
                                        isOpponent={isOpponent}
                                        G={G}
                                    />
                                </S.SupportDuplicateLayer>
                            )
                        )}
                    <S.CardDragTarget
                        $isOpponent={isOpponent}
                        $isTargeted={isTargeted}
                        $haloTone={characterHaloTone}
                        $suppressHoverScale={
                            canSelectThisSkirmish && !characterHaloTone
                        }
                        $isDead={isDead}
                        style={
                            duplicateCount > 1
                                ? { zIndex: duplicateCount + 1 }
                                : undefined
                        }
                        data-board-card-id={cardKey}
                        data-card={JSON.stringify(character)}
                        data-draggable={canDragCharacter ? 'true' : undefined}
                        ref={(el) => {
                            companionAnchorRef.current = el;
                            // Drop / clic : uniquement l’instanceId.
                            const id = character.instanceId || character.id;
                            registerTarget(id, el);
                            registerArrowAnchor(id, el);
                            // Purge l’id imprimé (HMR / anciens renders) —
                            // sinon le drop renvoie 11S164 et refuse le 2ᵉ Frodon.
                            if (
                                character.id &&
                                character.id !== id
                            ) {
                                registerTarget(character.id, null);
                                registerArrowAnchor(character.id, null);
                            }
                            // Groupe de copies soutien : chaque instance reste ciblable.
                            for (const dupId of duplicateInstanceIds || []) {
                                if (!dupId || dupId === id) continue;
                                registerTarget(dupId, el);
                                registerArrowAnchor(dupId, el);
                            }
                        }}
                        onPointerDown={(e) => {
                            // 🎯 Si c'est ciblable, on déclenche directement la sélection au clic
                            if (isTargetable) {
                                e.stopPropagation();
                                // Toujours l’instance unique — jamais l’id
                                // imprimé partagé (copies identiques).
                                const pickId =
                                    [
                                        cardKey,
                                        ...(duplicateInstanceIds || []),
                                    ].find(
                                        (id) => id && isCardTargetable(id)
                                    ) || cardKey;
                                selectCard(pickId);
                                return;
                            }

                            if (!canDragCharacter || e.button !== 0) return;

                            if (onStartDrag) {
                                onStartDrag(e);
                            } else {
                                startDrag(
                                    character,
                                    index,
                                    e,
                                    'BATTLEFIELD',
                                    'portrait'
                                );
                            }
                        }}
                        onClick={(e) => {
                            // pointerDown assigne déjà (menaces / flèches) : ne pas laisser
                            // le clic remonter au groupe et démarrer un combat.
                            if (isTargetable) e.stopPropagation();
                        }}
                    >
                        {isDead && (
                            <S.DeathPicto src="/interface/UI/skull.webp" />
                        )}
                        <Card
                            card={character}
                            size="sm"
                            isDraggable={canDragCharacter}
                            currentSiteIndex={currentSiteIndex}
                            isWounded={isWounded}
                            isDead={isDead}
                            isDisabled={isDisabled}
                            isActionable={isActionable}
                            isOpponent={isOpponent}
                            burdens={burdens}
                            isFaceDown={isFaceDown}
                            G={G}
                            phase={phase}
                            playerID={playerID}
                            suppressHover={duplicateCount > 1}
                            onActivateAbility={onActivateAbility}
                        />
                    </S.CardDragTarget>
                </S.SupportDuplicateStack>

                {/* ATTACHEMENTS CLASSIQUES */}
                {character.attachments && character.attachments.length > 0 && (
                    <S.AttachmentsContainer className="attachments-group">
                        {character.attachments.map((attachment, attachIdx) => {
                            const attKey =
                                attachment.instanceId || attachment.id;
                            const attTargetable =
                                isCardTargetable(attKey) ||
                                isCardTargetable(attachment.id);
                            const attDesignation =
                                (attTargetable &&
                                    (targetingKind === 'DESIGNATION' ||
                                        targetingKind ===
                                            'SANCTUARY_HEAL')) ||
                                isDragDesignationCandidate(
                                    attKey,
                                    attachment.id
                                );
                            const canDragAttachment = isInPlayCardDraggable({
                                card: attachment,
                                phase,
                                isOpponent,
                                isDisabled,
                                isTargetable: attTargetable || isTargetable,
                                isFpOwner,
                                isAttachment: true,
                            });

                            return (
                                <S.AttachmentWrapper
                                    key={attKey}
                                    $index={attachIdx}
                                    $haloTone={resolveHaloTone(
                                        attTargetable,
                                        attDesignation
                                    )}
                                    data-board-card-id={attKey}
                                    data-draggable={
                                        canDragAttachment ? 'true' : undefined
                                    }
                                    ref={(el) => {
                                        registerTarget(attKey, el);
                                        if (
                                            attachment.id &&
                                            attachment.id !== attKey
                                        ) {
                                            registerTarget(attachment.id, null);
                                        }
                                    }}
                                    onPointerDown={(e) => {
                                        if (
                                            attTargetable &&
                                            (targetingKind === 'DESIGNATION' ||
                                                targetingKind ===
                                                    'SANCTUARY_HEAL')
                                        ) {
                                            e.stopPropagation();
                                            selectCard(
                                                isCardTargetable(attKey)
                                                    ? attKey
                                                    : attKey || attachment.id
                                            );
                                            return;
                                        }
                                        if (
                                            !canDragAttachment ||
                                            e.button !== 0
                                        )
                                            return;
                                        e.stopPropagation();

                                        startDrag(
                                            attachment,
                                            attachIdx,
                                            e,
                                            'ATTACHMENT',
                                            'portrait',
                                            character.instanceId || character.id
                                        );
                                    }}
                                >
                                    <Card
                                        card={attachment}
                                        size="sm"
                                        isDisabled={isDisabled}
                                        isActionable={isActionable}
                                        isDraggable={canDragAttachment}
                                        G={G}
                                    />
                                </S.AttachmentWrapper>
                            );
                        })}
                    </S.AttachmentsContainer>
                )}

                {/* Cartes empilées sur l’hôte (Web, Narsil, Goblin Swarms…) */}
                {stackedCards.length > 0 && (
                    <S.StackedOnCardGrid
                        className="stacked-on-host"
                        $count={stackPeeks.length}
                    >
                        {stackPeeks.map((stacked, peekIdx) => {
                            const stackIdx = stackPeekOffset + peekIdx;
                            const stackedKey =
                                stacked.instanceId || stacked.id;
                            const stackedTargetable =
                                isCardTargetable(stackedKey) ||
                                isCardTargetable(stacked.id);
                            const canDirectPlay = Boolean(
                                directStackPlayIds?.has(stackedKey) ||
                                    (stacked.id &&
                                        directStackPlayIds?.has(stacked.id))
                            );
                            /** Drag only (main) — désignation clic = flèche. */
                            const canDragStacked =
                                targetingKind === 'STACK_PLAY' ||
                                canDirectPlay;
                            const stackedHalo =
                                stackedTargetable || canDirectPlay;
                            const hostId =
                                character.instanceId || character.id;
                            return (
                                <S.StackedOnCardSlot
                                    key={stackedKey}
                                    $index={peekIdx}
                                    $targetable={stackedHalo}
                                    $draggable={canDragStacked}
                                    data-cursor={
                                        stackedTargetable && !canDragStacked
                                            ? 'arrow'
                                            : undefined
                                    }
                                    data-interactive={
                                        stackedTargetable && !canDragStacked
                                            ? 'true'
                                            : undefined
                                    }
                                    ref={(el) => {
                                        registerTarget(stackedKey, el);
                                        if (
                                            stacked.id &&
                                            stacked.id !== stackedKey
                                        ) {
                                            registerTarget(stacked.id, null);
                                        }
                                    }}
                                    onPointerDown={(e) => {
                                        if (e.button !== 0) return;
                                        e.stopPropagation();
                                        if (!stackedHalo) return;
                                        if (canDragStacked) {
                                            startDrag(
                                                stacked,
                                                stackIdx,
                                                e,
                                                'CARD_STACK',
                                                'portrait',
                                                hostId
                                            );
                                            return;
                                        }
                                        selectCard(
                                            isCardTargetable(stackedKey)
                                                ? stackedKey
                                                : stackedKey || stacked.id
                                        );
                                    }}
                                >
                                    <Card
                                        card={stacked}
                                        size="sm"
                                        visualOnly
                                        isDraggable={canDragStacked}
                                        isDisabled={isDisabled}
                                        isActionable={stackedHalo}
                                        G={G}
                                        phase={phase}
                                        playerID={playerID}
                                    />
                                </S.StackedOnCardSlot>
                            );
                        })}
                        {stackTruncated && (
                            <S.StackedCountBadge
                                type="button"
                                aria-label={`${stackedCards.length} cartes empilées — ouvrir la grille`}
                                title="Voir toute la pile"
                                onPointerDown={(e) => e.stopPropagation()}
                                onClick={(e) => {
                                    e.stopPropagation();
                                    const hostId =
                                        character.instanceId || character.id;
                                    const designationPickIds = stackedCards
                                        .filter((c) => {
                                            const key = c.instanceId || c.id;
                                            return (
                                                isCardTargetable(key) ||
                                                isCardTargetable(c.id)
                                            );
                                        })
                                        .flatMap(
                                            (c) =>
                                                [c.instanceId, c.id].filter(
                                                    Boolean
                                                ) as string[]
                                        );
                                    const pickIds =
                                        designationPickIds.length > 0
                                            ? designationPickIds
                                            : directStackPlay
                                              ? directStackPlay.candidates.flatMap(
                                                    (c) =>
                                                        [
                                                            c.instanceId,
                                                            c.id,
                                                        ].filter(
                                                            Boolean
                                                        ) as string[]
                                                )
                                              : undefined;
                                    const isPick = Boolean(pickIds?.length);
                                    window.dispatchEvent(
                                        new CustomEvent(
                                            'open-stack-overlay',
                                            {
                                                detail: {
                                                    title: `Empilé sur ${character.title || character.i18n?.fr?.title || 'cette carte'}`,
                                                    subtitle: isPick
                                                        ? `${stackedCards.length} carte${stackedCards.length > 1 ? 's' : ''} · choisissez une carte`
                                                        : undefined,
                                                    cards: [
                                                        ...stackedCards,
                                                    ].reverse(),
                                                    selectableCardIds:
                                                        pickIds,
                                                    onSelectCard: isPick
                                                        ? (cardId: string) => {
                                                              if (
                                                                  targetingKind ===
                                                                      'STACK_PLAY' ||
                                                                  targetingKind ===
                                                                      'DESIGNATION' ||
                                                                  designationPickIds.length >
                                                                      0
                                                              ) {
                                                                  selectCard(
                                                                      cardId
                                                                  );
                                                                  return;
                                                              }
                                                              if (
                                                                  directStackPlay
                                                              ) {
                                                                  onActivateAbility?.(
                                                                      hostId,
                                                                      directStackPlay
                                                                          .ability
                                                                          .id,
                                                                      cardId
                                                                  );
                                                              }
                                                          }
                                                        : undefined,
                                                },
                                            }
                                        )
                                    );
                                }}
                            >
                                ×{stackedCards.length}
                            </S.StackedCountBadge>
                        )}
                    </S.StackedOnCardGrid>
                )}
            </S.CharacterStack>
        </S.SkirmishGroup>
    );
};
