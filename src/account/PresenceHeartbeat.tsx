import React, { useEffect } from 'react';
import { pingPresence } from './api';
import { useAccountSession } from './useAccountSession';

const PING_MS = 45_000;

/** Heartbeat présence tant qu’un compte est connecté. */
export const PresenceHeartbeat: React.FC = () => {
    const account = useAccountSession();

    useEffect(() => {
        if (!account.user || account.loading) return;
        let cancelled = false;

        const tick = async () => {
            if (cancelled) return;
            try {
                await pingPresence();
            } catch {
                /* silencieux */
            }
        };

        void tick();
        const timer = window.setInterval(() => {
            void tick();
        }, PING_MS);
        const onFocus = () => {
            void tick();
        };
        window.addEventListener('focus', onFocus);

        return () => {
            cancelled = true;
            window.clearInterval(timer);
            window.removeEventListener('focus', onFocus);
        };
    }, [account.user, account.loading]);

    return null;
};
