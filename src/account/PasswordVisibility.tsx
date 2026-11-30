import React from 'react';
import styled from 'styled-components';

export const PasswordWrap = styled.div`
    position: relative;
    width: 100%;
`;

export const EyeButton = styled.button`
    appearance: none;
    position: absolute;
    top: 50%;
    right: 8px;
    transform: translateY(-50%);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 36px;
    height: 36px;
    margin: 0;
    padding: 0;
    border: none;
    border-radius: 4px;
    background: transparent;
    color: rgba(232, 230, 225, 0.7);
    cursor: pointer;

    &:hover:not(:disabled),
    &:focus-visible:not(:disabled) {
        color: #e8e6e1;
        background: rgba(255, 255, 255, 0.06);
        outline: none;
    }

    &:disabled {
        opacity: 0.45;
        cursor: default;
    }

    svg {
        width: 20px;
        height: 20px;
        display: block;
    }
`;

export function EyeIcon({ open }: { open: boolean }) {
    if (open) {
        return (
            <svg
                viewBox="0 0 24 24"
                aria-hidden
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
            >
                <path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12Z" />
                <circle cx="12" cy="12" r="2.75" />
            </svg>
        );
    }
    return (
        <svg
            viewBox="0 0 24 24"
            aria-hidden
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
        >
            <path d="M3 3l18 18" />
            <path d="M10.6 10.65a2.75 2.75 0 0 0 3.7 3.7" />
            <path d="M9.4 5.5A10.4 10.4 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16.7 16.7 0 0 1-2.2 2.85" />
            <path d="M6.6 6.7A16.3 16.3 0 0 0 2.5 12S6 18.5 12 18.5c1.4 0 2.7-.3 3.85-.8" />
        </svg>
    );
}

type PasswordEyeToggleProps = {
    open: boolean;
    disabled?: boolean;
    showLabel: string;
    hideLabel: string;
    onToggle: () => void;
};

export const PasswordEyeToggle: React.FC<PasswordEyeToggleProps> = ({
    open,
    disabled,
    showLabel,
    hideLabel,
    onToggle,
}) => (
    <EyeButton
        type="button"
        disabled={disabled}
        aria-label={open ? hideLabel : showLabel}
        aria-pressed={open}
        onClick={onToggle}
    >
        <EyeIcon open={open} />
    </EyeButton>
);
