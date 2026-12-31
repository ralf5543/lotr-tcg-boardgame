import styled, { css, keyframes } from 'styled-components';

/** Barres de défilement discrètes (Firefox + Chromium). */
const niceScrollbar = css`
    scrollbar-width: thin;
    scrollbar-color: rgba(212, 184, 134, 0.5) rgba(255, 255, 255, 0.04);
    scrollbar-gutter: stable;

    &::-webkit-scrollbar {
        width: 9px;
        height: 9px;
    }

    &::-webkit-scrollbar-track {
        background: rgba(255, 255, 255, 0.04);
        border-radius: 999px;
        margin-block: 4px;
    }

    &::-webkit-scrollbar-thumb {
        background: linear-gradient(
            180deg,
            rgba(226, 192, 68, 0.65),
            rgba(212, 184, 134, 0.4)
        );
        border-radius: 999px;
        border: 2px solid transparent;
        background-clip: padding-box;
    }

    &::-webkit-scrollbar-thumb:hover {
        background: rgba(226, 192, 68, 0.85);
        border: 2px solid transparent;
        background-clip: padding-box;
    }

    &::-webkit-scrollbar-corner {
        background: transparent;
    }
`;

/** Ratio du PNG `background_home.png` (2048×768). */
const BG_ASPECT = '2048 / 768';

/** Accueil plein viewport — pas de ScaledView 1920×1080. */
export const Root = styled.div`
    position: relative;
    width: 100%;
    height: 100%;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: flex-end;
    background-image: url('interface/home_composition/background_home.png');
    background-size: auto 100%;
    background-position: center;
    background-repeat: no-repeat;
    color: #e8e6e1;
`;


export const AccountBanner = styled.div`
    position: absolute;
    top: 18px;
    right: 18px;
    z-index: 1;
    display: inline-flex;
    align-items: center;
    gap: 10px;
    padding: 8px 14px;
    border: 1px solid rgba(232, 230, 225, 0.22);
    border-radius: 999px;
    background: rgba(0, 0, 0, 0.45);
    backdrop-filter: blur(4px);
    box-shadow: 0 8px 22px rgba(0, 0, 0, 0.24);
    max-width: min(92vw, 560px);
    padding-inline-end: 25px;
`;

export const AccountBannerAvatar = styled.img`
    width: 34px;
    height: 34px;
    border-radius: 50%;
    object-fit: cover;
    border: 1px solid rgba(226, 192, 68, 0.45);
    background: rgba(0, 0, 0, 0.35);
    flex: 0 0 auto;
`;

export const AccountBannerText = styled.p`
    margin: 0;
    font-size: 1rem;
    line-height: 1.25;
    color: rgba(232, 230, 225, 0.92);
    overflow: hidden;
    text-overflow: ellipsis;
    font-family: 'DecipherRegular', Georgia, serif;
    min-width: 0;
`;

export const AccountBannerTextContainer = styled.div`
    display: flex;
    flex-direction: column;
    gap: 4px;
`;

export const AccountBannerName = styled.span`
    font-family: 'DecipherTitle', Georgia, serif;
`;

export const AccountBannerDeck = styled.p`
    color: rgba(226, 192, 68, 0.92);
    font-size: 12px;
`;

export const AccountBannerDeckName = styled.span`
    font-family: 'DecipherTitle', Georgia, serif;
    display: inline-flex;
    align-items: center;
    max-width: 100%;
    min-width: 0;
    vertical-align: middle;
`;

/**
 * Cadre = zone réellement peinte par le fond (`auto 100%` + centré).
 * Les calques décoratifs (feuillage…) s’ancrent ici en % — ils suivent
 * le recadrage quand le viewport est plus étroit que l’image.
 */
