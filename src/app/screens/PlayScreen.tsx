import { useLocation } from 'react-router';
import { Client } from 'boardgame.io/react';
import { SocketIO } from 'boardgame.io/multiplayer';
import { LotrGame } from '../../game';
import { SoloBotMatch } from '../../game/bot/SoloBotMatch';
import { GameBoard } from '../../views/GameBoard';
import { HoverCardProvider } from '../../contexts/HoverCardProvider';
import { CustomAssetCursor } from '../../views/GameBoard/components/CustomCursor';
import { DragProvider } from '../../contexts/DragProvider';
import { FactionProvider } from '../../contexts/FactionProvider';
import { TargetingProvider } from '../../contexts/TargetingContext';
import { getGameServerUrl } from '../../config/gameServer';
import { MatchSeatGate } from '../../match/MatchSeatGate';
import { PresenceHeartbeat } from '../../account/PresenceHeartbeat';
import { ContactInviteToasts } from '../../account/ContactInviteToasts';
import { parsePlaySearch } from '../paths';
import {
    ScreenViewport,
    ScaledView,
    useDesignScale,
    useNativeCursorOutsidePlay,
} from '../AppShell';

/** Multi humain : toujours SocketIO (Local = uniquement le mode BOT). */
const LotrClient = Client({
    game: LotrGame,
    board: GameBoard,
    numPlayers: 2,
    multiplayer: SocketIO({ server: getGameServerUrl() }),
    debug: false,
});

export function PlayScreen() {
    useNativeCursorOutsidePlay();
    const location = useLocation();
    const { matchId, playerId, isBot } = parsePlaySearch(location.search);
    const { scale, containerRef } = useDesignScale(true);

    const remountKey = `${matchId}-${playerId}-${isBot ? 'bot' : 'human'}`;

    if (!playerId) {
        return <div>Chargement de la session du joueur...</div>;
    }

    return (
        <ScreenViewport>
            <FactionProvider myPlayerId={playerId}>
                <HoverCardProvider>
                    <DragProvider>
                        <TargetingProvider>
                            <ScaledView ref={containerRef} $scale={scale}>
                                <PlayMatch
                                    key={remountKey}
                                    matchId={matchId}
                                    playerId={playerId}
                                    isBot={isBot}
                                />
                            </ScaledView>
                        </TargetingProvider>
                        <CustomAssetCursor />
                    </DragProvider>
                </HoverCardProvider>
            </FactionProvider>
            <PresenceHeartbeat />
            {/* FAB contacts : welcome / decks seulement — sur le plateau
                il chevauche la saisie du journal (pas de place). */}
            <ContactInviteToasts />
        </ScreenViewport>
    );
}

function PlayMatch({
    matchId,
    playerId,
    isBot,
}: {
    matchId: string;
    playerId: string;
    isBot: boolean;
}) {
    if (isBot) {
        return <SoloBotMatch matchID={matchId} />;
    }

    return (
        <MatchSeatGate matchID={matchId} playerID={playerId}>
            {(seat) => (
                <LotrClient
                    matchID={matchId}
                    playerID={seat.playerID}
                    credentials={seat.credentials}
                />
            )}
        </MatchSeatGate>
    );
}
