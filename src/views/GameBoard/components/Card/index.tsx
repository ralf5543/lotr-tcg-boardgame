import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import type {
    Ability,
    CardState,
    CardKeyword,
    GameState,
} from '../../../../game/types';
import * as S from './styles';
import { useHoverCard } from '../../../../contexts/HoverCardContext';
import { usePreferencesOptional } from '../../../../contexts/PreferencesContext';
import { getCardChrome } from '../../../../i18n/cardChrome';
import { getUiMessages } from '../../../../i18n/ui';
import type { CardSignet } from '../../../../game/types';
import { FormattedText } from '../../../../utils/FormattedText';
import { KeywordBadge } from '../KeywordBadge';
import { useDrag } from '../../../../contexts/DragContext';
import { useOptionalTargeting } from '../../../../contexts/TargetingContext';
import {
    useFaction,
    useLocalFaction,
} from '../../../../contexts/FactionContext';
import { isWoundRecoilDown } from './woundRecoil';
import {
    getEffectiveVitality,
    getEffectiveStrength,
    getEffectiveResistance,
} from '../../../../utils/cardStats';
import {
    getEffectiveMinionSiteNumber,
    isMinionRoaming,
} from '../../../../utils/roamingDetection';
import { getCardText } from '../../../../utils/i18n';
import {
    getCollectorNumber,
    isRingBearerCard,
} from '../../../../utils/cardUtils';
import { useImageSrcFallback } from '../../../../utils/useImageSrcFallback';
import type { SupportedLanguage } from '../../../../utils/i18n';
import { requiresAttachmentTarget } from '../../../../game/engine/canPlayCard';
import { getEffectiveKeywords } from '../../../../game/engine/keywords/keywordUtils';
import { canUseAbility } from '../../../../game/engine/canUseAbility';
import { canPayAbilityCost } from '../../../../game/engine/abilities/payAbilityCost';
import { abilityMeetsPlayRestrictions } from '../../../../game/engine/abilities/abilityRestrictions';
import {
    abilityHasLegalEffectTarget,
    getCostDesignationCandidates,
} from '../../../../game/engine/abilities/designation';
import { isCostlessPlayFromCardStack } from '../../../../game/engine/abilities/applyAbilityEffect';
import {
    abilityProjectsOnto,
    collectVisibleAbilities,
    formatAbilityLabelParts,
    abilityMatchesPhase,
} from '../../../../game/engine/abilities/collectAbilities';
import {
    abilityMatchesTrigger,
    responseAbilityStillAvailable,
} from '../../../../game/engine/responseWindow';
import { usePulseOnChange } from '../../hooks/usePulseOnChange';

/** Demeure « 2T » : T → glyphe tour `` ` `` (DecipherRegular). */
function renderAllyHomeSite(site: string, keyPrefix: string): React.ReactNode {
    const nodes: React.ReactNode[] = [];
    let i = 0;
    let key = 0;
    while (i < site.length) {
        const ch = site[i]!;
        if (ch === 'T' || ch === 't') {
            nodes.push(
                <S.HomeTowerMark key={`${keyPrefix}-t-${key++}`}>
                    {'`'}
                </S.HomeTowerMark>
            );
            i += 1;
            continue;
        }
        let j = i + 1;
        while (j < site.length && site[j] !== 'T' && site[j] !== 't') {
            j += 1;
        }
        nodes.push(
            <React.Fragment key={`${keyPrefix}-s-${key++}`}>
                {site.slice(i, j)}
            </React.Fragment>
        );
        i = j;
    }
    return nodes;
}

/** `["2T","8T"]` → « 2` & 8` ». */
function renderAllyHomeValue(homes: string[]): React.ReactNode {
    return homes.map((site, index) => (
        <React.Fragment key={`home-${index}`}>
            {index > 0 ? <S.HomeSitesJoin>{' & '}</S.HomeSitesJoin> : null}
            {renderAllyHomeSite(site, `h${index}`)}
        </React.Fragment>
    ));
}

interface CardImageProps {
    imageUrl?: string;
    alt: string;
    draggable?: boolean;
}

export const CardImage: React.FC<CardImageProps> = ({
    imageUrl,
    alt,
    draggable = false,
}) => {
    const { src, onError } = useImageSrcFallback(
        imageUrl,
        'interface/lotr_cardback.webp'
    );

    if (!imageUrl) {
        return (
            <S.Visual
                src="interface/lotr_cardback.webp"
                alt={alt}
                draggable={false}
            />
        );
    }

    return (
        <S.Visual
            src={src}
            alt={alt}
            draggable={draggable}
            onError={onError}
        />
    );
};

function sanitizeFilterId(raw: string): string {
    return `wraith-${raw.replace(/[^a-zA-Z0-9_-]/g, '')}`;
}

