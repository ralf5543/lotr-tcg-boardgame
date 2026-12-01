import React from 'react';
import type { GameState, SiteCardState } from '../../../../game/types';
import * as S from './styles';
import { TokenPlayer } from '../TokenPlayer';
import { KeywordBadge } from '../KeywordBadge';
import { FormattedText } from '../../../../utils/FormattedText';
import { getCardText } from '../../../../utils/i18n';
import type { SupportedLanguage } from '../../../../utils/i18n';
import { getEffectiveSiteKeywords } from '../../../../game/logic/sites';
import { usePulseOnChange } from '../../hooks/usePulseOnChange';
import { useImageSrcFallback } from '../../../../utils/useImageSrcFallback';
import { getCollectorNumber } from '../../../../utils/cardUtils';
import { usePreferencesOptional } from '../../../../contexts/PreferencesContext';

export interface SiteCardProps {
    site: SiteCardState;
    size?: S.SiteCardSize;
    // 🟢 On passe les URLs des avatars pour p0 et p1 (ou boolean si pas d'avatar)
    playersHere?: {
        p0?: { avatarUrl?: string; name?: string } | boolean;
        p1?: { avatarUrl?: string; name?: string } | boolean;
    };
    className?: string;
    style?: React.CSSProperties;
    currentLang?: SupportedLanguage;
    /** Pour terrains conférés depuis l’aire de soutien (Final Strike…). */
    G?: GameState;
}

export const SiteCard: React.FC<SiteCardProps> = ({
    site,
    size = 'md',
    playersHere,
    className,
    style,
    currentLang: currentLangProp,
    G,
}) => {
    const prefs = usePreferencesOptional();
    const currentLang = currentLangProp ?? prefs?.cardLanguage ?? 'fr';

    const { title, gameText } = getCardText(
        site,
        currentLang
    );
    const effectiveKeywords = getEffectiveSiteKeywords(site, G);
    const twilightPulse = usePulseOnChange(site.twilightCost);
    const { src: siteImageSrc, onError: onSiteImageError } =
        useImageSrcFallback(site.imageUrl);

    // Helpers pour extraire facilement les infos p0 / p1
    const p0Data = typeof playersHere?.p0 === 'object' ? playersHere.p0 : null;
    const p1Data = typeof playersHere?.p1 === 'object' ? playersHere.p1 : null;

    const hasP0 = Boolean(playersHere?.p0);
    const hasP1 = Boolean(playersHere?.p1);

    return (
        <S.Container $size={size} className={className} style={style}>
            {size === 'lg' && getCollectorNumber(site) && (
                <S.SiteIdBadge aria-hidden>
                    {getCollectorNumber(site)}
                </S.SiteIdBadge>
            )}
            {effectiveKeywords.length > 0 && size === 'sm' && (
                <S.SiteKeywordsContainer>
                    {effectiveKeywords.map((kw) => (
                        <KeywordBadge
                            key={kw}
                            keyword={kw}
                            size={20}
                            tooltipPlacement="left"
                        />
                    ))}
                </S.SiteKeywordsContainer>
            )}
            <S.Title $size={size}>{title}</S.Title>
            <S.TwilightBadge $size={size} $pulseGen={twilightPulse}>
                {site.twilightCost}
            </S.TwilightBadge>

            {size !== 'sm' && (
                <S.Text $size={size}>
                    <FormattedText text={gameText ?? ''} />
                </S.Text>
            )}
            {size === 'sm' && playersHere && (hasP0 || hasP1) && (
                <S.Footer>
                    {hasP0 && (
                        <TokenPlayer
                            value="0"
                            avatarUrl={p0Data?.avatarUrl}
                            playerName={p0Data?.name}
                        />
                    )}
                    {hasP1 && (
                        <TokenPlayer
                            value="1"
                            avatarUrl={p1Data?.avatarUrl}
                            playerName={p1Data?.name}
                        />
                    )}
                </S.Footer>
            )}

            {siteImageSrc && (
                <S.VisualContainer $size={size}>
                    <S.Visual
                        src={siteImageSrc}
                        alt={site.name}
                        onError={onSiteImageError}
                    />
                </S.VisualContainer>
            )}
        </S.Container>
    );
};
