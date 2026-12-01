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
        case 'DECK_SHADOWS_WAVE4': {
            // Vague 4 : Orques maraudeurs / Orque frénétique / Armure (défenseur).
            resetBoardForPreset(G);
            // Pont de Khazad-dûm = champ de bataille + souterrain.
            setupDevPath(G, 0, [
                '12U186',
                '11S232',
                '11S265',
                '11S263',
                '11S248',
                '11S234',
                '11S238',
                '11S262',
                '11S256',
            ]);
            G.twilightPool = 6;

            const frodo = {
                ...clonePresetCard('11S164', 'dev-sw4-frodo'),
                keywords: [
                    ...(getCardById('11S164')?.keywords || []),
                    'RING-BEARER',
                    'RING-BOUND',
                ],
                attachments: [clonePresetCard('11S2', 'dev-sw4-ring')],
            };
            // Force élevée pour submerger les séides fragiles malgré le −2/−4 Frénétique.
            const aragorn = {
                ...clonePresetCard('11S53', 'dev-sw4-aragorn'),
                strength: 20,
                attachments: [clonePresetCard('11U55', 'dev-sw4-armor')],
            };
            // 6 compagnons pour la 2ᵉ clause de Frenzied.
            fpPlayer.fellowshipArea = [
                frodo,
                aragorn,
                clonePresetCard('11C62', 'dev-sw4-c3'),
                clonePresetCard('11S65', 'dev-sw4-c4'),
                clonePresetCard('11C62', 'dev-sw4-c5'),
                clonePresetCard('11S65', 'dev-sw4-c6'),
            ];

            // Maraudeurs hors combat : restent après le kill → must défausse.
            const marauding = clonePresetCard('11S126', 'dev-sw4-maraud');
            // Frénétique + buddy en vit. 1 : Aragorn les tue → plus d’autre Orque.
            const frenzied = {
                ...clonePresetCard('11C122', 'dev-sw4-frenzy'),
                strength: 1,
                vitality: 1,
            };
            const buddy = {
                ...clonePresetCard('11S142', 'dev-sw4-buddy'),
                strength: 1,
                vitality: 1,
            };
            G.battlefield = [marauding, frenzied, buddy];
            G.skirmishes = [
                {
                    id: 'dev-sw4-sk',
                    companionId: aragorn.instanceId!,
                    minionIds: [frenzied.instanceId!, buddy.instanceId!],
                },
            ];
            G.activeSkirmishId = 'dev-sw4-sk';

            setRawStatus(
                G,
                '[DEV] Vague 4 Shadows — Avant résolution : Armure (défenseur +1) + Frénétique (−2/−4). Puis résous : dès que les séides vit. 1 meurent (plus d’autre Orque spotable), les Orques maraudeurs doivent se défausser.'
            );
            return { startPhase: 'skirmish' };
        }

        default:
            setRawStatus(G, `[DEV] Aucun preset actif (« ${presetType} »).`);
            return { startPhase: 'startOfFellowship' };
    }
};
