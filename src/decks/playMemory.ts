import {
    DEFAULT_GAME_FORMAT,
    isGameFormatId,
    normalizeDeckFormat,
    type GameFormatId,
} from './formatRules';
import type { DeckConfig } from './types';
import { isDeckCompatibleWithFormat } from './validateDeck';

const STORAGE_KEY = 'lotr.playMemory';

export type PlayMemory = {
    tableFormat: GameFormatId;
    lastUsedDeckId: string;
    lastCreatedDeckId: string;
    lastBotDeckId: string;
};

const EMPTY: PlayMemory = {
    tableFormat: DEFAULT_GAME_FORMAT,
    lastUsedDeckId: '',
    lastCreatedDeckId: '',
    lastBotDeckId: '',
};

function canUseStorage(): boolean {
    return typeof localStorage !== 'undefined';
}

function readRaw(): PlayMemory {
    if (!canUseStorage()) return { ...EMPTY };
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return { ...EMPTY };
        const parsed = JSON.parse(raw) as Partial<PlayMemory>;
        return {
            tableFormat: isGameFormatId(parsed.tableFormat)
                ? parsed.tableFormat
                : DEFAULT_GAME_FORMAT,
            lastUsedDeckId:
                typeof parsed.lastUsedDeckId === 'string'
                    ? parsed.lastUsedDeckId
                    : '',
            lastCreatedDeckId:
                typeof parsed.lastCreatedDeckId === 'string'
                    ? parsed.lastCreatedDeckId
                    : '',
            lastBotDeckId:
                typeof parsed.lastBotDeckId === 'string'
                    ? parsed.lastBotDeckId
                    : '',
        };
    } catch {
        return { ...EMPTY };
    }
}

function writeRaw(next: PlayMemory): void {
    if (!canUseStorage()) return;
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
        /* quota / private */
    }
}

export function loadPlayMemory(): PlayMemory {
    return readRaw();
}

export function saveTableFormat(format: GameFormatId | unknown): GameFormatId {
    const tableFormat = normalizeDeckFormat(format);
    writeRaw({ ...readRaw(), tableFormat });
    return tableFormat;
}

export function rememberUsedDeck(id: string): void {
    if (!id) return;
    writeRaw({ ...readRaw(), lastUsedDeckId: id });
}

export function rememberCreatedDeck(id: string): void {
    if (!id) return;
    writeRaw({ ...readRaw(), lastCreatedDeckId: id });
}

export function rememberBotDeck(id: string): void {
    if (!id) return;
    writeRaw({ ...readRaw(), lastBotDeckId: id });
}

function findCompatible(
    id: string,
    pool: DeckConfig[],
    tableFormat: GameFormatId
): DeckConfig | undefined {
    if (!id) return undefined;
    const deck = pool.find((d) => d.id === id);
    if (!deck) return undefined;
    return isDeckCompatibleWithFormat(deck, tableFormat) ? deck : undefined;
}

/**
 * Deck joueur par défaut : dernier utilisé, sinon dernier créé,
 * seulement s’il est légal dans le format de table. Sinon rien.
 */
export function resolvePlayerDeck(
    pool: DeckConfig[],
    tableFormat: GameFormatId | unknown,
    memory: PlayMemory = loadPlayMemory()
): DeckConfig | undefined {
    const format = normalizeDeckFormat(tableFormat);
    return (
        findCompatible(memory.lastUsedDeckId, pool, format) ||
        findCompatible(memory.lastCreatedDeckId, pool, format)
    );
}

/** Dernier deck BOT, s’il est encore légal dans le format de table. */
export function resolveBotDeck(
    pool: DeckConfig[],
    tableFormat: GameFormatId | unknown,
    memory: PlayMemory = loadPlayMemory()
): DeckConfig | undefined {
    const format = normalizeDeckFormat(tableFormat);
    return findCompatible(memory.lastBotDeckId, pool, format);
}

export function compatibleDecks(
    pool: DeckConfig[],
    tableFormat: GameFormatId | unknown
): DeckConfig[] {
    const format = normalizeDeckFormat(tableFormat);
    return pool.filter((deck) => isDeckCompatibleWithFormat(deck, format));
}
