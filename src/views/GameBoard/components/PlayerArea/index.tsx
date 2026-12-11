import React, { useEffect, useState } from 'react';
import type {
    CardState,
    GameState,
} from '../../../../game/types';
import type { BoardProps } from 'boardgame.io/react';
import * as S from './styles';
import { useDrag } from '../../../../contexts/DragContext';
import { BoardCharacterStack } from '../BoardCharacterStack';
import { canPlayCard } from '../../../../game/engine/canPlayCard';
import { groupSupportAreaForDisplay } from '../../../../game/logic/supportAreaStack';
import { useFaction } from '../../../../contexts/FactionContext';
import { audioService } from '../../../../services/audioService';
import { AssignedMinionsTrackContext } from './AssignedMinionsTrackContext';
import { useUiMessages } from '../../../../i18n/ui/useUiMessages';
import { hasPendingSkirmishResponses } from '../../../../game/engine/responseWindow';

interface SkirmishEntry {
    id?: string;
    companionId?: string;
    minionIds?: string[];
    resolved?: boolean;
}

interface PlayerAreaProps {
    playerId: string;
    deckCount: number;
    fellowshipArea: CardState[];
    supportArea: CardState[];
    isOpponent?: boolean;
    moves: BoardProps<GameState>['moves'] & {
        reorderFellowship?: (data: {
            fromIndex: number;
            toIndex: number;
        }) => void;
        selectSkirmish?: (id: string) => void;
    };
    skirmishes?: SkirmishEntry[];
    battlefield?: CardState[];
    isSkirmishPhase?: boolean;
    activeSkirmishId?: string;
    G: GameState;
    isFaceDown?: boolean;
    phase?: string;
    onActivateAbility?: (
        sourceInstanceId: string,
        abilityId: string,
        chosenTargetId?: string
    ) => void;
}

