import { describe, expect, it } from 'vitest';
import {
    appendJournal,
    JOURNAL_CAP,
} from '../logic/journal';
import { createGameState } from './createGameState';

describe('journal — plafond + journalSeq', () => {
    it('journalSeq continue d’augmenter sous le plafond (length fixe)', () => {
        const G = createGameState();
        for (let i = 0; i < JOURNAL_CAP + 5; i += 1) {
            appendJournal(G, `fait-${i}`);
        }
        expect(G.journalLog?.length).toBe(JOURNAL_CAP);
        expect(G.journalSeq).toBe(JOURNAL_CAP + 5);
        expect(G.journalLog?.[0]?.named).toBe('fait-5');
        expect(G.journalLog?.at(-1)?.named).toBe(`fait-${JOURNAL_CAP + 4}`);
    });

    it('les nouvelles lignes sous plafond sont bien les dernières', () => {
        const G = createGameState();
        for (let i = 0; i < JOURNAL_CAP; i += 1) {
            appendJournal(G, `old-${i}`);
        }
        const seqAtCap = G.journalSeq || 0;
        appendJournal(G, 'nouveau-a');
        appendJournal(G, 'nouveau-b');
        expect(G.journalLog?.length).toBe(JOURNAL_CAP);
        expect(G.journalSeq).toBe(seqAtCap + 2);
        const delta = (G.journalSeq || 0) - seqAtCap;
        const newest = G.journalLog!.slice(-delta).map((e) => e.named);
        expect(newest).toEqual(['nouveau-a', 'nouveau-b']);
    });
});
