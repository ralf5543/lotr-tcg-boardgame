import { setRawStatus } from '../../i18n/status';
import type {
    CardState,
    DevPresetType,
    GameState,
    SiteCardState,
} from '../types';
import { getCardById } from '../cardsData';
export const clonePresetCard = (
    id: string,
    instanceId?: string
): CardState => {
    const card = getCardById(id);
    if (!card) {
        throw new Error(`[DEV] Carte introuvable pour le preset : ${id}`);
    }
    return { ...card, instanceId: instanceId || `dev-${id}` };
};

export const clonePresetSite = (
    id: string,
    ownerId: string,
    siteNumber?: number
): SiteCardState => {
    const card = getCardById(id);
    if (!card) {
        throw new Error(`[DEV] Site introuvable pour le preset : ${id}`);
    }
    const title = card.i18n?.en?.title || card.title || id;
    return {
        ...card,
        id: card.id,
        instanceId: `dev-site-${id}-${siteNumber ?? 'deck'}`,
        name: title,
        twilightCost: card.twilightCost ?? 0,
        gameText: card.i18n?.en?.gameText || '',
        ownerId,
        siteNumber,
        imageUrl: card.imageUrl,
        keywords: card.keywords,
        abilities: card.abilities,
        attachments: [],
    } as SiteCardState;
};

export const resetBoardForPreset = (G: GameState): void => {
    const fpId = G.fpPlayerId || '0';
    const fpPlayer = G.players[fpId];
    if (!fpPlayer) return;

    G.twilightPool = 0;
    fpPlayer.burdens = 0;
    fpPlayer.threats = 0;
    G.tempModifiers = [];
    G.battlefield = [];
    G.skirmishes = [];
    G.activeSkirmishId = undefined;
    G.isFierceAssignment = false;
    G.actionWindow = undefined;
    G.awaitingSiteSelection = false;
    G.archeryState = undefined;
    G.archeryWoundsToAssign = 0;
    G.pendingSiteMoveAbility = undefined;
    G.pendingSiteStartAbility = undefined;
    G.pendingSitePhaseAbility = undefined;
    G.pendingSitePhaseDesignation = undefined;
    G.pendingSiteFollowerTransfer = undefined;
    G.pendingFpDiscard = undefined;
    G.pendingForceAssignPreventDiscard = undefined;
    G.pendingDeadPileRemoval = undefined;
    G.pendingSiteCharacterWounds = undefined;
    G.pendingWhenPlayed = undefined;
    G.pendingYouPlayQueue = undefined;
    G.pendingSiteDepartureContinuation = undefined;
    G.sitePhaseAbilityOfferedThisPhase = false;
    G.hunterMinionPlayedThisShadowPhase = false;
    G.preventMoveAgain = false;
    G.musterState = undefined;
    G.startOfPhaseState = undefined;
    G.regroupStep = undefined;
    G.assignmentStep = undefined;
    G.movesThisTurn = 0;
    // Quitte l’enchère / mulligan : sinon l’UI reste bloquée sur le setup.
    if (G.setupState) {
        G.setupState.step = 'COMPLETE';
    }

    Object.keys(G.players).forEach((pId) => {
        const player = G.players[pId];
        if (player) {
            player.hand = [];
            player.supportArea = [];
            player.discard = [];
            player.deadPile = [];
            player.removedFromGame = [];
            player.fellowshipArea = [];
            player.sitesDeck = [];
            player.deck = [];
        }
    });
};

export const setupDevPath = (
    G: GameState,
    startIndex: number,
    pathIds: readonly string[]
): void => {
    const fpId = G.fpPlayerId || '0';
    const shadowId = fpId === '0' ? '1' : '0';

    G.path = pathIds.map((siteId, index) =>
        clonePresetSite(siteId, index === 0 ? fpId : shadowId, index + 1)
    );
    Object.values(G.players).forEach((player) => {
        if (player) player.currentSiteIndex = startIndex;
    });
    G.currentSiteIndex = startIndex;
};