export const PlayerArea: React.FC<PlayerAreaProps> = ({
    playerId: _playerId,
    deckCount: _deckCount,
    fellowshipArea = [],
    supportArea = [],
    isOpponent = false,
    moves,
    skirmishes = [],
    battlefield = [],
    isSkirmishPhase = false,
    activeSkirmishId,
    G,
    phase,
    onActivateAbility,
}) => {
    const { activeTargetId, registerTarget, startDrag, dragged } = useDrag();
    const dormant = useUiMessages().chrome.dormantFellowship;
    const [isDormantExpanded, setIsDormantExpanded] = useState(false);

    // Identification des rôles : Seul le joueur Peuples Libres a sa Compagnie active
    const { fpPlayerId, isSetupPhase } = useFaction();
    const [minionTrackEl, setMinionTrackEl] = useState<HTMLDivElement | null>(
        null
    );
    const [cardScrollerEl, setCardScrollerEl] =
        useState<HTMLDivElement | null>(null);

    // Avant l’assignation des camps (enchère / choix de commencer), les deux
    // zones restent « compagnie » ; ensuite on respecte le vrai camp.
    const isFP = isSetupPhase ? true : _playerId === fpPlayerId;
    const isFellowshipDormant = !isFP;
    const playerBurdens = isFP ? (G?.players?.[_playerId]?.burdens ?? 0) : 0;

    // Gestion du Drag & Drop pour réordonner sa propre compagnie
    useEffect(() => {
        if (isOpponent) return;

        const handleReorderDrop = (e: Event) => {
            const customEvent = e as CustomEvent;
            const { draggedCard, targetId } = customEvent.detail || {};

            if (!targetId || !draggedCard) return;
            const { index, origin } = draggedCard;

            if (origin === 'BOARD') {
                const currentList = fellowshipArea || [];
                let targetIndex: number;

                if (targetId !== 'fellowshipArea') {
                    targetIndex = currentList.findIndex(
                        (c) =>
                            c &&
                            (c.id === targetId ||
                                c.instanceId === targetId ||
                                (c as { card?: { id: string } }).card?.id ===
                                    targetId)
                    );
                } else {
                    targetIndex = currentList.length - 1;
                }

                if (index === undefined || targetIndex === -1) {
                    return;
                }

                if (index === targetIndex) {
                    return;
                }

                moves.reorderFellowship?.({
                    fromIndex: index,
                    toIndex: targetIndex,
                });

                if (phase === 'fellowship') {
                    audioService.play('CARD_PLAY');
                }
            }
        };

        window.addEventListener('card-dropped', handleReorderDrop);
        return () =>
            window.removeEventListener('card-dropped', handleReorderDrop);
    }, [isOpponent, moves, fellowshipArea, phase]);

    const renderFellowship = () => {
        // 💤 MODE BANDEAU : Si ce joueur incarne l'Ombre, la Compagnie roupille
        if (isFellowshipDormant) {
            return (
                <S.DormantFellowshipBanner
                    $isOpponent={isOpponent}
                    onClick={() => setIsDormantExpanded(!isDormantExpanded)}
                >
                    <span>{dormant.banner(fellowshipArea.length)}</span>
                    <S.ExpandHint>
                        {isDormantExpanded
                            ? dormant.collapse
                            : dormant.expand}
                    </S.ExpandHint>

                    {isDormantExpanded && (
                        <S.DormantOverlay
                            $isOpponent={isOpponent}
                            onClick={(e) => e.stopPropagation()}
                        >
                            <S.CardScroller>
                            <S.CardRow $isOpponent={isOpponent}>
                                {fellowshipArea.length === 0 && (
                                    <S.EmptyText>{dormant.empty}</S.EmptyText>
                                )}
                                {fellowshipArea.map(
                                    (companion, companionIdx) => (
                                        <BoardCharacterStack
                                            key={
                                                companion.instanceId ||
                                                companion.id
                                            }
                                            character={companion}
                                            index={companionIdx}
                                            isOpponent={isOpponent}
                                            G={G}
                                            playerID={_playerId}
                                            phase={phase}
                                            onActivateAbility={onActivateAbility}
                                            isFaceDown={
                                                isOpponent
                                                    ? (companion.isFaceDown ??
                                                      false)
                                                    : false
                                            }
                                            burdens={playerBurdens}
                                        />
                                    )
                                )}
                            </S.CardRow>
                            </S.CardScroller>
                        </S.DormantOverlay>
                    )}
                </S.DormantFellowshipBanner>
            );
        }

        // ⚔️ MODE NORMAL : Compagnie active (Joueur FP)
        const draggedCard = dragged?.card as CardState | undefined;
        const isEventDrag = draggedCard?.type === 'EVENT';
        const isFellowshipTargeted =
            !isOpponent &&
            !isEventDrag &&
            activeTargetId === 'fellowshipArea' &&
            dragged?.orientation === 'portrait' &&
            (draggedCard
                ? canPlayCard(
                      draggedCard,
                      { G, ctx: {}, playerID: _playerId },
                      'fellowshipArea',
                      null,
                      { ignorePhase: true }
                  ).valid
                : false);

        const isCombatLocked = Boolean(
            (G?.actionWindow?.isOpen && G?.activeSkirmishId) ||
                (G?.threatWoundsToAssign ?? 0) > 0 ||
                Boolean(G?.pendingSiteCharacterWounds) ||
                // Victoire / mort / etc. : pas de halo « prochain combat ».
                (G && hasPendingSkirmishResponses(G))
        );

        return (
            <S.Fellowship
                $borderColor="#3498db"
                $isTargeted={isFellowshipTargeted}
                $isOpponent={isOpponent}
                ref={(el) => {
                    if (!isOpponent && el) {
                        registerTarget('fellowshipArea', el);
                    }
                }}
            >
                <AssignedMinionsTrackContext.Provider
                    value={{ track: minionTrackEl, scroller: cardScrollerEl }}
                >
                <S.CardScroller ref={setCardScrollerEl}>
                <S.CardRow $isOpponent={isOpponent}>
                    {fellowshipArea.length === 0 && (
                        <S.EmptyText>Aucun compagnon déployé.</S.EmptyText>
                    )}
                    {fellowshipArea.map((companion, companionIdx) => {
                        const cardId = companion.instanceId || companion.id;

                        const isWounded = Boolean(
                            G?.lastWoundedCardIds?.includes(cardId) ||
                            (companion.wounds && companion.wounds > 0)
                        );
                        const isDead = Boolean(
                            G?.pendingDeadCardIds?.includes(cardId)
                        );
                        const skirmish = skirmishes.find(
                            (s) =>
                                (s.companionId === companion.id ||
                                    s.companionId === companion.instanceId) &&
                                // Résolu orphelin (plus l’actif) : ne pas
                                // garder le séide collé au compagnon.
                                (!s.resolved || s.id === activeSkirmishId)
                        );
                        const assignedMinions = battlefield.filter((m) =>
                            skirmish?.minionIds?.some(
                                (id) => id === m.id || id === m.instanceId
                            )
                        );

                        const skirmishId =
                            skirmish?.id ||
                            `skirmish_${companion.instanceId || companion.id}`;

                        const shouldBeFaceDown = isOpponent
                            ? (companion.isFaceDown ?? false)
                            : false;

                        return (
                            <BoardCharacterStack
                                key={companion.instanceId || companion.id}
                                character={companion}
                                index={companionIdx}
                                isOpponent={isOpponent}
                                assignedMinions={assignedMinions}
                                isSkirmishPhase={isSkirmishPhase}
                                skirmishId={skirmishId}
                                isFaceDown={shouldBeFaceDown}
                                burdens={playerBurdens}
                                isWounded={isWounded}
                                G={G}
                                playerID={_playerId}
                                phase={phase}
                                onActivateAbility={onActivateAbility}
                                isDead={isDead}
                                isSelectedSkirmish={
                                    activeSkirmishId === skirmishId
                                }
                                isSelectionAllowed={!isCombatLocked}
                                onSelectSkirmish={(id) => {
                                    if (isCombatLocked) return;
                                    moves.selectSkirmish?.(id);
                                }}
                                onStartDrag={(e) => {
                                    if (isOpponent || e.button !== 0) return;
                                    e.stopPropagation();
                                    startDrag(
                                        companion,
                                        companionIdx,
                                        e,
                                        'BOARD',
                                        'portrait'
                                    );
                                }}
                            />
                        );
                    })}
                </S.CardRow>
                </S.CardScroller>
                <S.MinionTrack ref={setMinionTrackEl} />
                </AssignedMinionsTrackContext.Provider>
            </S.Fellowship>
        );
    };

    const renderSupportArea = () => {
        const draggedCard = dragged?.card as CardState | undefined;
        const isEventDrag = draggedCard?.type === 'EVENT';

        const draggedIsSupportArea =
            draggedCard?.subtype === 'SUPPORT-AREA';
        const hoverHitsSupport =
            activeTargetId === 'supportArea' ||
            (Boolean(activeTargetId) &&
                draggedIsSupportArea &&
                (supportArea || []).some(
                    (c) =>
                        c &&
                        (c.instanceId === activeTargetId ||
                            c.id === activeTargetId)
                ));
        const isSupportTargeted =
            !isOpponent &&
            !isEventDrag &&
            hoverHitsSupport &&
            dragged?.orientation === 'portrait' &&
            (draggedCard
                ? canPlayCard(
                      draggedCard,
                      { G, ctx: {}, playerID: _playerId },
                      'supportArea',
                      null,
                      { ignorePhase: true }
                  ).valid
                : false);

        // 🟢 Separation automatique FP (gauche) / Ombre (droite)
        // + empilement visuel des copies non uniques sans état stocké.
        const fpSupportGroups = groupSupportAreaForDisplay(
            supportArea.filter((card) => card.kind === 'FREE_PEOPLE')
        );
        const shadowSupportGroups = groupSupportAreaForDisplay(
            supportArea.filter((card) => card.kind === 'SHADOW')
        );

        return (
            <S.SupportArea
                $borderColor="#f39c12"
                $isOpponent={isOpponent}
                $isTargeted={isSupportTargeted}
                ref={(el) => {
                    if (!isOpponent && el) {
                        registerTarget('supportArea', el);
                    }
                }}
            >
                <S.CardScroller>
                <S.SupportSplitLayout>
                    {/* Sous-zone GAUCHE : Peuples Libres */}
                    <S.SupportSubZone $align="left">
                        {fpSupportGroups.map((group, groupIdx) => {
                            const card = group.cards[0]!;
                            const cardId = card.instanceId || card.id;
                            const supportIndex = supportArea.findIndex(
                                (c) =>
                                    (c.instanceId || c.id) === cardId
                            );
                            const isWounded = Boolean(
                                G?.lastWoundedCardIds?.includes(cardId) ||
                                (card.wounds && card.wounds > 0)
                            );
                            const isDead = Boolean(
                                G?.pendingDeadCardIds?.includes(cardId)
                            );
                            const shouldBeFaceDown = isOpponent
                                ? (card.isFaceDown ?? false)
                                : false;
                            const dupIds = group.cards.map(
                                (c) => c.instanceId || c.id
                            );

                            return (
                                <BoardCharacterStack
                                    key={group.key}
                                    character={card}
                                    index={
                                        supportIndex >= 0
                                            ? supportIndex
                                            : groupIdx
                                    }
                                    isOpponent={isOpponent}
                                    isFaceDown={shouldBeFaceDown}
                                    burdens={playerBurdens}
                                    isWounded={isWounded}
                                    G={G}
                                    playerID={_playerId}
                                    phase={phase}
                                    onActivateAbility={onActivateAbility}
                                    isDead={isDead}
                                    duplicateCount={group.cards.length}
                                    duplicateInstanceIds={dupIds}
                                    onStartDrag={(e) => {
                                        if (isOpponent || e.button !== 0)
                                            return;
                                        e.stopPropagation();
                                        startDrag(
                                            card,
                                            supportIndex >= 0
                                                ? supportIndex
                                                : groupIdx,
                                            e,
                                            'SUPPORT_AREA',
                                            'portrait'
                                        );
                                    }}
                                />
                            );
                        })}
                    </S.SupportSubZone>

                    {/* Sous-zone DROITE : Ombre */}
                    <S.SupportSubZone $align="right">
                        {shadowSupportGroups.map((group, groupIdx) => {
                            const card = group.cards[0]!;
                            const cardId = card.instanceId || card.id;
                            const supportIndex = supportArea.findIndex(
                                (c) =>
                                    (c.instanceId || c.id) === cardId
                            );
                            const isWounded = Boolean(
                                G?.lastWoundedCardIds?.includes(cardId) ||
                                (card.wounds && card.wounds > 0)
                            );
                            const isDead = Boolean(
                                G?.pendingDeadCardIds?.includes(cardId)
                            );
                            const shouldBeFaceDown = isOpponent
                                ? (card.isFaceDown ?? false)
                                : false;
                            const dupIds = group.cards.map(
                                (c) => c.instanceId || c.id
                            );

                            return (
                                <BoardCharacterStack
                                    key={group.key}
                                    character={card}
                                    index={
                                        supportIndex >= 0
                                            ? supportIndex
                                            : groupIdx
                                    }
                                    isOpponent={isOpponent}
                                    isFaceDown={shouldBeFaceDown}
                                    burdens={playerBurdens}
                                    isWounded={isWounded}
                                    G={G}
                                    playerID={_playerId}
                                    phase={phase}
                                    onActivateAbility={onActivateAbility}
                                    isDead={isDead}
                                    duplicateCount={group.cards.length}
                                    duplicateInstanceIds={dupIds}
                                    onStartDrag={(e) => {
                                        if (isOpponent || e.button !== 0)
                                            return;
                                        e.stopPropagation();
                                        startDrag(
                                            card,
                                            supportIndex >= 0
                                                ? supportIndex
                                                : groupIdx,
                                            e,
                                            'SUPPORT_AREA',
                                            'portrait'
                                        );
                                    }}
                                />
                            );
                        })}
                    </S.SupportSubZone>
                </S.SupportSplitLayout>
                </S.CardScroller>
            </S.SupportArea>
        );
    };

    return (
        <S.AreaContainer $isOpponent={isOpponent}>
            {isOpponent ? (
                <>
                    {renderSupportArea()}
                    {renderFellowship()}
                </>
            ) : (
                <>
                    {renderFellowship()}
                    {renderSupportArea()}
                </>
            )}
        </S.AreaContainer>
    );
};
