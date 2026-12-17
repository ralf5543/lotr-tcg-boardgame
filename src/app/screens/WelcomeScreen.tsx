import { Welcome } from '../../views/Welcome';
import { PresenceHeartbeat } from '../../account/PresenceHeartbeat';
import { ContactsChatDock } from '../../account/ContactsChatDock';
import { ContactInviteToasts } from '../../account/ContactInviteToasts';
import { ScreenViewport, useNativeCursorOutsidePlay } from '../AppShell';

export function WelcomeScreen() {
    useNativeCursorOutsidePlay();

    return (
        <ScreenViewport>
            <Welcome />
            <PresenceHeartbeat />
            <ContactsChatDock />
            <ContactInviteToasts />
        </ScreenViewport>
    );
}