/** Phase boardgame.io où atterrir après le load (défaut : Compagnie). */
export type DevPresetLoad = {
    startPhase: string;
};

/**
 * Presets DEV playtest. Renvoie la phase d’atterrissage pour `devLoadPreset`.
 */
export const applyDevPreset = (
    G: GameState,
    presetType: DevPresetType
): DevPresetLoad => {
    const fpId = G.fpPlayerId || '0';
    const shadowId = fpId === '0' ? '1' : '0';
    const fpPlayer = G.players[fpId];
    const shadowPlayer = G.players[shadowId];
    if (!fpPlayer || !shadowPlayer) {
        return { startPhase: 'startOfFellowship' };
    }

    switch (presetType) {
        case 'FR_TITLES_CHECK': {
            // Relecture titres / sous-titres FR (sets 15–19) — surtout les longs.
            resetBoardForPreset(G);
            setupDevPath(G, 0, [
                '11S251',
                '11S232',
                '11S265',
                '11S263',
                '11S248',
                '11S234',
                '11S238',
                '11S262',
                '11S256',
            ]);
            G.twilightPool = 4;

            const frodo = {
                ...clonePresetCard('11S164', 'dev-frt-frodo'),
                keywords: [
                    ...(getCardById('11S164')?.keywords || []),
                    'RING-BEARER',
                    'RING-BOUND',
                ],
                attachments: [clonePresetCard('11S2', 'dev-frt-ring')],
            };
            fpPlayer.fellowshipArea = [
                frodo,
                clonePresetCard('15R11', 'dev-frt-arwen'), // Dame Elfe
                clonePresetCard('15C125', 'dev-frt-eowyn'), // Combattante Volontaire
                clonePresetCard('15S126', 'dev-frt-gamelin'), // L'Ancien
                clonePresetCard('17R28', 'dev-frt-faramir'), // Porteur de Valeur
                clonePresetCard('15R34', 'dev-frt-vifsorbier'), // sous-titre long
            ];
            fpPlayer.hand = [
                clonePresetCard('15U16', 'dev-frt-evenstar'), // Don de l'Étoile du Soir
                clonePresetCard('15U3', 'dev-frt-chamber'), // Chambre des Archives
                clonePresetCard('18U2', 'dev-frt-run'), // Courir jusqu'à les Trouver
                clonePresetCard('17R13', 'dev-frt-world'), // Le Monde qui nous Attend
            ];
            fpPlayer.supportArea = [
                clonePresetCard('15R9', 'dev-frt-armor'), // Armure Bien Façonnée (titre moyen)
            ];

            G.battlefield = [
                clonePresetCard('15U78', 'dev-frt-engrossed'), // Homme des Collines Passionné
                clonePresetCard('15C82', 'dev-frt-grousing'), // Pesteur des Collines
                clonePresetCard('15U90', 'dev-frt-rapt'), // Envoûté
                clonePresetCard('15C93', 'dev-frt-swarthy'), // Métis
                clonePresetCard('17R61', 'dev-frt-weaponmaster'), // Maître d'Armes des Terres du Soleil
                clonePresetCard('17C55', 'dev-frt-sunland-guard'),
                clonePresetCard('16R1', 'dev-frt-galgal'), // Être des Galgals Traqueur
                clonePresetCard('15C176', 'dev-frt-assassin'), // Ourouk Assassin du Village
            ];

            setRawStatus(
                G,
                '[DEV] Titres FR — Vérifie à l’écran (langue cartes FR) : Homme des Collines Passionné, Maître d’Armes des Terres du Soleil, Vifsorbier / sous-titres, main (Étoile du Soir, Courir…). Zoom / tooltip si ça déborde.'
            );
            return { startPhase: 'startOfFellowship' };
        }

        default:
            setRawStatus(G, `[DEV] Aucun preset actif (« ${presetType} »).`);
            return { startPhase: 'startOfFellowship' };
    }
};
