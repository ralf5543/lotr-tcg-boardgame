import React, { useEffect, useId, useRef, useState } from 'react';
import styled, { css } from 'styled-components';

export type CustomSelectOption<T extends string = string> = {
    value: T;
    label: React.ReactNode;
};

export type CustomSelectVariant = 'options' | 'deck' | 'welcome';

export interface CustomSelectProps<T extends string = string> {
    id?: string;
    value: T;
    options: ReadonlyArray<CustomSelectOption<T>>;
    onChange: (value: T) => void;
    /** Libellé affiché sur le déclencheur (sinon label de l’option active). */
    displayLabel?: React.ReactNode;
    'aria-label'?: string;
    disabled?: boolean;
    variant?: CustomSelectVariant;
    /** Coordination multi-menus (un seul ouvert). */
    openKey?: string;
    openSelectKey?: string | null;
    onOpenChange?: (key: string | null) => void;
}

export function CustomSelect<T extends string>({
    id,
    value,
    options,
    onChange,
    displayLabel,
    'aria-label': ariaLabel,
    disabled = false,
    variant = 'options',
    openKey,
    openSelectKey,
    onOpenChange,
}: CustomSelectProps<T>) {
    const listId = useId();
    const wrapRef = useRef<HTMLDivElement>(null);
    const [localOpen, setLocalOpen] = useState(false);

    const coordinated = openKey != null && onOpenChange != null;
    const open = coordinated ? openSelectKey === openKey : localOpen;

    const close = () => {
        if (coordinated) onOpenChange?.(null);
        else setLocalOpen(false);
    };

    const toggle = () => {
        if (coordinated && openKey) {
            onOpenChange?.(open ? null : openKey);
        } else {
            setLocalOpen((v) => !v);
        }
    };

    useEffect(() => {
        if (!open) return;
        const onPointerDown = (event: MouseEvent) => {
            if (!wrapRef.current?.contains(event.target as Node)) {
                if (coordinated) onOpenChange?.(null);
                else setLocalOpen(false);
            }
        };
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key !== 'Escape') return;
            event.preventDefault();
            event.stopPropagation();
            if (coordinated) onOpenChange?.(null);
            else setLocalOpen(false);
        };
        document.addEventListener('mousedown', onPointerDown);
        window.addEventListener('keydown', onKeyDown, true);
        return () => {
            document.removeEventListener('mousedown', onPointerDown);
            window.removeEventListener('keydown', onKeyDown, true);
        };
    }, [open, coordinated, onOpenChange]);

    const selected = options.find((o) => o.value === value);
    const triggerLabel = displayLabel ?? selected?.label ?? '';

    return (
        <Wrap ref={wrapRef} $variant={variant}>
            <Trigger
                id={id}
                type="button"
                $open={open}
                $variant={variant}
                aria-label={ariaLabel}
                aria-haspopup="listbox"
                aria-expanded={open}
                aria-controls={listId}
                disabled={disabled}
                onClick={toggle}
            >
                <Value>{triggerLabel}</Value>
                <Chevron $open={open} aria-hidden />
            </Trigger>
            {open && (
                <Menu id={listId} role="listbox" $variant={variant}>
                    {options.map((option) => {
                        const active = option.value === value;
                        return (
                            <li key={option.value} role="none">
                                <OptionBtn
                                    type="button"
                                    role="option"
                                    aria-selected={active}
                                    $active={active}
                                    $variant={variant}
                                    onClick={() => {
                                        onChange(option.value);
                                        close();
                                    }}
                                >
                                    {option.label}
                                </OptionBtn>
                            </li>
                        );
                    })}
                </Menu>
            )}
        </Wrap>
    );
}

const scrollbar = css`
    scrollbar-width: thin;
    scrollbar-color: rgba(226, 192, 68, 0.5) transparent;

    &::-webkit-scrollbar {
        width: 6px;
    }

    &::-webkit-scrollbar-track {
        background: transparent;
    }

    &::-webkit-scrollbar-thumb {
        background: rgba(226, 192, 68, 0.5);
        border-radius: 4px;
    }
`;

const Wrap = styled.div<{ $variant: CustomSelectVariant }>`
    position: relative;
    ${(p) =>
        p.$variant === 'options'
            ? css`
                  width: 100%;
                  max-width: 280px;
              `
            : p.$variant === 'deck'
              ? css`
                    flex: 1;
                    min-width: 0;
                `
              : css`
                    width: 100%;
                `}
`;

