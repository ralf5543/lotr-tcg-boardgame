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

    switch (presetType) {
        case 'ACTIVE_CARDS': {
            // CR actives : Sleep Caradhras ne doit défausser que FP du FP +
            // Ombre de l’Ombre. WHILE FP adverse ne buffe pas la compagnie.
            // Site 7 (région 3) : Gandalf ne donne PAS +2 aux autres (sinon
            // on croit que ce sont les Une Promesse adverses).
            resetBoardForPreset(G);
            setupDevPath(G, 6, [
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
                ...clonePresetCard('11S164', 'dev-act-frodo'),
                keywords: [
                    ...(getCardById('11S164')?.keywords || []),
                    'RING-BEARER',
                    'RING-BOUND',
                ],
                attachments: [clonePresetCard('11S2', 'dev-act-ring')],
            };
            const sam = clonePresetCard('11U172', 'dev-act-sam');
            const gandalf = clonePresetCard('11S33', 'dev-act-gandalf');
            fpPlayer.fellowshipArea = [frodo, sam, gandalf];
            // Situation FP active (sera défaussée par Sleep).
            fpPlayer.supportArea = [
                clonePresetCard('11C5', 'dev-act-my-fp-cond'),
                // Ombre « à soi » (inactive tant qu’on est FP — doit survivre).
                clonePresetCard('11S209', 'dev-act-my-shadow-cond'),
            ];
            fpPlayer.hand = [clonePresetCard('1C84', 'dev-act-sleep')];
            fpPlayer.sitesDeck = [
                clonePresetSite('11S232', fpId),
                clonePresetSite('11S250', fpId),
            ];

            // Soutien adverse : FP inactive (A Promise ×3 ne doit PAS +1 Frodon/Sam)
            // + Ombre active.
            shadowPlayer.supportArea = [
                clonePresetCard('2R112', 'dev-act-promise-1'),
                clonePresetCard('2R112', 'dev-act-promise-2'),
                clonePresetCard('2R112', 'dev-act-promise-3'),
                clonePresetCard('11S213', 'dev-act-their-shadow-cond'),
            ];
            shadowPlayer.sitesDeck = [
                clonePresetSite('11S262', shadowId),
                clonePresetSite('11S234', shadowId),
            ];

            setRawStatus(
                G,
                '[DEV] Cartes actives — Frodon force 4 (3+anneau), Sam 3 : les Une Promesse ×3 adverses sont inactives (sinon 7 / 6). Sleep, Caradhras en main : affaiblir Gandalf → défausse ta situation FP + situation Ombre adverse ; survivent ta situation Ombre + les Une Promesse adverses.'
            );
            return { startPhase: 'fellowship' };
        }
        default:
            setRawStatus(G, `[DEV] Aucun preset actif (« ${presetType} »).`);
            return { startPhase: 'startOfFellowship' };
    }
};