export const Scene = styled.div`
    position: absolute;
    inset-block: 0;
    inset-inline-start: 50%;
    transform: translateX(-50%);
    height: 100%;
    aspect-ratio: ${BG_ASPECT};
    pointer-events: none;

    &::before {
        content: '';
        position: absolute;
        z-index: 1;
        inset: 0;
        background:
            /* Fondu latéral gauche et droit */
            linear-gradient(
                to right,
                #000 0%,
                rgba(0, 0, 0, 0.9) 7%,
                rgba(0, 0, 0, 0.75) 13%,
                rgba(0, 0, 0, 0.55) 16.67%,
                transparent 21%,
                transparent 79%,
                rgba(0, 0, 0, 0.55) 83.33%,
                rgba(0, 0, 0, 0.75) 87%,
                rgba(0, 0, 0, 0.9) 93%,
                #000 100%
            ),
            /* Léger assombrissement vertical */
            linear-gradient(
                to bottom,
                rgba(0, 0, 0, 0.5) 0%,
                transparent 12%,
                transparent 88%,
                rgba(0, 0, 0, 0.5) 100%
            );
    }
`;

/**
 * Vent léger : pivot centre-bas → le pied bouge à peine,
 * rotation + skewX s’amplifient vers les bords / le haut du PNG.
 */
const foliageSway = keyframes`
    0% {
        transform: rotate(0deg) skewX(0deg);
    }
    18% {
        transform: rotate(0.75deg) skewX(1.25deg);
    }
    42% {
        transform: rotate(-0.45deg) skewX(-0.75deg);
    }
    63% {
        transform: rotate(0.6deg) skewX(1.05deg);
    }
    82% {
        transform: rotate(-0.28deg) skewX(-0.55deg);
    }
    100% {
        transform: rotate(0deg) skewX(0deg);
    }
`;

export const Foliage = styled.div`
    position: absolute;
    top: -2%;
    left: 0%;
    width: 40%;
    aspect-ratio: 2048 / 1091;
    background-image: url(interface/home_composition/foliage.png);
    background-size: 100% 100%;
    background-position: center center;
    background-repeat: no-repeat;
    transform-origin: 50% 100%;
    will-change: transform;
    animation: ${foliageSway} 9.5s ease-in-out infinite;

    @media (prefers-reduced-motion: reduce) {
        animation: none;
    }
`;
export const TitleLogo = styled.h1`
    position: absolute;
    inset-inline-start: 50%;
    transform: translateX(-50%);
    inset-block-start: 75px;
    width: 340px;
    margin-block-end: 70px;

    img {
        width: 100%;
        transform: translateX(7px);
        filter: drop-shadow(2px 4px 6px black);
    }

    span {
        font-family: "Barlow Condensed", sans-serif;
        text-transform: uppercase;
        text-align: center;
        display: block;
        font-size: 40px;
        margin-block-start: -10px;
        -webkit-text-stroke: 0.1px black;
        color: #ffdf60;
        filter: drop-shadow(2px 4px 6px black);
    }

    &::before {
        content: '';
        position: absolute;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        background-image: url(interface/home_composition/the_one_ring.png);
        background-repeat: no-repeat;
        background-size: 100%;
        width: 100%;
        aspect-ratio: 1057/992;
        opacity: 0.3;
        filter: drop-shadow(9px -3px 34px orange);
    }
`;

/**
 * Bannière = calques empilés (un seul PNG ne peut pas cumuler deux cinématiques
 * indépendantes ni un scale « plus fort en bas ») :
 * - haut 10 % figé
 * - balancier (rotate/skew) sur le tissu
 * - bandes internes : scaleX croissant vers le bas, rythme désynchronisé
 */
const bannerSway = keyframes`
    0% {
        transform: rotate(0deg) skewX(0deg) skewY(0deg);
    }
    20% {
        transform: rotate(3.4deg) skewX(2.4deg) skewY(0.45deg);
    }
    45% {
        transform: rotate(-2.4deg) skewX(-1.8deg) skewY(-0.35deg);
    }
    68% {
        transform: rotate(2.8deg) skewX(2.1deg) skewY(0.4deg);
    }
    86% {
        transform: rotate(-1.3deg) skewX(-1.05deg) skewY(-0.22deg);
    }
    100% {
        transform: rotate(0deg) skewX(0deg) skewY(0deg);
    }
`;

