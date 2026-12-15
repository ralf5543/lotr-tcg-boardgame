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
        case 'SARUMAN_WAVE2': {
            // Vague 2 : Dominator / Desecrator / Weapon of Opportunity.
            resetBoardForPreset(G);
            setupDevPath(G, 0, [
                '11S245',
                '11S241',
                '11S242',
                '11S231',
                '12S188',
                '11S258',
                '11S260',
                '11S256',
                '12S189',
            ]);
            G.twilightPool = 10;

            const frodo = {
                ...clonePresetCard('11S164', 'dev-sar2-frodo'),
                keywords: [
                    ...(getCardById('11S164')?.keywords || []),
                    'RING-BEARER',
                    'RING-BOUND',
                ],
                attachments: [clonePresetCard('11S2', 'dev-sar2-ring')],
            };
            const maggot = {
                ...clonePresetCard('11U163', 'dev-sar2-maggot'),
                wounds: 2,
            };
            const merry = {
                ...clonePresetCard('11C168', 'dev-sar2-merry'),
                wounds: 1,
                // Pour le ou +2 du Dominator (résist. ≤3).
                resistance: 3,
            };
            fpPlayer.fellowshipArea = [frodo, maggot, merry];
            fpPlayer.sitesDeck = [
                clonePresetSite('11S232', fpId),
                clonePresetSite('11S250', fpId),
            ];

            const dominator = clonePresetCard('12S152', 'dev-sar2-dom');
            const desecrator = clonePresetCard('12S151', 'dev-sar2-des');
            const otherUruk = clonePresetCard('11C202', 'dev-sar2-squad');
            G.battlefield = [dominator, desecrator, otherUruk];
            G.skirmishes = [
                {
                    id: 'dev-sar2-sk',
                    companionId: 'dev-sar2-merry',
                    minionIds: ['dev-sar2-dom'],
                },
            ];
            G.activeSkirmishId = 'dev-sar2-sk';
            shadowPlayer.hand = [
                clonePresetCard('12C159', 'dev-sar2-weapon'),
            ];
            shadowPlayer.deck = [
                clonePresetCard('11C198', 'dev-sar2-draw'),
            ];
            shadowPlayer.sitesDeck = [
                clonePresetSite('11S262', shadowId),
                clonePresetSite('11S234', shadowId),
            ];

            setRawStatus(
                G,
                '[DEV] Vague 2 Saruman — Maggotte (2 blessures) doit avoir −4 résist. (Desecrator). Combat : Dominator affaiblir → +force / Ourouk (×2 si Merry résist. basse). Ombre (?player=1) : Arme Improvisée sur Dominator (crépuscule 4+) → piocher.'
            );
            return { startPhase: 'skirmish' };
        }
        default:
            setRawStatus(G, `[DEV] Aucun preset actif (« ${presetType} »).`);
            return { startPhase: 'startOfFellowship' };
    }
};
