import React from 'react';
import styled from 'styled-components';
import {
    normalizeDeckFormat,
    type GameFormatId,
} from '../decks/formatRules';

type MarkKind = 'regular' | 'svg' | 'none';

const REGULAR_GLYPH: Partial<Record<GameFormatId, string>> = {
    fellowship_block: '\u25CB',
    towers_block: '`',
    king_block: '~',
};

function markKind(id: GameFormatId): MarkKind {
    if (REGULAR_GLYPH[id]) return 'regular';
    if (
        id === 'expanded' ||
        id === 'open' ||
        id === 'movie_block' ||
        id === 'hunters_block' ||
        id === 'war_of_the_ring_block'
    ) {
        return 'svg';
    }
    return 'none';
}

/**
 * SVG Repo « expand » (Bigmug / Catalin Fertu), CC BY.
 * Deux flèches diagonales qui s’écartent.
 */
function ExpandedMark() {
    return (
        <Svg viewBox="0 0 32 32" aria-hidden $compact>
            <path
                fill="currentColor"
                d="M31.685,0.3 C31.503,0.12 31.251,0 30.972,0 L22,0 C21.447,0 21,0.45 21,1 C21,1.55 21.447,2 22,2 L28.629,2 L17.83,12.8 L19.244,14.21 L30.031,3.42 L30,10 C30,10.55 30.447,11 31,11 C31.553,11 32,10.55 32,10 L32,1 C32,0.7 31.878,0.46 31.685,0.3 Z M12.756,17.79 L1.969,28.58 L2,22 C2,21.45 1.553,21 1,21 C0.447,21 0,21.45 0,22 L0,31 C0,31.3 0.122,31.54 0.315,31.7 C0.497,31.88 0.749,32 1.028,32 L10,32 C10.553,32 11,31.55 11,31 C11,30.45 10.553,30 10,30 L3.371,30 L14.17,19.2 L12.756,17.79 Z"
            />
        </Svg>
    );
}

function OpenMark() {
    return (
        <Svg viewBox="0 0 16 16" aria-hidden>
            <path
                d="M5.2 7.1V5.15A2.8 2.8 0 0 1 10.7 4.4"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.45"
                strokeLinecap="round"
            />
            <rect
                x="3.15"
                y="7.05"
                width="9.7"
                height="6.7"
                rx="1.15"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.45"
            />
            <circle cx="8" cy="10.15" r="0.85" fill="currentColor" />
        </Svg>
    );
}

/**
 * SVG Repo « archery-arrow-down » (Ficons / fiction), domaine public.
 * Deux copies croisées en X.
 */
const HUNTERS_ARROW_PATH =
    'M895,1792l-198.5-431l157.5,84.5V462.9l-123.6-99.3V0l165,133.2L1061.6,0v363.6l-125.6,99.3v982.3l159.5-84.5L895,1792z';

function HuntersMark() {
    return (
        <Svg viewBox="0 0 1792 1792" aria-hidden $wide>
            <g
                fill="currentColor"
                transform="translate(896 896) scale(0.9) rotate(135) translate(-896 -896)"
            >
                <path d={HUNTERS_ARROW_PATH} />
            </g>
            <g
                fill="currentColor"
                transform="translate(896 896) scale(0.9) rotate(-135) translate(-896 -896)"
            >
                <path d={HUNTERS_ARROW_PATH} />
            </g>
        </Svg>
    );
}

/**
 * Game Icons « overlord-helm » (Lorc), CC BY 3.0.
 * Casque de seigneur sombre — le plus proche d’une tête de Sauron
 * parmi les pictos libres trouvés.
 */