const bannerBillowSoft = keyframes`
    0%,
    100% {
        transform: scaleX(1);
    }
    35% {
        transform: scaleX(1.04);
    }
    70% {
        transform: scaleX(0.97);
    }
`;

const bannerBillowMid = keyframes`
    0%,
    100% {
        transform: scaleX(1);
    }
    30% {
        transform: scaleX(1.1);
    }
    65% {
        transform: scaleX(0.92);
    }
`;

const bannerBillowHard = keyframes`
    0%,
    100% {
        transform: scaleX(1);
    }
    28% {
        transform: scaleX(1.22);
    }
    62% {
        transform: scaleX(0.84);
    }
`;

const bannerFace = `
    position: absolute;
    inset: 0;
    background-image: url(interface/home_composition/banner_gondor.png);
    background-size: auto 100%;
    background-position: center center;
    background-repeat: no-repeat;
`;

export const Banner = styled.div`
    position: absolute;
    top: 41%;
    left: 25.65%;
    width: 8%;
    aspect-ratio: 327 / 542;
    pointer-events: none;

    /* Attache / haut — jamais animé */
    &::before {
        content: '';
        ${bannerFace}
        clip-path: inset(0 0 89% 0);
        z-index: 1;
    }
`;

/** Tissu entier : balancier (indépendant du scale des bandes). */
export const BannerSwing = styled.div`
    position: absolute;
    inset: 0;
    transform-origin: 50% 10%;
    will-change: transform;
    animation: ${bannerSway} 11s ease-in-out infinite;

    @media (prefers-reduced-motion: reduce) {
        animation: none;
    }
`;

type BannerStripTone = 'soft' | 'mid' | 'hard';

const stripTone: Record<
    BannerStripTone,
    { clip: string; anim: ReturnType<typeof keyframes>; duration: string }
> = {
    soft: {
        clip: 'inset(9% 0 50% 0)',
        anim: bannerBillowSoft,
        duration: '7.2s',
    },
    mid: {
        clip: 'inset(46% 0 20% 0)',
        anim: bannerBillowMid,
        duration: '8.4s',
    },
    hard: {
        clip: 'inset(76% 0 0 0)',
        anim: bannerBillowHard,
        duration: '6.5s',
    },
};

/** Bande de tissu : même PNG, scaleX plus marqué vers le bas. */
export const BannerStrip = styled.div<{ $tone: BannerStripTone }>`
    ${bannerFace}
    clip-path: ${(p) => stripTone[p.$tone].clip};
    transform-origin: 50% 10%;
    will-change: transform;
    animation: ${(p) => stripTone[p.$tone].anim}
        ${(p) => stripTone[p.$tone].duration} ease-in-out infinite;

    @media (prefers-reduced-motion: reduce) {
        animation: none;
    }
`;

/** Cadre de position (valeurs calées) — pas d’anim ici. */
export const EyeAura = styled.div`
    position: absolute;
    left: 71.5%;
    top: 25%;
    width: 8.5%;
    aspect-ratio: 1 / 1;
    z-index: 2;
    pointer-events: none;
`;

/**
 * Halo rouge — profil radial figé ; scaleX/Y + opacity.
 * Deux calques empilés, même anim, déphasés ; opacité ≈ ÷2 pour compenser.
 */
const eyeGlowWarp = keyframes`
    0%,
    100% {
        transform: scale(1, 1);
        opacity: 0.4;
    }
    22% {
        transform: scale(1.32, 0.82);
        opacity: 0.55;
    }
    48% {
        transform: scale(0.78, 1.28);
        opacity: 0.28;
    }
    71% {
        transform: scale(1.22, 1.08);
        opacity: 0.48;
    }
`;