const WraithWorldOverlay: React.FC<{
    imageUrl?: string;
    alt: string;
    filterId: string;
    size: 'sm' | 'md' | 'lg';
}> = ({ imageUrl, alt, filterId, size }) => {
    const turbulenceRef = useRef<SVGFETurbulenceElement>(null);
    const displaceRef = useRef<SVGFEDisplacementMapElement>(null);

    useEffect(() => {
        const turbulence = turbulenceRef.current;
        const displace = displaceRef.current;
        if (!turbulence || !displace) return;

        const baseScale = size === 'lg' ? 18 : size === 'md' ? 12 : 9;
        let frame = 0;
        const tick = (now: number) => {
            const t = now / 2000;
            const fx =
                0.013 +
                Math.sin(t * 0.33) * 0.006 +
                Math.sin(t * 0.91) * 0.0025;
            const fy =
                0.032 + Math.cos(t * 0.27) * 0.012 + Math.sin(t * 0.6) * 0.004;
            turbulence.setAttribute(
                'baseFrequency',
                `${fx.toFixed(4)} ${fy.toFixed(4)}`
            );
            const scale =
                baseScale +
                Math.sin(t * 0.52) * (baseScale * 0.45) +
                Math.sin(t * 1.25) * (baseScale * 0.18);
            displace.setAttribute('scale', scale.toFixed(2));
            frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(frame);
    }, [size]);

    return (
        <>
            <S.WraithWorldFilterSvg aria-hidden>
                <filter
                    id={filterId}
                    x="-25%"
                    y="-25%"
                    width="150%"
                    height="150%"
                    colorInterpolationFilters="sRGB"
                >
                    <feTurbulence
                        ref={turbulenceRef}
                        type="fractalNoise"
                        baseFrequency="0.018 0.04"
                        numOctaves="3"
                        seed="3"
                        result="noise"
                    />
                    <feDisplacementMap
                        ref={displaceRef}
                        in="SourceGraphic"
                        in2="noise"
                        scale="10"
                        xChannelSelector="R"
                        yChannelSelector="G"
                    />
                </filter>
            </S.WraithWorldFilterSvg>
            <S.WraithWorldLayer $filterId={filterId}>
                <S.WraithWorldVisual>
                    <CardImage imageUrl={imageUrl} alt={alt} />
                </S.WraithWorldVisual>
                <S.WraithWorldVeil />
            </S.WraithWorldLayer>
        </>
    );
};

interface CardProps {
    card: CardState;
    isPlayable?: boolean;
    isDraggable?: boolean;
    isPlayableEvent?: boolean;
    designationTargetIds?: string[];
    index?: number;
    currentSiteIndex?: number;
    roaming?: number;
    signet?: CardSignet;
    size?: 'sm' | 'md' | 'lg';
    isRingBearer?: boolean;
    isWounded?: boolean;
    isActionable?: boolean;
    isOverwhelmed?: boolean;
    G?: GameState;
    isDead?: boolean;
    isOpponent?: boolean;
    isDisabled?: boolean;
    burdens?: number;
    isFaceDown?: boolean;
    currentLang?: SupportedLanguage;
    phase?: string;
    playerID?: string;
    /** Séide empilé sur un site : halo + clic direct (pas le petit sceau). */
    isStackedOnSite?: boolean;
    /**
     * Empilé sur une carte support (Web…) : image seule, pas de stats / mots-clés.
     * Le zoom (hover) garde le détail complet.
     */
    visualOnly?: boolean;
    /**
     * Survol géré par le parent (ex. pile visuelle soutien) :
     * ne pas poser / retirer le zoom depuis cette carte.
     */
    suppressHover?: boolean;
    onActivateAbility?: (
        sourceInstanceId: string,
        abilityId: string,
        chosenTargetId?: string
    ) => void;
}

export const Card: React.FC<CardProps> = ({
    card,
    G,
    isPlayable,
    size = 'md',
    isDraggable = false,
    isPlayableEvent = false,
    designationTargetIds,
    index,
    isRingBearer: isRingBearerProp,
    currentSiteIndex,
    isWounded = false,
    isOverwhelmed = false,
    isDead = false,
    isOpponent = false,
    isDisabled = false,
    isActionable,
    burdens = 0,
    isFaceDown: isFaceDownProp,
    currentLang: currentLangProp,
    phase,
    playerID,
    isStackedOnSite = false,
    visualOnly = false,
    suppressHover = false,
    onActivateAbility,
}) => {
    const { setHoveredCard } = useHoverCard();
    const { startDrag } = useDrag();
    const targeting = useOptionalTargeting();
    const { myPlayerId } = useFaction();
    const localFaction = useLocalFaction();
    const prefs = usePreferencesOptional();
    const currentLang = currentLangProp ?? prefs?.cardLanguage ?? 'fr';
    const chrome = getCardChrome(currentLang);
    const uiChrome = getUiMessages(prefs?.uiLanguage ?? 'fr').chrome;
    const roamingPenaltyTitle = uiChrome.roamingPenalty;
    const recoilDown = isWoundRecoilDown(card?.kind, localFaction, isOpponent);
    const cardPickId = card?.instanceId || card?.id;
    const isDesignationPick =
        Boolean(cardPickId) &&
        targeting?.targetingKind === 'DESIGNATION' &&
        targeting.isCardTargetable(cardPickId!);
    /** Halo de ciblage plateau déjà posé → couper les autres glows carte. */
    const isTargetingHaloPick =
        Boolean(cardPickId) &&
        Boolean(targeting?.isTargetingActive) &&
        targeting!.isCardTargetable(cardPickId!);

    const [isTakingDamage, setIsTakingDamage] = useState(false);
    const [isExerting, setIsExerting] = useState(false);
    const [exertGen, setExertGen] = useState(0);
    const [isHealing, setIsHealing] = useState(false);
    const [healGen, setHealGen] = useState(0);
    const [isAbilityMenuOpen, setIsAbilityMenuOpen] = useState(false);
    const [abilityBubbleCoords, setAbilityBubbleCoords] = useState({
        top: 0,
        left: 0,
    });
    const abilityButtonRef = useRef<HTMLButtonElement>(null);
    const abilityBubbleRef = useRef<HTMLDivElement>(null);
    const prevWoundsRef = useRef(card?.wounds || 0);
    const prevCardKeyRef = useRef(card?.instanceId || card?.id);
    const lastExertedIdsRef = useRef(G?.lastExertedCardIds);
    lastExertedIdsRef.current = G?.lastExertedCardIds;

    const isAttachedCard = Boolean(
        card &&
        (requiresAttachmentTarget(card) ||
            card.attachedViaAid ||
            card.type === 'RING')
    );
    const viewerPlayerId = myPlayerId || playerID;
    // Propriété = zone (isOpponent), sauf capacités d’une source dont le kind
    // est celui du joueur (Désertion Ombre sur compagnon adverse…).
    const viewerOwnsCard = Boolean(card && !isOpponent);
    // Empilé (visualOnly) : pas de sceau / bulle — on joue par drag, comme la main.
    const visibleAbilities =
        card && size === 'sm' && !isAttachedCard && !visualOnly
            ? collectVisibleAbilities(G, card).filter(
                  ({ ability }) => !isCostlessPlayFromCardStack(ability)
              )
            : [];
    const abilityContext =
        G && viewerPlayerId
            ? { G, ctx: { phase }, playerID: viewerPlayerId }
            : null;
    const hostKey = card?.instanceId || card?.id;
    const listedAbilities = visibleAbilities.filter(({ source, ability }) => {
        const sourceKey = source.instanceId || source.id;
        const isProjected = Boolean(
            hostKey && sourceKey && hostKey !== sourceKey
        );
        // Projection (site → orc…) : l’hôte doit pouvoir payer le coût désigné,
        // pas seulement « un autre perso éligible quelque part ».
        const projectedHostCanPayCost = () => {
            if (!G || !isProjected || !hostKey) return true;
            const exert = ability.cost?.[0]?.exert?.[0];
            if (
                !exert ||
                exert.target === 'SELF' ||
                exert.target === 'BEARER' ||
                !Array.isArray(exert.target)
            ) {
                return true;
            }
            return getCostDesignationCandidates(
                G,
                source,
                ability,
                viewerPlayerId
            ).some(
                (candidate) =>
                    (candidate.instanceId || candidate.id) === hostKey
            );
        };

        if (G?.responseWindow?.isOpen) {
            if (!abilityMatchesPhase(ability, 'RESPONSE')) return false;
            if (!abilityMatchesTrigger(ability, G.pendingEvent, source, G)) {
                return false;
            }
            if (!responseAbilityStillAvailable(G, source, ability)) return false;
            return (
                projectedHostCanPayCost() &&
                canPayAbilityCost(
                    G,
                    source,
                    ability.cost,
                    viewerPlayerId
                ) &&
                abilityHasLegalEffectTarget(
                    G,
                    source,
                    ability,
                    viewerPlayerId
                )
            );
        }
        // Hors fenêtre de réponse : jamais une Response dans la bulle
        if (abilityMatchesPhase(ability, 'RESPONSE')) return false;
        if (!phase || !abilityMatchesPhase(ability, phase)) return false;
        if (!G || !abilityContext) return true;
        // Source (attachement) ou hôte : le joueur doit pouvoir activer la source.
        if (!canUseAbility(source, abilityContext).valid) return false;
        return (
            projectedHostCanPayCost() &&
            abilityMeetsPlayRestrictions(G, source, ability) &&
            canPayAbilityCost(
                G,
                source,
                ability.cost,
                viewerPlayerId
            ) &&
            abilityHasLegalEffectTarget(
                G,
                source,
                ability,
                viewerPlayerId
            )
        );
    });
    // Bouton si on possède la zone, ou si une capacité listée est activable
    // depuis une source « à soi » sur un hôte adverse (Désertion…).
    const showAbilityButton = Boolean(
        card &&
        size === 'sm' &&
        !isAttachedCard &&
        !visualOnly &&
        visibleAbilities.length > 0 &&
        (viewerOwnsCard || listedAbilities.length > 0)
    );
    const abilityPhaseMatch = Boolean(
        card &&
        showAbilityButton &&
        abilityContext &&
        listedAbilities.length > 0 &&
        (G?.responseWindow?.isOpen
            ? String(G.responseWindow.activePlayerId) ===
              String(viewerPlayerId)
            : listedAbilities.some(({ source }) =>
                  canUseAbility(source, abilityContext).valid
              ))
    );

    /** Empilé jouable : clic sur la mini-carte (le sceau est trop petit après scale). */
    const stackedDirectPlay =
        isStackedOnSite &&
        abilityPhaseMatch &&
        listedAbilities.length === 1;

    if (isAbilityMenuOpen && !abilityPhaseMatch) {
        setIsAbilityMenuOpen(false);
    }

    useLayoutEffect(() => {
        if (!isAbilityMenuOpen || !abilityPhaseMatch) return;

        const updateCoords = () => {
            const rect = abilityButtonRef.current?.getBoundingClientRect();
            if (!rect) return;
            setAbilityBubbleCoords({
                top: rect.top - 4,
                left: rect.left + rect.width / 2,
            });
        };

        updateCoords();
        window.addEventListener('resize', updateCoords);
        window.addEventListener('scroll', updateCoords, true);
        return () => {
            window.removeEventListener('resize', updateCoords);
            window.removeEventListener('scroll', updateCoords, true);
        };
    }, [isAbilityMenuOpen, abilityPhaseMatch]);

    useEffect(() => {
        if (!isAbilityMenuOpen || !abilityPhaseMatch) return;

        const handlePointerDown = (event: PointerEvent) => {
            const target = event.target as Node;
            if (abilityButtonRef.current?.contains(target)) return;
            if (abilityBubbleRef.current?.contains(target)) return;
            setIsAbilityMenuOpen(false);
        };

        document.addEventListener('pointerdown', handlePointerDown);
        return () => {
            document.removeEventListener('pointerdown', handlePointerDown);
        };
    }, [isAbilityMenuOpen, abilityPhaseMatch]);

    useEffect(() => {
        if (!card) return;
        const currentWounds = card.wounds || 0;
        const cardKey = card.instanceId || card.id;

        // La carte du zoom n’est pas démontée : Aragorn blessé → pipe = 2→0
        // et ça jouait le voile de soin. Changement d’identité : on reset.
        if (prevCardKeyRef.current !== cardKey) {
            prevCardKeyRef.current = cardKey;
            prevWoundsRef.current = currentWounds;
            setIsHealing(false);
            setIsTakingDamage(false);
            setIsExerting(false);
            return;
        }

        if (currentWounds > prevWoundsRef.current) {
            const cardId = card.instanceId || card.id;
            const exertedIds = lastExertedIdsRef.current;
            const fromExert = Boolean(
                exertedIds?.includes(cardId) || exertedIds?.includes(card.id)
            );

            if (fromExert) {
                setExertGen((n) => n + 1);
                setIsExerting(true);
                const timer = setTimeout(() => {
                    setIsExerting(false);
                }, 500);
                prevWoundsRef.current = currentWounds;
                return () => clearTimeout(timer);
            }

            setIsTakingDamage(true);
            const timer = setTimeout(() => {
                setIsTakingDamage(false);
            }, 650);

            prevWoundsRef.current = currentWounds;
            return () => clearTimeout(timer);
        }

        if (currentWounds < prevWoundsRef.current) {
            setHealGen((n) => n + 1);
            setIsHealing(true);
            const timer = setTimeout(() => {
                setIsHealing(false);
            }, 1150);
            prevWoundsRef.current = currentWounds;
            return () => clearTimeout(timer);
        }

        prevWoundsRef.current = currentWounds;
    }, [card?.wounds, card?.instanceId, card?.id]);

    // Pulses avant tout return anticipé (règles des hooks).
    const pulseOnBoard = size === 'sm' && Boolean(card);
    const strengthPulse = usePulseOnChange(
        pulseOnBoard && card ? getEffectiveStrength(card, G) : undefined
    );
    const vitalityPulse = usePulseOnChange(
        pulseOnBoard && card ? getEffectiveVitality(card, G) : undefined
    );
    const resistancePulse = usePulseOnChange(
        pulseOnBoard && card
            ? getEffectiveResistance(card, burdens, G)
            : undefined
    );
    const effectiveSiteForPulse =
        card != null ? getEffectiveMinionSiteNumber(card) : undefined;
    const isRoamingForPulse =
        Boolean(card) &&
        typeof currentSiteIndex === 'number' &&
        isMinionRoaming(card!, currentSiteIndex);
    const roamingPulse = usePulseOnChange(
        pulseOnBoard && card
            ? `${effectiveSiteForPulse ?? ''}:${isRoamingForPulse ? 1 : 0}`
            : undefined
    );
    const twilightPulse = usePulseOnChange(
        pulseOnBoard && card ? card.twilightCost : undefined
    );

    if (!card) return null;

    const isFaceDown = Boolean(
        isOpponent && (isFaceDownProp || card?.isFaceDown)
    );

    const { title, subtitle, gameText, loreText } = getCardText(
        card,
        currentLang,
        G?.setupState?.matchFormat
    );

    // 🂠 CAS DE LA CARTE FACE CACHÉE
    if (isFaceDown) {
        return (
            <S.CardContainer
                $size={size}
                $isOpponent={isOpponent}
                $isDisabled={isDisabled}
                $type=""
                $kind=""
                style={{ cursor: 'default', userSelect: 'none' }}
                onDragStart={(e) => e.preventDefault()}
            >
                <S.VisualContainer $type={card?.type}>
                    <S.Visual
                        src="interface/lotr_cardback.webp"
                        alt={uiChrome.common.faceDownCard}
                        draggable={false}
                    />
                </S.VisualContainer>
            </S.CardContainer>
        );
    }

    const isShadow = card.kind === 'SHADOW';

    const isRingBearer = isRingBearerProp ?? isRingBearerCard(card);

    const cultureFrameSrc =
        size !== 'sm' && card.culture
            ? S.resolveCultureFrameSrc({
                  $culture: card.culture,
                  $type: card.type,
                  $race: card.race,
                  $kind: card.kind,
              })
            : null;
    const artifactFrameSrc =
        size !== 'sm' && card.culture
            ? S.resolveArtifactOverlaySrc({
                  $culture: card.culture,
                  $type: card.type,
                  $race: card.race,
                  $kind: card.kind,
              })
            : null;

    const handleMouseEnter = () => {
        if (suppressHover || size === 'lg') return;
        setHoveredCard(card);
    };

    const handleMouseLeave = () => {
        if (suppressHover || size === 'lg') return;
        setHoveredCard(null);
    };

    const handleDragStart = (e: React.DragEvent) => {
        if (!isDraggable || isPlayable === false || index === undefined) {
            e.preventDefault();
            return;
        }
        const dragPayload = {
            cardIndex: index,
            cardId: card.id,
            kind: card.kind,
            type: card.type,
            race: card.race,
            gameText: gameText,
            loreText: loreText,
        };
        e.dataTransfer.setData('text/plain', JSON.stringify(dragPayload));
        e.dataTransfer.effectAllowed = 'move';
        setHoveredCard(null);
    };

    const translatedType = chrome.type(card.type);
    const translatedSubtype =
        chrome.subtype(card.subtype) || undefined;
    const translatedPhases = (card.phases || [])
        .map((phase) => chrome.phase(phase) || phase)
        .filter(Boolean);
    const phaseLabel =
        translatedPhases.length > 0
            ? translatedPhases.join(` ${chrome.or} `)
            : undefined;
    const translatedRace = chrome.race(card.race);

    const handlePointerDown = (e: React.PointerEvent) => {
        if (!isDraggable || isPlayable === false || index === undefined) return;
        e.preventDefault();
        startDrag(
            card,
            index,
            e,
            'HAND',
            'portrait',
            undefined,
            isPlayableEvent,
            designationTargetIds
        );
        setHoveredCard(null);
    };

    const isCharacter = ['COMPANION', 'ALLY', 'MINION'].includes(card.type);
    const isFreepeopleCharacter = ['COMPANION', 'ALLY'].includes(card.type);

    const effectiveMinionSiteNumber = getEffectiveMinionSiteNumber(card);
    const isRoaming =
        typeof currentSiteIndex === 'number' &&
        isMinionRoaming(card, currentSiteIndex);

    const effectiveVitality = getEffectiveVitality(card, G);
    const effectiveStrength = getEffectiveStrength(card, G);
    const effectiveResistance = getEffectiveResistance(card, burdens, G);

    // 🟢 État permanent : est-ce que la carte a des blessures ?
    const hasWounds = (card.wounds || 0) > 0;

    const isAttachment = requiresAttachmentTarget(card);
    /**
     * Empilé sur support (Narsil…) : même chrome sm que les situations en soutien.
     * On force seulement les props de rendu — pas le CSS de positionnement de la pile.
     */
    const stackedAsSupport =
        visualOnly &&
        !['COMPANION', 'ALLY', 'MINION'].includes(card.type);
    const useAttachmentChrome = isAttachment && !visualOnly;

    const attachmentResistance = card.resistance ?? 0;
    // Plateau (sm) : résistance effective. Zoom (lg) : valeur imprimée seule
    // (comme force / vitalité) — pas les attachements / fardeaux / modifs.
    const displayResistance = useAttachmentChrome
        ? attachmentResistance > 0
            ? `+${attachmentResistance}`
            : `${attachmentResistance}`
        : size === 'sm'
          ? effectiveResistance
          : card.resistance;

    const shouldShowResistance =
        size === 'sm'
            ? useAttachmentChrome
                ? card.resistance !== undefined
                : true
            : useAttachmentChrome
              ? card.resistance !== undefined
              : !card.signet && card.resistance !== undefined;

    const shouldShowSignet = Boolean(card.signet);

    const effectiveKeywords = getEffectiveKeywords(card, G);

    const rawActionable = isActionable ?? card?.isActionable ?? false;
    /** Pendant un ciblage plateau, un seul halo (or/rouge) — pas le jaune « jouable ». */
    const effectiveIsActionable =
        (rawActionable &&
            !isOpponent &&
            !showAbilityButton &&
            !isTargetingHaloPick) ||
        Boolean(stackedDirectPlay);

    const activateListedAbility = (source: CardState, ability: Ability) => {
        const hostId = card.instanceId || card.id;
        const sourceId = source.instanceId || source.id;
        // Ne pré-désigner le porteur que s’il est vraiment une cible de désignation
        // (ex. exert un Hobbit / projection site). Pas pour défausser une herbe à pipe.
        // Projection (site / nom propre) : l’hôte EST la cible du coût par
        // construction — ne pas dépendre du joueur « qui regarde » la carte
        // (filtre acteur), sinon on redemande de choisir un séide (Dol Guldur).
        const hostIsCostTarget = Boolean(
            G &&
            sourceId !== hostId &&
            (abilityProjectsOnto(G, source, ability, card) ||
                getCostDesignationCandidates(
                    G,
                    source,
                    ability,
                    viewerPlayerId
                ).some(
                    (candidate) =>
                        (candidate.instanceId || candidate.id) === hostId
                ))
        );
        onActivateAbility?.(
            sourceId,
            ability.id,
            hostIsCostTarget ? hostId : undefined
        );
    };

    return (
        <S.CardContainer
            $culture={card.culture}
            $type={card.type}
            $race={card.race}
            $subtype={stackedAsSupport ? 'SUPPORT-AREA' : card.subtype}
            $kind={card.kind}
            $isShadow={isShadow}
            $isPlayable={isPlayable}
            $size={size}
            $isActionable={effectiveIsActionable}
            $isRoaming={isRoaming}
            $isWounded={isWounded || hasWounds}
            $isTakingDamage={isTakingDamage}
            $isExerting={isExerting}
            $exertGen={exertGen}
            $isOverwhelmed={isOverwhelmed || card.isOverwhelmed}
            $isDead={isDead || card.isDead}
            $isOpponent={isOpponent}
            $recoilDown={recoilDown}
            $isDisabled={isDisabled}
            onMouseEnter={handleMouseEnter}
            onMouseLeave={handleMouseLeave}
            onDragStart={isDraggable ? handleDragStart : undefined}
            onPointerDown={handlePointerDown}
            onClick={(e) => {
                if (!stackedDirectPlay) return;
                e.stopPropagation();
                const entry = listedAbilities[0];
                if (!entry) return;
                activateListedAbility(entry.source, entry.ability);
            }}
            data-draggable={isDraggable ? 'true' : undefined}
            data-cursor={stackedDirectPlay ? 'hand' : undefined}
            data-interactive={stackedDirectPlay ? 'true' : undefined}
            data-overwhelmed={card.isOverwhelmed ? 'true' : 'false'}
            $isAttachment={useAttachmentChrome}
        >
            {size === 'lg' && getCollectorNumber(card) && (
                <S.CardIdBadge aria-hidden>
                    {getCollectorNumber(card)}
                </S.CardIdBadge>
            )}
            {isHealing && (
                <S.HealOverlay $healGen={healGen} aria-hidden>
                    <S.HealGlow />
                    <S.HealVeil />
                    {Array.from({ length: 7 }, (_, i) => (
                        <S.HealSparkle key={`${healGen}-${i}`} $index={i} />
                    ))}
                </S.HealOverlay>
            )}
            {!visualOnly &&
                isCharacter &&
                size === 'sm' &&
                effectiveKeywords.length > 0 && (
                <S.KeywordsContainer>
                    {effectiveKeywords.map((kw) => (
                        <KeywordBadge
                            key={kw.raw}
                            keyword={kw.raw as CardKeyword}
                            value={kw.value}
                            size={18}
                        />
                    ))}
                </S.KeywordsContainer>
            )}

            {!visualOnly && hasWounds && size === 'sm' && (
                <S.WoundsOverlay>
                    {Array.from({ length: card.wounds! }).map((_, i) => (
                        <S.WoundToken
                            key={i}
                            width="24px"
                            src="interface/tokens/token_blood.webp"
                        />
                    ))}
                </S.WoundsOverlay>
            )}

            {!visualOnly &&
                size === 'sm' &&
                card.cultureTokens &&
                Object.values(card.cultureTokens).some((n) => (n || 0) > 0) && (
                    <S.CultureTokensOverlay
                        title={Object.entries(card.cultureTokens)
                            .filter(([, n]) => (n || 0) > 0)
                            .map(([c, n]) => `${n} ${c}`)
                            .join(', ')}
                    >
                        {Object.entries(card.cultureTokens).flatMap(
                            ([culture, count]) =>
                                Array.from({ length: count || 0 }, (_, i) => (
                                    <S.CultureTokenPip
                                        key={`${culture}-${i}`}
                                        $culture={culture}
                                        aria-hidden
                                    />
                                ))
                        )}
                    </S.CultureTokensOverlay>
                )}

            <S.CardHeader>
                {size !== 'sm' && (
                    <S.TwilightBadge $isShadow={isShadow} $pulseGen={twilightPulse}>
                        {card.twilightCost}
                    </S.TwilightBadge>
                )}
                <S.CardTitles $type={card.type}>
                    <S.CardTitle $type={card.type}>
                        {card.isUnique && '• '}
                        {title}
                    </S.CardTitle>
                    {subtitle && size !== 'sm' && (
                        <S.CardSubtitle $type={card.type}>
                            {subtitle}
                        </S.CardSubtitle>
                    )}
                </S.CardTitles>
            </S.CardHeader>

            {card.imageUrl && (
                <S.VisualContainer $type={card.type}>
                    <CardImage
                        key={card.id}
                        imageUrl={card.imageUrl}
                        alt={title ?? ''}
                    />
                    {Boolean(
                        G?.wearingTheOneRing &&
                        isRingBearer &&
                        size !== 'lg' &&
                        !isDead &&
                        !isFaceDown
                    ) && (
                        <WraithWorldOverlay
                            imageUrl={card.imageUrl}
                            alt=""
                            filterId={sanitizeFilterId(
                                `${card.instanceId || card.id}-${size}`
                            )}
                            size={size}
                        />
                    )}
                </S.VisualContainer>
            )}

            {/* Cadres culture / artefact : au-dessus du portrait (md/lg), sous le chrome. */}
            {cultureFrameSrc && (
                <S.CultureFrame
                    src={cultureFrameSrc}
                    alt=""
                    draggable={false}
                    aria-hidden
                />
            )}
            {artifactFrameSrc && (
                <S.ArtifactFrame
                    src={artifactFrameSrc}
                    alt=""
                    draggable={false}
                    aria-hidden
                />
            )}

            {size !== 'sm' && (
                <S.CardTypes $type={card.type}>
                    {translatedType && (
                        <S.CardType $type={card.type}>
                            {translatedType}
                        </S.CardType>
                    )}
                    {phaseLabel && (
                        <S.CardType>
                            <S.Separator>•</S.Separator>
                            {phaseLabel}
                        </S.CardType>
                    )}
                    {!phaseLabel &&
                        translatedSubtype &&
                        card.subtype !== 'SUPPORT-AREA' && (
                        <S.CardType>
                            <S.Separator>•</S.Separator>
                            {translatedSubtype}
                        </S.CardType>
                    )}
                    {card.home && card.home.length > 0 && (
                        <S.CardType>
                            <S.Separator>•</S.Separator>
                            {chrome.home}{' '}
                            {renderAllyHomeValue(card.home)}
                        </S.CardType>
                    )}
                    {card.race && (
                        <S.CardType>
                            <S.Separator>•</S.Separator>
                            {translatedRace}
                        </S.CardType>
                    )}
                </S.CardTypes>
            )}

            <S.TextContainer>
                {size !== 'sm' && gameText && (
                    <S.GameText>
                        <FormattedText text={gameText} />
                    </S.GameText>
                )}
                {size === 'lg' && loreText && (
                    <S.LoreText>‟{loreText}”</S.LoreText>
                )}
            </S.TextContainer>

            {!visualOnly && (
            <S.StatsDisplay>
                {card.strength !== undefined && (
                    <S.StrengthBadge $pulseGen={strengthPulse}>
                        {card.type === 'POSSESSION' ||
                        card.type === 'ARTIFACT' ||
                        card.type === 'CONDITION' ||
                        (card.type === 'RING' &&
                            card.subtype !== 'SUPPORT-AREA')
                            ? card.strength > 0
                                ? `+${card.strength}`
                                : `${card.strength}`
                            : size === 'sm'
                              ? effectiveStrength
                              : card.strength}
                    </S.StrengthBadge>
                )}

                {card.vitality !== undefined && (
                    <S.VitalityBadge $pulseGen={vitalityPulse}>
                        {card.type === 'POSSESSION' ||
                        card.type === 'ARTIFACT' ||
                        card.type === 'CONDITION' ||
                        (card.type === 'RING' &&
                            card.subtype !== 'SUPPORT-AREA')
                            ? card.vitality > 0
                                ? `+${card.vitality}`
                                : `${card.vitality}`
                            : size === 'sm'
                              ? effectiveVitality
                              : card.vitality}
                    </S.VitalityBadge>
                )}

                {effectiveMinionSiteNumber !== undefined && (
                    <S.RoamingNumber
                        $isRoaming={isRoaming}
                        $pulseGen={roamingPulse}
                    >
                        {effectiveMinionSiteNumber}

                        {isRoaming && size === 'md' && (
                            <S.RoamingBadge title={roamingPenaltyTitle}>
                                +2
                            </S.RoamingBadge>
                        )}
                    </S.RoamingNumber>
                )}

                {(isFreepeopleCharacter || useAttachmentChrome) &&
                    shouldShowResistance &&
                    displayResistance !== undefined && (
                    <S.ResistanceWrapper>
                        <S.CardResistance
                            $isRingBearer={
                                // canBe = chrome papier ; isRingBearer = Porteur actuel.
                                Boolean(
                                    (card.canBeRingbearer || isRingBearer) &&
                                        !useAttachmentChrome
                                )
                            }
                            $pulseGen={resistancePulse}
                        >
                            {displayResistance}
                        </S.CardResistance>

                        {/* 🟢 Affichage orbital des jetons de Fardeau sur le Porteur de l'Anneau */}
                        {isRingBearer && burdens > 0 && (
                            <S.BurdensOrbitalContainer>
                                {Array.from({ length: burdens }).map((_, i) => {
                                    const angle = (360 / burdens) * i;
                                    return (
                                        <S.OrbitalBurdenSlot
                                            key={i}
                                            $angle={angle}
                                            $radius={22}
                                            $size={32}
                                        >
                                            <S.OrbitalBurdenToken
                                                src="/interface/tokens/twilight_token.webp"
                                                alt={uiChrome.common.burdenToken}
                                                title={uiChrome.pointsFardeau(
                                                    burdens
                                                )}
                                            />
                                        </S.OrbitalBurdenSlot>
                                    );
                                })}
                            </S.BurdensOrbitalContainer>
                        )}
                    </S.ResistanceWrapper>
                )}

                {shouldShowSignet && card.signet && (
                    <S.CardSignet $signet={card.signet} />
                )}
            </S.StatsDisplay>
            )}

            {card.type && card.type === 'RING' && size === 'sm' && (
                <S.AttachmentSubtypeRing
                    src={`/interface/pictos/ONE-RING.webp`}
                    alt={card.type}
                    draggable={false}
                    width="16px"
                />
            )}

            {card.subtype &&
                card.subtype !== 'SUPPORT-AREA' &&
                size === 'sm' && (
                    <S.AttachmentSubtype
                        src={`/interface/pictos/${card.subtype}.webp`}
                        alt={card.subtype}
                        draggable={false}
                        width="16px"
                    />
                )}

            {card.type && card.type === 'FOLLOWER' && size === 'sm' && (
                <S.AttachmentSubtype
                    src={`/interface/pictos/AID.webp`}
                    alt="Follower"
                    draggable={false}
                    width="16px"
                />
            )}

            {showAbilityButton && !stackedDirectPlay && (
                <S.AbilityButton
                    ref={abilityButtonRef}
                    type="button"
                    data-cursor="arrow"
                    $abilityPhaseMatch={
                        abilityPhaseMatch && !isTargetingHaloPick
                    }
                    $culture={card.culture}
                    onPointerDown={(e) => {
                        e.stopPropagation();
                        // Pendant une désignation, le sceau culture ne doit pas
                        // avaler le clic (Merchant à renforcer, etc.).
                        if (isDesignationPick && cardPickId) {
                            targeting?.selectCard(cardPickId);
                        }
                    }}
                    onClick={(e) => {
                        e.stopPropagation();
                        if (isDesignationPick) return;
                        if (!abilityPhaseMatch) return;
                        setIsAbilityMenuOpen((open) => !open);
                    }}
                >
                    {card.culture ? (
                        <img
                            src={`/interface/icons/icon_culture_${card.culture}.webp`}
                            alt={card.culture}
                            draggable={false}
                            width="17px"
                        />
                    ) : null}
                </S.AbilityButton>
            )}

            {showAbilityButton &&
                isAbilityMenuOpen &&
                abilityPhaseMatch &&
                createPortal(
                    <S.AbilityBubble
                        ref={abilityBubbleRef}
                        $top={abilityBubbleCoords.top}
                        $left={abilityBubbleCoords.left}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <S.AbilityBubbleClose
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                setIsAbilityMenuOpen(false);
                            }}
                        >
                            ×
                        </S.AbilityBubbleClose>
                        <S.AbilityBubbleList>
                            {listedAbilities.map(({ source, ability }) => {
                                const { cost, effect } =
                                    formatAbilityLabelParts(
                                        ability,
                                        source,
                                        card,
                                        prefs?.uiLanguage ?? 'fr'
                                    );
                                return (
                                    <li
                                        key={`${source.instanceId || source.id}:${ability.id}`}
                                    >
                                        <S.AbilityBubbleItem
                                            type="button"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                activateListedAbility(
                                                    source,
                                                    ability
                                                );
                                                setIsAbilityMenuOpen(false);
                                            }}
                                        >
                                            {cost ? (
                                                <span className="ability-bubble-cost">
                                                    <FormattedText
                                                        text={cost}
                                                    />
                                                </span>
                                            ) : null}
                                            {effect ? (
                                                <>
                                                    {cost ? ' : ' : null}
                                                    <FormattedText
                                                        text={effect}
                                                    />
                                                </>
                                            ) : null}
                                        </S.AbilityBubbleItem>
                                    </li>
                                );
                            })}
                        </S.AbilityBubbleList>
                    </S.AbilityBubble>,
                    document.body
                )}
        </S.CardContainer>
    );
};
