import React, { useEffect, useRef } from 'react';
import type {
    CardState,
    SiteCardState,
    GameState,
} from '../../../../game/types';
import * as S from './styles';
import { useDrag } from '../../../../contexts/DragContext';
import { BoardCharacterStack } from '../BoardCharacterStack';
import { getEffectiveVitality } from '../../../../utils/cardStats';
import { isMinionDisabledForFierceAssignment } from '../../../../game/logic/assignment';

// Helper pour déterminer si une carte est une carte standard (CardState)
const isStandardCard = (card: CardState | SiteCardState): card is CardState => {
    return 'kind' in card && 'type' in card;
};

interface BattlefieldProps {
    cards: CardState[];
    playerRole?: '0' | '1';
    currentSiteIndex?: number;
    phase?: string;
    skirmishes?: Array<{
        id?: string;
        companionId?: string;
        minionIds?: string[];
        resolved?: boolean;
    }>;
    activeSkirmishId?: string;
    lastWoundedCardIds?: string[];
    pendingDeadCardIds?: string[];
    isOpponent?: boolean;
    playerId: string;
    G: GameState;
    onActivateAbility?: (
        sourceInstanceId: string,
        abilityId: string,
        chosenTargetId?: string
    ) => void;
}

export const Battlefield: React.FC<BattlefieldProps> = ({
    cards,
    currentSiteIndex,
    phase,
    skirmishes = [],
    activeSkirmishId,
    lastWoundedCardIds = [],
    pendingDeadCardIds = [],
    isOpponent: isOpponentProp,
    G,
    playerId,
    onActivateAbility,
}) => {
    const { registerTarget, activeTargetId, dragged } = useDrag();
    const containerRef = useRef<HTMLDivElement | null>(null);
    // Séides = Ombre : opposants pour le joueur PL (sinon halo Muster visible des deux côtés).
    const isOpponent =
        isOpponentProp ??
        String(playerId) === String(G.fpPlayerId || '0');

    useEffect(() => {
        registerTarget('battlefield', containerRef.current);
        return () => {
            registerTarget('battlefield', null);
        };
    }, [registerTarget]);

    // Validation : séide Ombre depuis la main ou la pile d’un site
    const isValidCard =
        !!dragged?.card &&
        isStandardCard(dragged.card) &&
        dragged.card.type === 'MINION' &&
        dragged.card.kind === 'SHADOW' &&
        (dragged.origin === 'HAND' ||
            dragged.origin === 'SITE_STACK' ||
            dragged.origin === 'CARD_STACK');

    const isHovered = activeTargetId === 'battlefield' && isValidCard;

    // Filtrer les séides non assignés (ignorer les combats résolus orphelins)
    const unassignedMinions = cards.filter(
        (minion) =>
            !skirmishes.some(
                (s) =>
                    (!s.resolved || s.id === activeSkirmishId) &&
                    s.minionIds?.some(
                        (id) => id === minion.id || id === minion.instanceId
                    )
            )
    );

    return (
        <S.Battlefield ref={containerRef} $isHovered={isHovered}>
            <S.CardRow>
                {unassignedMinions.length === 0 && (
                    <S.InfoText>
                        {isHovered
                            ? 'Déposez le serviteur ici !'
                            : 'Le champ de bataille est vide...'}
                    </S.InfoText>
                )}
                {unassignedMinions.map((minion, idx) => {
                    const minionId = minion.instanceId || minion.id;

                    // 1. Détection de la blessure (jetons de blessures ou marqué dans lastWoundedCardIds)
                    const isWounded = Boolean(
                        (minion.wounds && minion.wounds > 0) ||
                        lastWoundedCardIds?.includes(minionId)
                    );

                    // 2. Détection de la mort (en attente de mort ou vitalité épuisée)
                    const isDead = Boolean(
                        pendingDeadCardIds.includes(minionId) ||
                        getEffectiveVitality(minion, G) <= 0
                    );

                    const isDisabled = isMinionDisabledForFierceAssignment(
                        G,
                        minion
                    );

                    return (
                        <BoardCharacterStack
                            key={minion.instanceId || minion.id}
                            character={minion}
                            index={idx}
                            isOpponent={isOpponent}
                            currentSiteIndex={currentSiteIndex}
                            phase={phase}
                            isWounded={isWounded}
                            isDead={isDead}
                            isDisabled={isDisabled}
                            burdens={0}
                            isFaceDown={false}
                            G={G}
                            playerID={playerId}
                            onActivateAbility={onActivateAbility}
                        />
                    );
                })}
            </S.CardRow>
        </S.Battlefield>
    );
};
