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
    G.pendingFierceAssignment = false;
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

    // Un seul preset de playtest à la fois — les vagues validées sont retirées.
    switch (presetType) {
        case 'SARUMAN_ASSIGN': {
            // 0P11 = 3C69 : Affectation exert → séide Isengard → compagnon
            // (hors Porteur) ; le compagnon peut s’affaiblir pour empêcher.
            resetBoardForPreset(G);
            setupDevPath(G, 0, [
                '11S245',
                '11S251',
                '11S228',
                '11S233',
                '11S239',
                '11S237',
                '11S253',
                '11S247',
                '11S229',
            ]);
            G.twilightPool = 0;

            const frodo = {
                ...clonePresetCard('11S164', 'dev-sar-frodo'),
                keywords: [
                    ...(getCardById('11S164')?.keywords || []),
                    'RING-BEARER',
                    'RING-BOUND',
                ],
                attachments: [clonePresetCard('11S2', 'dev-sar-ring')],
            };
            const gandalf = clonePresetCard('11S33', 'dev-sar-gandalf');
            fpPlayer.fellowshipArea = [frodo, gandalf];
            fpPlayer.sitesDeck = [
                clonePresetSite('11S232', fpId),
                clonePresetSite('11S250', fpId),
            ];

            const saruman = clonePresetCard('0P11', 'dev-sar-saruman');
            const forger = clonePresetCard('3C56', 'dev-sar-forger');
            G.battlefield = [saruman, forger];
            G.assignmentStep = 'ACTIONS';
            G.actionWindow = {
                isOpen: true,
                activePlayerId: shadowId,
                title: 'AFFECTATION',
                message: '',
                canPass: true,
                passesCount: 0,
            };

            shadowPlayer.sitesDeck = [
                clonePresetSite('11S262', shadowId),
                clonePresetSite('11S234', shadowId),
            ];

            setRawStatus(
                G,
                '[DEV] Saroumane 0P11 (=3C69) — Affectation : affaiblir Saroumane → désigner le séide Isengard → désigner Gandalf (pas Frodon). Empêcher = affaiblir Gandalf.'
            );
            return { startPhase: 'assignment' };
        }
        default:
            setRawStatus(G, `[DEV] Aucun preset actif (« ${presetType} »).`);
            return { startPhase: 'startOfFellowship' };
    }
};
