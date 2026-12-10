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
        case 'LEGOLAS_WAVE3': {
            // Vague 3 : Embassy / Fallen Lord / Harad Standard-bearer.
            // Combat : Fallen Lord (événement combat) + capacité Standard-bearer.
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
            G.twilightPool = 5;

            const frodo = {
                ...clonePresetCard('11S164', 'dev-leg3-frodo'),
                keywords: [
                    ...(getCardById('11S164')?.keywords || []),
                    'RING-BEARER',
                    'RING-BOUND',
                ],
                attachments: [clonePresetCard('11S2', 'dev-leg3-ring')],
            };
            const farin = clonePresetCard('11C7', 'dev-leg3-farin');
            const legolas = clonePresetCard('11S21', 'dev-leg3-legolas');
            const standard = clonePresetCard('11S84', 'dev-leg3-standard');
            fpPlayer.fellowshipArea = [frodo, farin, legolas];
            fpPlayer.supportArea = [
                clonePresetCard('11C5', 'dev-leg3-embassy'),
            ];
            fpPlayer.hand = [clonePresetCard('11U6', 'dev-leg3-fallen')];
            fpPlayer.sitesDeck = [
                clonePresetSite('11S232', fpId),
                clonePresetSite('11S250', fpId),
            ];
            G.battlefield = [standard];
            G.skirmishes = [
                {
                    id: 'dev-leg3-sk',
                    companionId: 'dev-leg3-farin',
                    minionIds: ['dev-leg3-standard'],
                },
            ];
            G.activeSkirmishId = 'dev-leg3-sk';
            shadowPlayer.sitesDeck = [
                clonePresetSite('11S262', shadowId),
                clonePresetSite('11S234', shadowId),
            ];

            setRawStatus(
                G,
                '[DEV] Vague 3 Legolas — combat Farin vs Standard-bearer. 1) Embassy déjà en soutien (dégâts +1). 2) Fallen Lord : cliquer Porteur puis Farin (ou l’inverse) → Farin force = résist. 3) Ombre : Standard-bearer retire 3 crépuscule → dégâts +1. 4) Fin de tour → Embassy se défausse.'
            );
            return { startPhase: 'skirmish' };
        }
        default:
            setRawStatus(G, `[DEV] Aucun preset actif (« ${presetType} »).`);
            return { startPhase: 'startOfFellowship' };
    }
};
