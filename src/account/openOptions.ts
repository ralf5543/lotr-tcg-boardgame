import type { OptionsTabId } from '../views/GameBoard/components/OptionsModal';

export const OPEN_OPTIONS_EVENT = 'lotr:open-options';

export type OpenOptionsDetail = {
    tab?: OptionsTabId;
    accountSubView?: 'main' | 'contacts';
};

/** Demande d’ouverture des Options (accueil, plateau, builder…). */
export function requestOpenOptions(detail: OpenOptionsDetail = {}): void {
    window.dispatchEvent(
        new CustomEvent<OpenOptionsDetail>(OPEN_OPTIONS_EVENT, { detail })
    );
}

export function requestOpenContactsOptions(): void {
    requestOpenOptions({ tab: 'account', accountSubView: 'contacts' });
}
