import styled from 'styled-components';
import { getStarterThumbnailSrc } from '../decks/starters';
import type { GameFormatId } from '../decks/formatRules';
import { DeckNameWithFormat } from './DeckNameWithFormat';

/** Nom de starter + vignette boîte à gauche, si l’image est connue. */
export function StarterDeckName({
    id,
    name,
    format,
    compact = false,
}: {
    id: string;
    name: string;
    format?: GameFormatId | unknown;
    compact?: boolean;
}) {
    const src = getStarterThumbnailSrc(id);
    return (
        <Wrap>
            {src ? <Thumb src={src} alt="" $compact={compact} /> : null}
            <DeckNameWithFormat name={name} format={format} />
        </Wrap>
    );
}

const Wrap = styled.span`
    display: inline-flex;
    align-items: center;
    min-width: 0;
    max-width: 100%;
    gap: 10px;
`;

const Thumb = styled.img<{ $compact?: boolean }>`
    width: ${(p) => (p.$compact ? '28px' : '48px')};
    height: auto;
    aspect-ratio: 537 / 740;
    object-fit: cover;
    flex: 0 0 auto;
    display: block;
    border: 1px solid rgba(232, 230, 225, 0.28);
    background: rgba(0, 0, 0, 0.45);
    box-shadow: 0 2px 6px rgba(0, 0, 0, 0.4);
`;
