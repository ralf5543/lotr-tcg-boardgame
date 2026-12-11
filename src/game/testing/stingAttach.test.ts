import { describe, expect, it } from 'vitest';
import { getCardById } from '../cardsData';
import { canAttachToCharacter } from '../engine/canPlayCard';

describe('Sting 11R173 — attache Bilbo / Frodo / Sam', () => {
    it('s’attache aux trois titres, pas à un autre compagnon', () => {
        const sting = getCardById('11R173')!;
        expect(sting.attachedTo).toEqual([['Bilbo'], ['Frodo'], ['Sam']]);

        const frodo = getCardById('11S164')!;
        const sam = getCardById('11U172')!;
        const bilbo = getCardById('9R+49')!;
        const gandalf = getCardById('11S33')!;

        expect(canAttachToCharacter(sting, frodo, '0')).toBe(true);
        expect(canAttachToCharacter(sting, sam, '0')).toBe(true);
        expect(canAttachToCharacter(sting, bilbo, '0')).toBe(true);
        expect(canAttachToCharacter(sting, gandalf, '0')).toBe(false);
    });
});
