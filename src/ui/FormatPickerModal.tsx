import styled, { css } from 'styled-components';
import {
    GAME_FORMATS,
    type GameFormatId,
} from '../decks/formatRules';
import { useUiMessages } from '../i18n/ui/useUiMessages';
import { FormatMark } from './FormatMark';

export function FormatPickerModal({
    open,
    selected,
    onSelect,
    onClose,
}: {
    open: boolean;
    selected: GameFormatId;
    onSelect: (format: GameFormatId) => void;
    onClose: () => void;
}) {
    const { welcome, match: mt } = useUiMessages();
    if (!open) return null;

    return (
        <Backdrop role="presentation" onClick={onClose}>
            <Card
                role="dialog"
                aria-modal="true"
                aria-label={welcome.formatModalTitle}
                onClick={(event) => event.stopPropagation()}
            >
                <Title>{welcome.formatModalTitle}</Title>
                <List>
                    {GAME_FORMATS.map((format) => (
                        <li key={format.id}>
                            <Item
                                type="button"
                                $active={format.id === selected}
                                onClick={() => onSelect(format.id)}
                            >
                                <FormatMark format={format.id} />
                                <span>{format.label}</span>
                            </Item>
                        </li>
                    ))}
                </List>
                <CloseButton type="button" onClick={onClose}>
                    {mt.cancel}
                </CloseButton>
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
    width: min(420px, 100%);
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
    gap: 10px;
    padding: 10px 12px;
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

    &:hover {
        border-color: rgba(226, 192, 68, 0.55);
    }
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