const Trigger = styled.button<{
    $open?: boolean;
    $variant: CustomSelectVariant;
}>`
    appearance: none;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    width: 100%;
    box-sizing: border-box;
    text-align: left;
    cursor: pointer;
    transition:
        border-color 0.15s ease,
        background 0.15s ease;

    ${(p) =>
        p.$variant === 'options'
            ? css`
                  padding: 9px 12px;
                  border-radius: 8px;
                  border: 1px solid
                      ${p.$open ? 'rgba(226, 192, 68, 0.65)' : '#444'};
                  background: #21262d;
                  color: #fff;
                  font: inherit;
                  font-size: 14px;
              `
            : p.$variant === 'deck'
              ? css`
                    padding: 10px;
                    border-radius: 3px;
                    border: 1px solid
                        ${p.$open
                            ? 'rgba(226, 192, 68, 0.65)'
                            : 'rgba(212, 184, 134, 0.3)'};
                    background: #1a1d24;
                    color: #f3ead7;
                    font: inherit;
                    font-size: 1.2rem;
                `
              : css`
                    padding: 12px 14px;
                    border: 1px solid
                        ${p.$open
                            ? 'rgba(226, 192, 68, 0.65)'
                            : 'rgba(232, 230, 225, 0.28)'};
                    background: rgba(0, 0, 0, 0.45);
                    color: #e8e6e1;
                    font-size: 1rem;
                    font-family: Arial, Helvetica, sans-serif;
                `}

    &:hover:not(:disabled),
    &:focus {
        border-color: rgba(226, 192, 68, 0.65);
        outline: none;
    }

    &:disabled {
        opacity: 0.55;
        cursor: default;
    }
`;

const Value = styled.span`
    display: inline-flex;
    align-items: center;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
`;

const Chevron = styled.span<{ $open?: boolean }>`
    flex-shrink: 0;
    width: 12px;
    height: 8px;
    background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8' viewBox='0 0 12 8'%3E%3Cpath fill='%23ffffff' d='M1 1l5 5 5-5'/%3E%3C/svg%3E")
        center / contain no-repeat;
    transform: rotate(${(p) => (p.$open ? '180deg' : '0deg')});
    transition: transform 0.15s ease;
    opacity: 0.85;
`;

const Menu = styled.ul<{ $variant: CustomSelectVariant }>`
    position: absolute;
    z-index: 40;
    top: calc(100% + 6px);
    left: 0;
    right: 0;
    margin: 0;
    padding: 6px;
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: 4px;
    max-height: 240px;
    overflow-y: auto;
    box-shadow: 0 12px 28px rgba(0, 0, 0, 0.45);
    animation: customSelectIn 0.14s ease-out;
    ${scrollbar}

    @keyframes customSelectIn {
        from {
            opacity: 0;
            transform: translateY(-4px);
        }
        to {
            opacity: 1;
            transform: translateY(0);
        }
    }

    ${(p) =>
        p.$variant === 'options'
            ? css`
                  border-radius: 8px;
                  border: 1px solid rgba(226, 192, 68, 0.35);
                  background: rgba(26, 29, 36, 0.98);
              `
            : p.$variant === 'deck'
              ? css`
                    border-radius: 3px;
                    border: 1px solid rgba(212, 184, 134, 0.4);
                    background: rgba(15, 17, 22, 0.98);
                `
              : css`
                    border-radius: 0;
                    border: 1px solid rgba(226, 192, 68, 0.35);
                    background: rgba(12, 12, 14, 0.98);
                `}
`;

const OptionBtn = styled.button<{
    $active?: boolean;
    $variant: CustomSelectVariant;
}>`
    appearance: none;
    display: flex;
    align-items: center;
    width: 100%;
    text-align: left;
    cursor: pointer;
    transition:
        background 0.12s ease,
        border-color 0.12s ease,
        color 0.12s ease;

    ${(p) =>
        p.$variant === 'options'
            ? css`
                  padding: 8px 10px;
                  border-radius: 6px;
                  border: 1px solid
                      ${p.$active
                          ? 'rgba(226, 192, 68, 0.7)'
                          : 'transparent'};
                  background: ${p.$active
                      ? 'rgba(226, 192, 68, 0.14)'
                      : 'transparent'};
                  color: ${p.$active
                      ? '#e2c044'
                      : 'rgba(255, 255, 255, 0.9)'};
                  font: inherit;
                  font-size: 14px;
                  font-weight: ${p.$active ? 700 : 500};
              `
            : p.$variant === 'deck'
              ? css`
                    padding: 8px 10px;
                    border-radius: 2px;
                    border: 1px solid
                        ${p.$active
                            ? 'rgba(226, 192, 68, 0.7)'
                            : 'transparent'};
                    background: ${p.$active
                        ? 'rgba(226, 192, 68, 0.16)'
                        : 'transparent'};
                    color: ${p.$active ? '#e2c044' : '#f3ead7'};
                    font: inherit;
                    font-size: 1.15rem;
                    font-weight: ${p.$active ? 700 : 500};
                `
              : css`
                    padding: 10px 12px;
                    border: 1px solid
                        ${p.$active
                            ? 'rgba(226, 192, 68, 0.7)'
                            : 'rgba(232, 230, 225, 0.18)'};
                    background: ${p.$active
                        ? 'rgba(226, 192, 68, 0.12)'
                        : 'rgba(0, 0, 0, 0.35)'};
                    color: #e8e6e1;
                    font: inherit;
                    font-size: 0.95rem;
                `}

    &:hover {
        border-color: rgba(226, 192, 68, 0.55);
        background: ${(p) =>
            p.$active
                ? 'rgba(226, 192, 68, 0.18)'
                : 'rgba(255, 255, 255, 0.06)'};
        color: #fff;
    }
`;
