import styled, { css, keyframes } from 'styled-components';

export const slideDown = keyframes`
    from { transform: translate(-50%, -20px); opacity: 0; }
    to { transform: translate(-50%, 0); opacity: 1; }
`;

export const slideInRight = keyframes`
    from { transform: translateX(120%); opacity: 0; }
    to { transform: translateX(0); opacity: 1; }
`;

export const ControlsContainer = styled.div`
    position: absolute;
    top: 15px;
    left: 50%;
    transform: translateX(-50%);
    z-index: 1000;
    pointer-events: auto;
    animation: ${slideDown} 0.3s ease-out;
`;

export const PhaseBanner = styled.div`
    background: rgba(13, 14, 18, 0.92);
    border: 1px solid #c1a054;
    border-radius: 12px;
    padding: 8px 16px;
    display: flex;
    align-items: center;
    gap: 20px;
    box-shadow: 4px 8px 24px rgba(0, 0, 0, 0.6);
    backdrop-filter: blur(8px);
    font-size: 18px;
`;

export const InfoGroup = styled.div`
    display: flex;
    align-items: center;
    gap: 10px;
    border-right: 1px solid rgba(193, 160, 84, 0.3);
    padding-right: 15px;
`;

export const PhaseBadge = styled.span`
    background: rgba(193, 160, 84, 0.15);
    color: #c1a054;
    border: 1px solid rgba(193, 160, 84, 0.4);
    padding: 4px 10px;
    border-radius: 6px;
    font-weight: 700;
`;

export const PlayerBadge = styled.span<{ $isCurrentPlayer: boolean }>`
    color: ${(props) => (props.$isCurrentPlayer ? '#4ade80' : '#cbd5e1')};
    strong {
        font-family: DecipherTitle, serif;
        font-weight: 100;
        color: #fff;
        font-size: 20px;
    }
`;

export const MessageText = styled.div`
    color: #f8fafc;
    font-family: 'DecipherTitle';
    font-weight: 100;
    display: flex;
    align-items: center;
    gap: 8px;

    .icon {
        color: #c1a054;
    }
`;

export const ActionGroup = styled.div`
    display: flex;
    align-items: center;
    gap: 8px;
    border-left: 1px solid rgba(193, 160, 84, 0.3);
    padding-left: 15px;
`;

/**
 * Toaster / bandeau :
 * - `primary` (défaut) : valider, activer, enchaîner — or plein
 * - `choice` : options équivalentes (ni valider ni refuser) — or en contour
 * - `secondary` : passer, annuler, décliner — rouge
 */
export const ActionButton = styled.button<{
    $variant?: 'primary' | 'choice' | 'secondary';
}>`
    background: ${(props) =>
        props.$variant === 'secondary'
            ? 'rgba(239, 68, 68, 0.18)'
            : props.$variant === 'choice'
              ? 'rgba(193, 160, 84, 0.22)'
              : 'linear-gradient(180deg, #c1a054 0%, #9a7b32 100%)'};
    color: ${(props) =>
        props.$variant === 'secondary'
            ? '#fca5a5'
            : props.$variant === 'choice'
              ? '#e8d5a3'
              : '#0d0e12'};
    border: 1px solid
        ${(props) =>
            props.$variant === 'secondary'
                ? '#ef4444'
                : props.$variant === 'choice'
                  ? '#c1a054'
                  : '#e2c044'};
    padding: 6px 14px;
    border-radius: 6px;
    font-size: 12px;
    font-weight: 700;
    cursor: pointer;
    transition:
        transform 0.15s ease,
        filter 0.15s ease,
        box-shadow 0.15s ease,
        background 0.15s ease,
        border-color 0.15s ease;

    &:hover {
        transform: translateY(-1px);
        filter: brightness(1.08);
        ${(props) =>
            props.$variant === 'secondary'
                ? css`
                      box-shadow: 2px 4px 12px rgba(239, 68, 68, 0.28);
                  `
                : props.$variant === 'choice'
                  ? css`
                        background: rgba(193, 160, 84, 0.34);
                        border-color: #e2c044;
                        box-shadow: 2px 4px 12px rgba(193, 160, 84, 0.3);
                    `
                  : css`
                        box-shadow: 2px 4px 12px rgba(193, 160, 84, 0.3);
                    `}
    }

    &:active {
        transform: translateY(0);
    }
`;

export const ToastWidget = styled.div`
    position: fixed;
    bottom: 25px;
    /* À droite de la zone de jeu, hors colonne sites (~340px). */
    right: 60px;
    width: 320px;
    background: rgba(15, 23, 42, 0.95);
    border: 1px solid #c1a054;
    border-right: 4px solid #e2c044;
    border-radius: 8px;
    padding: 12px 16px;
    box-shadow: 5px 10px 30px rgba(0, 0, 0, 0.7);
    z-index: 9999;
    cursor: pointer;
    backdrop-filter: blur(6px);
    animation: ${slideInRight} 0.35s cubic-bezier(0.16, 1, 0.3, 1);

    &:hover {
        border-color: #e2c044;
    }
`;

export const ToastHeader = styled.div`
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 10px;
    font-weight: 800;
    color: #c1a054;
    letter-spacing: 1px;
    margin-bottom: 6px;
`;

export const CloseHint = styled.span`
    color: #64748b;
    font-weight: 400;
    font-size: 10px;
`;

/** Corps toaster. Noms joueurs = span.toaster-player-name (à styler ici). */
export const ToastBody = styled.div`
    color: #f1f5f9;
    font-size: 13px;
    font-weight: 600;
    line-height: 1.4;

    .toaster-player-name {
        font-family: 'DecipherTitle', Georgia, serif;
    }
`;