export const EyeGlow = styled.div<{ $lag?: boolean }>`
    position: absolute;
    inset: 0;
    border-radius: 50%;
    mix-blend-mode: screen;
    filter: blur(10px);
    background: radial-gradient(
        circle,
        transparent 0%,
        transparent 25%,
        rgba(190, 45, 22, 0.35) 35%,
        rgba(200, 50, 25, 0.45) 50%,
        rgba(150, 25, 12, 0.18) 70%,
        rgba(90, 8, 4, 0.1) 85%,
        transparent 100%
    );
    will-change: transform, opacity;
    animation: ${eyeGlowWarp} 11s ease-in-out infinite;
    animation-delay: ${(p) => (p.$lag ? '-5.5s' : '0s')};

    @media (prefers-reduced-motion: reduce) {
        animation: none;
        opacity: 0.45;
    }
`;

/**
 * Petit halo jaune centré sur l’œil (~1,5× l’œil ≈ 30 % du cadre aura).
 * Seule l’opacité anime (0 → 50 %).
 */
const eyeSparkPulse = keyframes`
    0%,
    100% {
        opacity: 0;
    }
    40% {
        opacity: 0.5;
    }
    70% {
        opacity: 0.15;
    }
`;

export const EyeSpark = styled.div`
    position: absolute;
    left: 50%;
    top: 50%;
    width: 30%;
    aspect-ratio: 1;
    border-radius: 50%;
    transform: translate(-50%, -50%);
    mix-blend-mode: screen;
    filter: blur(6px);
    background: radial-gradient(
        circle,
        rgba(255, 210, 100, 0.9) 0%,
        rgba(255, 170, 50, 0.45) 45%,
        transparent 72%
    );
    will-change: opacity;
    animation: ${eyeSparkPulse} 8s ease-in-out infinite;

    @media (prefers-reduced-motion: reduce) {
        animation: none;
        opacity: 0.25;
    }
`;

export const Menu = styled.nav`
    position: relative;
    z-index: 1;
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 12px;
    min-width: min(320px, 86vw);
`;

export const MenuStack = styled.div`
    position: relative;
    z-index: 1;
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 16px;
    inset-block-end: 18vh;
`;

export const MenuButton = styled.button`
    appearance: none;
    border: 1px solid rgba(232, 230, 225, 0.28);
    background: rgba(0, 0, 0, 0.5);
    color: inherit;
    font: inherit;
    font-size: 1.05rem;
    letter-spacing: 0.02em;
    padding: 14px 22px;
    cursor: pointer;
    text-align: center;
    transition:
        background 0.15s ease,
        border-color 0.15s ease;

    &:hover:not(:disabled),
    &:focus-visible:not(:disabled) {
        background: rgba(0, 0, 0, 0.3);
        border-color: rgba(232, 230, 225, 0.55);
        outline: none;
    }

    &:disabled {
        opacity: 0.45;
        cursor: default;
    }
`;

export const FormatMenuLabel = styled.span`
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.45em;
`;

const panelChrome = `
    position: relative;
    z-index: 1;
    display: flex;
    flex-direction: column;
    gap: 14px;
    min-width: min(360px, 88vw);
    max-width: 420px;
    padding: 22px 20px;
    border: 1px solid rgba(232, 230, 225, 0.28);
    background: rgba(0, 0, 0, 0.62);
    margin-block-end: 18vh;
`;

/** Panneau fonctionnel Créer / Rejoindre — chrome provisoire. */
export const Panel = styled.div`
    ${panelChrome}
`;

export const PanelForm = styled.form`
    ${panelChrome}
`;

export const PanelTitle = styled.h2`
    margin: 0;
    letter-spacing: 0.04em;
    text-align: center;
    font-family: 'DecipherTitle';
    font-weight: 100;
    font-variant: small-caps;
    font-size: 22px;
`;

