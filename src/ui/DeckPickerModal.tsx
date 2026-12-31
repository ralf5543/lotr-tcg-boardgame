import { useMemo, useState } from 'react';
import styled, { css } from 'styled-components';
import { compatibleDecks } from '../decks/playMemory';
import { normalizeDeckFormat } from '../decks/formatRules';
import type { DeckConfig } from '../decks/types';
import { useUiMessages } from '../i18n/ui/useUiMessages';
import { DeckNameWithFormat } from './DeckNameWithFormat';
import { StarterDeckName } from './StarterDeckName';

type TabId = 'custom' | 'starters';

export function DeckPickerModal({
    open,
    title,
    tableFormat,
    customDecks,
    starterDecks,
    selectedId,
    loggedIn,
    onSelect,
    onClose,
    onLogin,
}: {
    open: boolean;
    title: string;
    tableFormat: unknown;
    customDecks: DeckConfig[];
    starterDecks: DeckConfig[];
    selectedId?: string;
    loggedIn: boolean;
    onSelect: (deck: DeckConfig) => void;
    onClose: () => void;
    onLogin?: () => void;
}) {
    const { welcome, match: mt } = useUiMessages();
    const [tab, setTab] = useState<TabId>('custom');

    const format = normalizeDeckFormat(tableFormat);
    const custom = useMemo(
        () => compatibleDecks(customDecks, format),
        [customDecks, format]
    );
    const starters = useMemo(
        () => compatibleDecks(starterDecks, format),
        [starterDecks, format]
    );

    if (!open) return null;

    const list = tab === 'custom' ? custom : starters;

    return (
        <Backdrop role="presentation" onClick={onClose}>
            <Card
                role="dialog"
                aria-modal="true"
                aria-label={title}
                onClick={(event) => event.stopPropagation()}
            >
                <Title>{title}</Title>
                <Tabs role="tablist">
                    <Tab
                        type="button"
                        role="tab"
                        aria-selected={tab === 'custom'}
                        $active={tab === 'custom'}
                        onClick={() => setTab('custom')}
                    >
                        {welcome.tabCustomDecks}
                    </Tab>
                    <Tab
                        type="button"
                        role="tab"
                        aria-selected={tab === 'starters'}
                        $active={tab === 'starters'}
                        onClick={() => setTab('starters')}
                    >
                        {welcome.tabOfficialStarters}
                    </Tab>
                </Tabs>
                {tab === 'custom' && !loggedIn ? (
                    <Hint>
                        {welcome.needAccountForCustomDeck}
                        {onLogin ? (
                            <>
                                <br />
                                <LoginButton type="button" onClick={onLogin}>
                                    {welcome.login}
                                </LoginButton>
                            </>
                        ) : null}
                    </Hint>
                ) : list.length === 0 ? (
                    <Hint>{welcome.noCompatibleDecks}</Hint>
                ) : (
                    <List>
                        {list.map((deck) => (
                            <li key={deck.id}>
                                <Item
                                    type="button"
                                    $active={deck.id === selectedId}
                                    onClick={() => onSelect(deck)}
                                >
                                    {deck.kind === 'starter' ? (
                                        <StarterDeckName
                                            id={deck.id}
                                            name={deck.name}
                                            format={deck.format}
                                        />
                                    ) : (
                                        <DeckNameWithFormat
                                            name={deck.name}
                                            format={deck.format}
                                        />
                                    )}
                                </Item>
                            </li>
                        ))}
                    </List>
                )}
                <Actions>
                    <CloseButton type="button" onClick={onClose}>
                        {mt.cancel}
                    </CloseButton>
                </Actions>
            </Card>
        </Backdrop>
    );
}

const niceScrollbar = css`
    scrollbar-width: thin;
    scrollbar-color: rgba(212, 184, 134, 0.5) rgba(255, 255, 255, 0.04);
`;

const Backdrop = styled.div`
    position: fixed;
    inset: 0;
    z-index: 50;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 24px;
    background: rgba(0, 0, 0, 0.62);
`;

const Card = styled.div`
    width: min(460px, 100%);
    max-height: min(92vh, 860px);
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 18px 16px;
    border: 1px solid rgba(232, 230, 225, 0.28);
    background: rgba(12, 12, 14, 0.96);
    box-shadow: 0 18px 40px rgba(0, 0, 0, 0.45);
`;

const Title = styled.h3`
    margin: 0;
    font-family: 'DecipherTitle';
    font-weight: 100;
    font-variant: small-caps;
    font-size: 1.15rem;
    letter-spacing: 0.04em;
    text-align: center;
`;

const Tabs = styled.div`
    display: flex;
    gap: 8px;
`;

const Tab = styled.button<{ $active?: boolean }>`
    appearance: none;
    flex: 1;
    padding: 8px 10px;
    border: 1px solid
        ${(p) =>
            p.$active
                ? 'rgba(226, 192, 68, 0.7)'
                : 'rgba(232, 230, 225, 0.22)'};
    background: ${(p) =>
        p.$active ? 'rgba(226, 192, 68, 0.14)' : 'rgba(0, 0, 0, 0.35)'};
    color: ${(p) => (p.$active ? '#e2c044' : '#e8e6e1')};
    font: inherit;
    font-size: 0.9rem;
    cursor: pointer;
`;

const List = styled.ul`
    list-style: none;
    margin: 0;
    padding: 0;
    overflow: auto;
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-height: 0;
    ${niceScrollbar}
`;

const Item = styled.button<{ $active?: boolean }>`
    appearance: none;
    width: 100%;
    box-sizing: border-box;
    display: flex;
    align-items: center;
    padding: 8px 12px;
    border: 1px solid
        ${(p) =>
            p.$active
                ? 'rgba(226, 192, 68, 0.7)'
                : 'rgba(232, 230, 225, 0.18)'};
    background: ${(p) =>
        p.$active ? 'rgba(226, 192, 68, 0.12)' : 'rgba(0, 0, 0, 0.35)'};
    color: #e8e6e1;
    font: inherit;
    font-size: 0.95rem;
    text-align: left;
    cursor: pointer;
    overflow: hidden;

    &:hover {
        border-color: rgba(226, 192, 68, 0.55);
    }
`;

const Hint = styled.p`
    margin: 0;
    font-size: 0.9rem;
    line-height: 1.45;
    color: rgba(232, 230, 225, 0.78);
    text-align: center;
`;

const LoginButton = styled.button`
    appearance: none;
    margin-block-start: 10px;
    padding: 8px 14px;
    border: 1px solid rgba(232, 230, 225, 0.28);
    background: rgba(0, 0, 0, 0.5);
    color: inherit;
    font: inherit;
    cursor: pointer;
`;

const Actions = styled.div`
    display: flex;
    flex-direction: column;
    gap: 10px;
`;

const CloseButton = styled.button`
    appearance: none;
    border: 1px solid rgba(232, 230, 225, 0.28);
    background: rgba(0, 0, 0, 0.5);
    color: inherit;
    font: inherit;
    font-size: 1.05rem;
    padding: 12px 18px;
    cursor: pointer;
`;
