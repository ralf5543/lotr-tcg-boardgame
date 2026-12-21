import { describe, expect, it } from 'vitest';
import {
    formatDeckDisplayName,
    getGameFormatAcronym,
} from './formatDisplay';

describe('formatDisplay', () => {
    it('acronymes EN des formats', () => {
        expect(getGameFormatAcronym('fellowship_block')).toBe('FoTR');
        expect(getGameFormatAcronym('towers_block')).toBe('TTT');
        expect(getGameFormatAcronym('king_block')).toBe('RotK');
        expect(getGameFormatAcronym('expanded')).toBe('Exp');
        expect(getGameFormatAcronym('open')).toBe('Open');
        expect(getGameFormatAcronym('movie_block')).toBe('Movie');
        expect(getGameFormatAcronym('war_of_the_ring_block')).toBe('WotR');
        expect(getGameFormatAcronym('hunters_block')).toBe('Hunt');
    });

    it('format inconnu → Expanded', () => {
        expect(getGameFormatAcronym(undefined)).toBe('Exp');
        expect(formatDeckDisplayName('Mon super deck', 'fellowship_block')).toBe(
            'Mon super deck [FoTR]'
        );
    });
});
