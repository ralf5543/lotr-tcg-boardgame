import { useEffect, useRef, useState } from 'react';
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router';
import styled from 'styled-components';
import { PreferencesProvider } from '../contexts/PreferencesProvider';
import { legacyViewRedirect, PLAY_PATH, playPath } from './paths';

export const DESIGN_WIDTH = 1920;
export const DESIGN_HEIGHT = 1080;

const MATCH_SYNC_CHANNEL = 'lotr_match_sync';

/**
 * Shell commun : preferences, redirect legacy, sync multi-onglets NEW_MATCH.
 * Le scale 1920×1080 est géré par chaque écran decks / play.
 */
export function AppShell() {
    const navigate = useNavigate();
    const location = useLocation();
    const legacyTarget = legacyViewRedirect(
        location.pathname,
        location.search
    );

    useEffect(() => {
        const channel = new BroadcastChannel(MATCH_SYNC_CHANNEL);
        const handleSync = (event: MessageEvent) => {
            if (event.data?.type !== 'NEW_MATCH') return;
            const matchId = event.data.matchId as string;
            if (!matchId) return;
            // Uniquement si cet onglet est déjà en partie (sinon ignore).
            if (location.pathname !== PLAY_PATH) return;
            // Garder le siège / bot de l’onglet courant.
            const params = new URLSearchParams(location.search);
            const bot = params.get('bot') === '1';
            const player = params.get('player') || '0';
            navigate(
                playPath({
                    match: matchId,
                    ...(bot ? { bot: true } : { player }),
                })
            );
        };
        channel.addEventListener('message', handleSync);
        return () => {
            channel.removeEventListener('message', handleSync);
            channel.close();
        };
    }, [navigate, location.pathname, location.search]);

    return (
        <PreferencesProvider>
            {legacyTarget ? (
                <Navigate to={legacyTarget} replace />
            ) : (
                <Outlet />
            )}
        </PreferencesProvider>
    );
}

/** Viewport plein écran (accueil / decks / play). */
export const ScreenViewport = styled.div`
    width: 100vw;
    height: 100vh;
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
    background-color: black;
`;

export const ScaledView = styled.div<{ $scale: number }>`
    width: ${DESIGN_WIDTH}px;
    height: ${DESIGN_HEIGHT}px;
    position: relative;
    transform-origin: center center;
    transform: scale(${(props) => props.$scale});
    flex-shrink: 0;
    overflow: hidden;

    & > div {
        height: 100%;
    }
`;

/** Scale 1920×1080 pour decks / play. */
export function useDesignScale(enabled: boolean) {
    const [scale, setScale] = useState(1);
    const containerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!enabled) return;

        const handleResize = () => {
            if (!containerRef.current) return;
            const scaleX = window.innerWidth / DESIGN_WIDTH;
            const scaleY = window.innerHeight / DESIGN_HEIGHT;
            setScale(Math.min(scaleX, scaleY));
        };

        window.addEventListener('resize', handleResize);
        handleResize();
        return () => window.removeEventListener('resize', handleResize);
    }, [enabled]);

    return { scale, containerRef };
}

/** Curseur système hors plateau. */
export function useNativeCursorOutsidePlay() {
    const location = useLocation();
    const onPlay = location.pathname === PLAY_PATH;

    useEffect(() => {
        if (onPlay) return;
        document.body.classList.add('native-cursor');
        return () => document.body.classList.remove('native-cursor');
    }, [onPlay]);
}