function WarOfTheRingMark() {
    return (
        <Svg viewBox="0 0 512 512" aria-hidden $filled>
            <path
                fill="currentColor"
                d="M183.188 20.107c-19.58 65.304-41.643 129.72-30.362 186.127l.352 1.766l-16.03 80.148l15.366 92.19L234.17 488.36l12.03-83.46L224 416c-16-32-16-64 0-80l-48-16v-64c10.394 10.394 34.29 27.534 54.146 38.273l-15.564-54.478l.69-2.072l-31.51-9.002l-.575-208.613zM329 22.81v205.694l-32.27 9.22l.688 2.07l-15.564 54.48C301.71 283.533 325.606 266.393 336 256v64l-48 16c16 16 16 48 0 80l-22.21-11.104l12.048 84.32l81.644-108.86l15.37-92.208L358.822 208l.352-1.766C370.278 150.712 348.196 87.226 329 22.81m-73 49.75l-7 56v64.9l-15.582 46.745L256 319.238l22.582-79.033L263 193.46v-64.9zm25 110.89v7.09l10.03 30.09l19.97-5.704v-17.322c-12.287-6.115-21.97-10.802-30-14.153zm-50 .005c-7.888 3.29-17.36 7.866-29.324 13.815l.05 17.863l19.243 5.498L231 190.54zM192 288v16l32 16zm128 0l-32 32l32-16zM25.97 372.31c-4.88 23.452-7.363 47.226-4 72.872c10.904-5.418 22.286-8.96 33.968-10.907c-12.438-17.27-22.396-38.742-29.97-61.966zm460.01 0c-7.575 23.223-17.532 44.695-29.97 61.965c11.68 1.947 23.063 5.49 33.97 10.907c3.36-25.646.877-49.42-4-72.873zm-396.01 9.833c-3.055 14.682-5.173 29.488-5.51 44.8c5.497-4.264 11.312-8.804 18.14-12.713c-4.768-10.11-8.98-20.89-12.63-32.087m332.01 0c-3.653 11.196-7.865 21.977-12.632 32.087c6.828 3.91 12.642 8.45 18.138 12.713c-.336-15.312-2.453-30.118-5.507-44.8zm-290.37 41.654c-7.614.14-13.588 2.403-19.616 5.793c-5.165 2.904-10.355 6.87-15.77 11.033l106.108 63.19l-63.082-79.325c-2.088-.296-4.228-.656-6.094-.69q-.784-.015-1.545 0zm247.183 0c-1.866.035-4.007.394-6.096.69l-63.084 79.33l106.112-63.194c-5.415-4.163-10.607-8.13-15.772-11.033c-6.43-3.616-12.796-5.95-21.16-5.793m-301.2 26.69c-21.304.15-40.785 5.3-58.886 17.447l4.56 19.586l132.567 9.953l-60.994-36.627l.115-.03l-8.922-5.312l.008.058zm356.764 0l-8.45 5.077l.007-.06l-8.922 5.312l.117.03l-60.997 36.63l132.57-9.956l4.557-19.586c-18.1-12.148-37.58-17.298-58.883-17.446z"
            />
        </Svg>
    );
}

function MovieMark() {
    return (
        <Svg viewBox="0 0 16 16" aria-hidden>
            <path
                d="M2.2 6.15h11.6v7.15c0 .55-.45 1-1 1H3.2c-.55 0-1-.45-1-1V6.15Z"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.35"
                strokeLinejoin="round"
            />
            <path
                d="M2.35 6.2 3.7 2.55h10.15L12.5 6.2"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.35"
                strokeLinejoin="round"
            />
            <path
                d="M5.15 2.7 6.55 6.05M8.05 2.7 9.45 6.05M10.95 2.7 12.35 6.05"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.2"
                strokeLinecap="round"
            />
        </Svg>
    );
}

/** Symbole de format (police Decipher ou SVG). */
export function FormatMark({
    format,
}: {
    format: GameFormatId | unknown;
}) {
    const id = normalizeDeckFormat(format);
    const kind = markKind(id);
    if (kind === 'none') return null;
    if (kind === 'regular') {
        return <RegularGlyph aria-hidden>{REGULAR_GLYPH[id]}</RegularGlyph>;
    }
    if (id === 'expanded') return <ExpandedMark />;
    if (id === 'open') return <OpenMark />;
    if (id === 'movie_block') return <MovieMark />;
    if (id === 'hunters_block') return <HuntersMark />;
    if (id === 'war_of_the_ring_block') return <WarOfTheRingMark />;
    return null;
}

const RegularGlyph = styled.span`
    font-family: 'DecipherRegular', Georgia, serif;
    font-size: 1.2em;
    line-height: 1;
    display: inline-block;
    transform: translateY(0.06em);
`;

function svgMarkSize(p: {
    $filled?: boolean;
    $wide?: boolean;
    $compact?: boolean;
}): string {
    if (p.$compact) return '0.575em';
    if (p.$wide) return '1.16em';
    if (p.$filled) return '1.15em';
    return '0.95em';
}

const Svg = styled.svg<{
    $filled?: boolean;
    $wide?: boolean;
    $compact?: boolean;
}>`
    width: ${svgMarkSize};
    height: ${svgMarkSize};
    display: inline-block;
    flex-shrink: 0;
    overflow: visible;
`;
