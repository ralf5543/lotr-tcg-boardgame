import styled, { createGlobalStyle } from 'styled-components';

export const GalleryFonts = createGlobalStyle`
    @font-face {
        font-family: 'GalleryRegular';
        src: url('/fonts/LOTR_TCG-Regular.ttf') format('truetype');
        font-display: swap;
    }
    @font-face {
        font-family: 'GalleryBold';
        src: url('/fonts/LOTR_TCG-Bold.ttf') format('truetype');
        font-display: swap;
    }
    @font-face {
        font-family: 'GalleryItalic';
        src: url('/fonts/LOTR_TCG-Italic.ttf') format('truetype');
        font-display: swap;
    }
    @font-face {
        font-family: 'GalleryBoldItalic';
        src: url('/fonts/LOTR_TCG-BoldItalic.ttf') format('truetype');
        font-display: swap;
    }
    @font-face {
        font-family: 'GalleryLore';
        src: url('/fonts/LOTR_TCG-Lore.ttf') format('truetype');
        font-display: swap;
    }
    @font-face {
        font-family: 'GalleryTitle';
        src: url('/fonts/LOTR_TCG_Title.ttf') format('truetype');
        font-display: swap;
    }
    @font-face {
        font-family: 'GalleryPromo';
        src: url('/fonts/LOTR_TCG_Promo.ttf') format('truetype');
        font-display: swap;
    }
    @font-face {
        font-family: 'GalleryIcons';
        src: url('/fonts/LOTR_TCG_Icons-Bold.ttf') format('truetype');
        font-display: swap;
    }
    @font-face {
        font-family: 'GallerySymbols';
        src: url('/fonts/LOTRSymbols.ttf') format('truetype');
        font-display: swap;
    }
    @font-face {
        font-family: 'GallerySpace';
        src: url('/fonts/LOTR_TCG-Space-Regular.ttf') format('truetype');
        font-display: swap;
    }
    @font-face {
        font-family: 'GallerySpaceBold';
        src: url('/fonts/LOTR_TCG-Space-Bold.ttf') format('truetype');
        font-display: swap;
    }
    @font-face {
        font-family: 'GallerySpaceItalic';
        src: url('/fonts/LOTR_TCG-Space-Italic.ttf') format('truetype');
        font-display: swap;
    }
`;

export const Page = styled.div`
    min-height: 100vh;
    background: #0f0f14;
    color: #f3ead2;
    padding: 24px 28px 48px;
    font-family:
        system-ui,
        -apple-system,
        'Segoe UI',
        sans-serif;
`;

export const Top = styled.header`
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px 24px;
    margin-bottom: 20px;
`;

export const Title = styled.h1`
    margin: 0;
    font-family: 'DecipherTitle', Georgia, serif;
    font-size: 28px;
    font-weight: 400;
    letter-spacing: 0.04em;
`;

export const Back = styled.a`
    color: #e2c044;
    text-decoration: none;
    font-size: 15px;

    &:hover {
        text-decoration: underline;
    }
`;

export const Toolbar = styled.div`
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-bottom: 22px;
`;

export const Chip = styled.button<{ $on?: boolean }>`
    border: 1px solid ${({ $on }) => ($on ? '#e2c044' : '#3a3a48')};
    background: ${({ $on }) => ($on ? '#2a2414' : '#17171f')};
    color: ${({ $on }) => ($on ? '#e2c044' : '#d8d0c0')};
    border-radius: 999px;
    padding: 6px 12px;
    font-size: 13px;
    font-family: inherit;
    cursor: pointer;
`;

export const FontBlock = styled.section`
    margin-bottom: 28px;
    padding: 16px 16px 12px;
    background: #16161e;
    border: 1px solid #2a2a36;
    border-radius: 10px;
`;

export const FontHead = styled.div`
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 8px 14px;
    margin-bottom: 12px;
`;

export const FontName = styled.h2`
    margin: 0;
    font-family: 'DecipherTitle', Georgia, serif;
    font-size: 20px;
    font-weight: 400;
`;

export const FontMeta = styled.span`
    color: #9a917f;
    font-size: 13px;
`;

export const Sample = styled.p<{ $family: string }>`
    margin: 0 0 14px;
    font-family: ${({ $family }) => `'${$family}'`}, serif;
    font-size: 28px;
    line-height: 1.35;
    word-break: break-all;
`;

export const Grid = styled.div`
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(72px, 1fr));
    gap: 8px;
`;

export const Cell = styled.button`
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 4px;
    min-height: 78px;
    padding: 8px 4px 6px;
    background: #0f0f14;
    border: 1px solid #2c2c38;
    border-radius: 8px;
    color: #f7f1de;
    cursor: pointer;

    &:hover {
        border-color: #e2c044;
    }
`;

export const Glyph = styled.span<{ $family: string }>`
    font-family: ${({ $family }) => `'${$family}'`}, serif;
    font-size: 32px;
    line-height: 1;
    min-height: 36px;
    display: flex;
    align-items: center;
    justify-content: center;
`;

export const Code = styled.span`
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 10px;
    color: #8d8678;
`;

export const Hint = styled.span`
    font-size: 11px;
    color: #c4b48a;
    text-align: center;
    line-height: 1.2;
    min-height: 13px;
`;

export const Status = styled.p`
    color: #9a917f;
`;
