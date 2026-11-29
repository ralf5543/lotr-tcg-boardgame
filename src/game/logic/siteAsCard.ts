import type { CardState, SiteCardState } from '../types';

/** Les sites sont souvent traités comme des cartes (capacités / matchers). */
export function siteAsCard(site: SiteCardState): CardState {
    return site as unknown as CardState;
}
