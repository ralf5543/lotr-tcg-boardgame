/**
 * Cartes dont le texte / la mécanique dépendent du format (GEMP).
 * Uniquement 1C296 / 1C298 : hors formats où l’annulation du combat du
 * Porteur est permise, elles ne font plus qu’un bonus de force (partout).
 */
import {
    canCancelRingBearerSkirmish,
    normalizeDeckFormat,
    type GameFormatId,
} from './formatRules';
import type { Ability, CardState } from '../game/types';

const HOBBIT_BONUS_IDS = new Set(['1c296', '1c298']);

type BonusSpec = {
    value: number;
    texts: Record<'en' | 'fr' | 'de' | 'it' | 'es', string>;
};

const BONUS: Record<string, BonusSpec> = {
    '1c296': {
        value: 3,
        texts: {
            en: '**Stealth.**\n**Skirmish:** Make a Hobbit strength +3.',
            fr: '**Dissimulation.**\n**Combat :** Donnez à un Hobbit +3 en force.',
            de: '**Heimlichkeit.**\n**Kampf:** Ein Hobbit erhält Stärke +3.',
            it: '**Segretezza.**\n**Schermaglia:** Aggiungi +3 alla forza di un Hobbit.',
            es: '**Sigilo.**\n**Escaramuza:** Da a un Hobbit fuerza +3.',
        },
    },
    '1c298': {
        value: 2,
        texts: {
            en: '**Stealth.**\n**Skirmish:** Make a Hobbit strength +2.',
            fr: '**Dissimulation.**\n**Combat :** Donnez à un Hobbit +2 en force.',
            de: '**Heimlichkeit.**\n**Kampf:** Ein Hobbit erhält Stärke +2.',
            it: '**Segretezza.**\n**Schermaglia:** Aggiungi +2 alla forza di un Hobbit.',
            es: '**Sigilo.**\n**Escaramuza:** Da a un Hobbit fuerza +2.',
        },
    },
};

function catalogId(card: CardState): string {
    return String(card.printedId || card.id || '')
        .toLowerCase()
        .replace(/^p[01]-/, '')
        .split('-')[0]!;
}

function bonusAbility(cardId: string, spec: BonusSpec): Ability {
    return {
        id: `${cardId.toUpperCase()}:0`,
        phases: ['SKIRMISH'],
        cost: [],
        effects: [
            {
                type: 'ADD_TEMP_STAT',
                stat: 'STRENGTH',
                value: spec.value,
                target: [['HOBBIT']],
                expiresAtPhase: 'SKIRMISH',
            },
        ],
        source: 'SELF',
        text: `SKIRMISH: Make a Hobbit strength +${spec.value}.`,
        textFr: `**Combat :** Donnez à un Hobbit +${spec.value} en force.`,
    };
}

/** True si 1C296 / 1C298 doivent passer en bonus-only pour ce format. */
export function usesHobbitSkirmishBonusOnly(
    card: CardState,
    format: GameFormatId | unknown
): boolean {
    const id = catalogId(card);
    if (!HOBBIT_BONUS_IDS.has(id)) return false;
    return !canCancelRingBearerSkirmish(format);
}

/**
 * Copie de la carte avec texte + capacités adaptés au format.
 * Formats Fellowship / Towers / King : inchangée.
 */
export function applyFormatCardOverrides(
    card: CardState,
    format: GameFormatId | unknown
): CardState {
    const normalized = normalizeDeckFormat(format);
    if (!usesHobbitSkirmishBonusOnly(card, normalized)) return card;
    const id = catalogId(card);
    const spec = BONUS[id];
    if (!spec) return card;

    const i18n = card.i18n ? { ...card.i18n } : undefined;
    if (i18n) {
        for (const lang of ['en', 'fr', 'de', 'it', 'es'] as const) {
            const prev = i18n[lang];
            if (!prev) continue;
            i18n[lang] = { ...prev, gameText: spec.texts[lang] };
        }
    }

    return {
        ...card,
        gameText: spec.texts.en,
        abilities: [bonusAbility(id, spec)],
        ...(i18n ? { i18n } : {}),
    };
}

/** Applique l’override sur toutes les cartes d’un joueur (zones + attachements). */
export function applyFormatOverridesToPlayerCards(
    player: {
        deck: CardState[];
        hand: CardState[];
        discard: CardState[];
        deadPile?: CardState[];
        removedFromGame?: CardState[];
        fellowshipArea: CardState[];
        supportArea: CardState[];
    },
    format: GameFormatId | unknown
): void {
    const stamp = (card: CardState) => {
        const next = applyFormatCardOverrides(card, format);
        if (next === card) return;
        card.gameText = next.gameText;
        card.abilities = next.abilities;
        if (next.i18n) card.i18n = next.i18n;
        for (const att of card.attachments || []) stamp(att);
    };
    for (const zone of [
        player.deck,
        player.hand,
        player.discard,
        player.deadPile || [],
        player.removedFromGame || [],
        player.fellowshipArea,
        player.supportArea,
    ]) {
        for (const card of zone) stamp(card);
    }
}
