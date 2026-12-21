import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { isLetterOrDigit, parseTtfCmap } from './parseTtfCmap';

function loadFont(name: string): ArrayBuffer {
    const buf = readFileSync(
        resolve(process.cwd(), 'public/fonts', name)
    );
    return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
}

describe('parseTtfCmap', () => {
    it('LOTRSymbols : ponctuation des cultures + crépuscule', () => {
        const codes = parseTtfCmap(loadFont('LOTRSymbols.ttf'));
        expect(codes).toContain('*'.codePointAt(0));
        expect(codes).toContain('%'.codePointAt(0));
        expect(codes).toContain('¢'.codePointAt(0));
        expect(codes).toContain('¤'.codePointAt(0));
        expect(codes).toContain('£'.codePointAt(0));
        expect(codes.every((c) => c >= 32)).toBe(true);
    });

    it('Decipher Regular : lettres + dingbats culture', () => {
        const codes = parseTtfCmap(loadFont('LOTR_TCG-Regular.ttf'));
        expect(codes).toContain('A'.codePointAt(0));
        expect(codes).toContain('é'.codePointAt(0));
        expect(codes).toContain('♠'.codePointAt(0));
        expect(codes).toContain('♥'.codePointAt(0));
    });

    it('isLetterOrDigit sépare symboles et texte', () => {
        expect(isLetterOrDigit('A'.codePointAt(0)!)).toBe(true);
        expect(isLetterOrDigit('7'.codePointAt(0)!)).toBe(true);
        expect(isLetterOrDigit('*'.codePointAt(0)!)).toBe(false);
        expect(isLetterOrDigit('♠'.codePointAt(0)!)).toBe(false);
    });
});