export const PanelHint = styled.p`
    margin: 0;
    font-size: 0.9rem;
    line-height: 1.4;
    color: rgba(232, 230, 225, 0.72);
    text-align: center;
    font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif;
`;

export const PreconSelected = styled.div`
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-width: 0;
    font-size: 0.9rem;
    line-height: 1.4;
    color: rgba(232, 230, 225, 0.72);
    font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif;
`;

export const CodeBox = styled.div`
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 1.35rem;
    letter-spacing: 0.12em;
    text-align: center;
    padding: 14px 12px;
    border: 1px solid rgba(226, 192, 68, 0.45);
    background: rgba(0, 0, 0, 0.45);
    color: #e2c044;
    user-select: all;
    word-break: break-all;
`;

export const Field = styled.label`
    display: flex;
    flex-direction: column;
    gap: 6px;
    font-size: 0.9rem;
    color: rgba(232, 230, 225, 0.85);
`;

const fieldControl = css`
    appearance: none;
    width: 100%;
    box-sizing: border-box;
    padding: 12px 14px;
    border: 1px solid rgba(232, 230, 225, 0.28);
    background: rgba(0, 0, 0, 0.45);
    color: #e8e6e1;
    font-size: 1rem;
    font-family: Arial, Helvetica, sans-serif;
    color-scheme: dark;

    &:focus {
        outline: none;
        border-color: rgba(226, 192, 68, 0.65);
        background: rgba(0, 0, 0, 0.45);
        color: #e8e6e1;
    }
`;

export const TextInput = styled.input<{ $mono?: boolean }>`
    ${fieldControl}
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    letter-spacing: ${(p) => (p.$mono ? '0.06em' : '0.02em')};

    &::placeholder {
        color: rgba(232, 230, 225, 0.35);
        letter-spacing: 0;
    }

    &:focus {
        outline: none;
        border-color: rgba(226, 192, 68, 0.65);
        background: rgba(0, 0, 0, 0.45);
        color: #e8e6e1;
    }

    &:-webkit-autofill,
    &:-webkit-autofill:hover,
    &:-webkit-autofill:focus,
    &:-webkit-autofill:active {
        -webkit-text-fill-color: #e8e6e1;
        caret-color: #e8e6e1;
        box-shadow: 0 0 0 1000px #16151a inset;
        transition: background-color 99999s ease-out;
    }
`;

export const ChoiceButton = styled.button`
    appearance: none;
    width: 100%;
    box-sizing: border-box;
    display: flex;
    align-items: center;
    padding: 12px 14px;
    border: 1px solid rgba(232, 230, 225, 0.28);
    background: rgba(0, 0, 0, 0.45);
    color: #e8e6e1;
    font: inherit;
    font-size: 1rem;
    text-align: left;
    cursor: pointer;
    overflow: hidden;

    &:hover:not(:disabled) {
        border-color: rgba(226, 192, 68, 0.55);
    }

    &:focus {
        outline: none;
        border-color: rgba(226, 192, 68, 0.65);
    }

    &:disabled {
        opacity: 0.55;
        cursor: default;
    }
`;

export const ModalBackdrop = styled.div`
    position: fixed;
    inset: 0;
    z-index: 40;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 24px;
    background: rgba(0, 0, 0, 0.62);
`;

export const ModalCard = styled.div`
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

export const ModalTitle = styled.h3`
    margin: 0;
    font-family: 'DecipherTitle';
    font-weight: 100;
    font-variant: small-caps;
    font-size: 1.15rem;
    letter-spacing: 0.04em;
    text-align: center;
`;

export const ModalList = styled.ul`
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

export const ModalListItem = styled.button<{ $active?: boolean }>`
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

export const ErrorText = styled.p`
    margin: 0;
    font-size: 0.88rem;
    color: #ff8f8f;
    text-align: center;
`;

export const ButtonRow = styled.div`
    display: flex;
    flex-direction: column;
    gap: 10px;
`;
