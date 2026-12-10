import React, { useState, useEffect, useRef } from 'react';
import { usePreferencesOptional } from '../../../../contexts/PreferencesContext';
import { getUiMessages } from '../../../../i18n/ui';
import * as S from './styles';

export type ActiveTab = 'hand' | 'sites' | 'none';

interface DockProps {
    handCount: number;
    sitesCount: number;
    handView: React.ReactNode;
    sitesView: React.ReactNode;
    requestedTab?: ActiveTab | null;
    onOpenOptions?: () => void;
}

function GearIcon() {
    return (
        <S.GearIcon
            viewBox="0 0 24 24"
            aria-hidden="true"
            fill="currentColor"
        >
            <path d="M19.14 12.94c.04-.31.06-.63.06-.94s-.02-.63-.06-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.49.49 0 0 0-.59-.22l-2.39.96a7.2 7.2 0 0 0-1.62-.94l-.36-2.54A.49.49 0 0 0 14 2h-4a.49.49 0 0 0-.49.42l-.36 2.54c-.59.24-1.13.56-1.62.94l-2.39-.96a.49.49 0 0 0-.59.22L2.64 8.48a.49.49 0 0 0 .12.61l2.03 1.58c-.04.31-.06.63-.06.94s.02.63.06.94L2.76 14.5a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.3.59.22l2.39-.96c.49.38 1.03.7 1.62.94l.36 2.54c.05.24.25.42.49.42h4c.24 0 .44-.18.49-.42l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32a.49.49 0 0 0-.12-.61l-2.03-1.58ZM12 15.5A3.5 3.5 0 1 1 12 8.5a3.5 3.5 0 0 1 0 7Z" />
        </S.GearIcon>
    );
}

export const Dock: React.FC<DockProps> = React.memo(
    ({
        handCount,
        sitesCount,
        handView,
        sitesView,
        requestedTab,
        onOpenOptions,
    }) => {
        const [activeTab, setActiveTab] = useState<ActiveTab>('hand');
        const prevRequestedTabRef = useRef<ActiveTab | null | undefined>(
            requestedTab
        );
        const uiLanguage =
            usePreferencesOptional()?.uiLanguage ?? 'fr';
        const t = getUiMessages(uiLanguage);

        // SITE_REPLACE / STACK_PLAY force l’onglet sites ; à la fin du
        // ciblage requestedTab repasse à null mais le tiroir restait ouvert
        // et bloquait les clics sur l’aire de soutien (Sombres ailés après
        // Toldëa, etc.).
        useEffect(() => {
            const prev = prevRequestedTabRef.current;
            prevRequestedTabRef.current = requestedTab;
            if (requestedTab) {
                setActiveTab(requestedTab);
                return;
            }
            if (prev === 'sites') {
                setActiveTab('none');
            }
        }, [requestedTab]);

        const toggleTab = (tab: ActiveTab) => {
            setActiveTab((prev) => (prev === tab ? 'none' : tab));
        };

        const drawerOpen = activeTab === 'hand' || activeTab === 'sites';

        return (
            <S.DockWrapper>
                <S.DrawerContainer $open={drawerOpen}>
                    {drawerOpen ? (
                        <S.TabContentWrapper key={activeTab}>
                            {activeTab === 'hand' && handView}
                            {activeTab === 'sites' && sitesView}
                        </S.TabContentWrapper>
                    ) : null}
                </S.DrawerContainer>

                <S.DockBar>
                    <S.DockButton
                        $isActive={activeTab === 'hand'}
                        onClick={() => toggleTab('hand')}
                    >
                        {t.dock.hand} ({handCount})
                    </S.DockButton>
                    <S.DockButton
                        $isActive={activeTab === 'sites'}
                        onClick={() => toggleTab('sites')}
                    >
                        {t.dock.sites} ({sitesCount})
                    </S.DockButton>
                    {onOpenOptions && (
                        <S.DockButton
                            type="button"
                            aria-label={t.dock.options}
                            onClick={onOpenOptions}
                        >
                            <GearIcon />
                            {t.dock.options}
                        </S.DockButton>
                    )}
                </S.DockBar>
            </S.DockWrapper>
        );
    }
);
