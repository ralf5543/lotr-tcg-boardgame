import { beforeEach, describe, expect, it } from 'vitest';
import { getStarterDecks } from './starters';
import {
    compatibleDecks,
    loadPlayMemory,
    rememberCreatedDeck,
    rememberUsedDeck,
    resolvePlayerDeck,
    saveTableFormat,
} from './playMemory';
import type { DeckConfig } from './types';

function installMemoryLocalStorage() {
    const map = new Map<string, string>();
    const storage = {
        getItem: (key: string) => map.get(key) ?? null,
        setItem: (key: string, value: string) => {
            map.set(key, value);
        },
        removeItem: (key: string) => {
            map.delete(key);
        },
        clear: () => {
            map.clear();
        },
    };
    Object.defineProperty(globalThis, 'localStorage', {
        value: storage,
        configurable: true,
    });
}

describe('playMemory', () => {
    beforeEach(() => {
        installMemoryLocalStorage();
    });

    it('défaut Expanded ; format persisté', () => {
        expect(loadPlayMemory().tableFormat).toBe('expanded');
        saveTableFormat('war_of_the_ring_block');
        expect(loadPlayMemory().tableFormat).toBe('war_of_the_ring_block');
    });

    it('dernier utilisé gagne sur dernier créé, si compatible', () => {
        const starters = getStarterDecks();
        const eowyn = starters[0]!;
        const boromir = starters.find((d) => d.id.includes('boromir'))!;
        rememberCreatedDeck(eowyn.id);
        rememberUsedDeck(boromir.id);
        const picked = resolvePlayerDeck(
            starters,
            'war_of_the_ring_block'
        );
        expect(picked?.id).toBe(boromir.id);
    });

    it('rien si le deck mémorisé n’est pas légal dans le format', () => {
        const starters = getStarterDecks();
        rememberUsedDeck(starters[0]!.id);
        expect(
            resolvePlayerDeck(starters, 'fellowship_block')
        ).toBeUndefined();
        expect(
            resolvePlayerDeck(starters, 'expanded')?.id
        ).toBe(starters[0]!.id);
    });

    it('liste compatible : starters WotR en Expanded, pas en Movie', () => {
        const starters = getStarterDecks();
        expect(compatibleDecks(starters, 'expanded').length).toBe(
            starters.length
        );
        expect(compatibleDecks(starters, 'movie_block')).toEqual([]);
    });

    it('deck perso illégal : hors liste', () => {
        const bad: DeckConfig = {
            id: 'bad',
            name: 'Bad',
            format: 'expanded',
            ringBearerId: '',
            oneRingId: '',
            startingCompanionIds: [],
            freePeople: [],
            shadow: [],
            siteIds: [],
        };
        expect(compatibleDecks([bad], 'expanded')).toEqual([]);
    });
});
