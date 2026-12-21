import React from 'react';
import styled from 'styled-components';
import {
    getGameFormatAcronym,
    getGameFormatDisplayTitle,
} from '../decks/formatDisplay';
import type { GameFormatId } from '../decks/formatRules';
import { FormatMark } from './FormatMark';

export function FormatSuffix({
    format,
}: {
    format: GameFormatId | unknown;
}) {
    return (
        <Suffix title={getGameFormatDisplayTitle(format)}>
            <Bracket aria-hidden>[</Bracket>
            <Acronym>{getGameFormatAcronym(format)}</Acronym>
            <FormatMark format={format} />
            <Bracket aria-hidden>]</Bracket>
        </Suffix>
    );
}

/** Nom de deck + suffixe format. Le nom enregistré n’est pas modifié. */
export function DeckNameWithFormat({
    name,
    format,
}: {
    name: string;
    format?: GameFormatId | unknown;
}) {
    return (
        <Wrap>
            <Name>{name}</Name>
            <FormatSuffix format={format} />
        </Wrap>
    );
}

const Wrap = styled.span`
    display: inline-flex;
    align-items: baseline;
    min-width: 0;
    max-width: 100%;
    gap: 0.35em;
`;

const Name = styled.span`
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
`;

const Suffix = styled.span`
    display: inline-flex;
    align-items: center;
    flex-shrink: 0;
    gap: 0.22em;
    white-space: nowrap;
    font-weight: 500;
    opacity: 0.88;
`;

const Bracket = styled.span`
    /* DecipherRegular n’a pas de vrais crochets. */
    font-family: Georgia, 'Times New Roman', serif;
    line-height: 1;
`;

const Acronym = styled.span`
    letter-spacing: 0.02em;
`;
