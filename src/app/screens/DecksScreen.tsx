import { useEffect, useState } from 'react';
import { DeckBuilder } from '../../views/DeckBuilder';
import { HoverCardProvider } from '../../contexts/HoverCardProvider';
import { DragProvider } from '../../contexts/DragProvider';
import { FactionProvider } from '../../contexts/FactionProvider';
import {
    OptionsModal,
    type OptionsTabId,
} from '../../views/GameBoard/components/OptionsModal';
import { PresenceHeartbeat } from '../../account/PresenceHeartbeat';
import { ContactsChatDock } from '../../account/ContactsChatDock';
import { ContactInviteToasts } from '../../account/ContactInviteToasts';
import {
    OPEN_OPTIONS_EVENT,
    type OpenOptionsDetail,
} from '../../account/openOptions';
import {
    ScreenViewport,
    ScaledView,
    useDesignScale,
    useNativeCursorOutsidePlay,
} from '../AppShell';

export function DecksScreen() {
    useNativeCursorOutsidePlay();
    const { scale, containerRef } = useDesignScale(true);

    return (
        <ScreenViewport>
            <FactionProvider myPlayerId="0">
                <HoverCardProvider>
                    <DragProvider>
                        <ScaledView ref={containerRef} $scale={scale}>
                            <DeckBuilder />
                        </ScaledView>
                    </DragProvider>
                </HoverCardProvider>
            </FactionProvider>
            <DeckBuilderOptionsHost />
            <PresenceHeartbeat />
            <ContactsChatDock />
            <ContactInviteToasts />
        </ScreenViewport>
    );
}

/** Options absentes du builder : écoute le deep-link contacts (toaster). */
function DeckBuilderOptionsHost() {
    const [open, setOpen] = useState(false);
    const [initialTab, setInitialTab] = useState<OptionsTabId>('display');
    const [accountSubView, setAccountSubView] = useState<'main' | 'contacts'>(
        'main'
    );
    const [instance, setInstance] = useState(0);

    useEffect(() => {
        const onOpenOptions = (event: Event) => {
            const detail = (event as CustomEvent<OpenOptionsDetail>).detail;
            setInitialTab(detail?.tab ?? 'display');
            setAccountSubView(detail?.accountSubView ?? 'main');
            setInstance((n) => n + 1);
            setOpen(true);
        };
        window.addEventListener(OPEN_OPTIONS_EVENT, onOpenOptions);
        return () =>
            window.removeEventListener(OPEN_OPTIONS_EVENT, onOpenOptions);
    }, []);

    if (!open) return null;
    return (
        <OptionsModal
            key={instance}
            initialTab={initialTab}
            initialAccountSubView={accountSubView}
            onClose={() => setOpen(false)}
        />
    );
}
