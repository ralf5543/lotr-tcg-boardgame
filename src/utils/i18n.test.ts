import { describe, expect, it } from 'vitest';
import { getCardById } from '../game/cardsData';
import { getAbilityToastClause } from './i18n';

describe('getAbilityToastClause', () => {
    it('Saruman TTT : toaster = seule la clause « lorsque vous jouez »', () => {
        const card = getCardById('4R173');
        const ability = card?.abilities?.find(
            (a) => a.trigger?.type === 'WHEN_PLAYED'
        );
        expect(ability).toBeTruthy();
        const clause = getAbilityToastClause(ability, card, 'fr');
        expect(clause).toMatch(/lorsque vous jouez saroumane/i);
        expect(clause).not.toMatch(/archerie/i);
        expect(clause).not.toMatch(/ombre/i);
    });

    it('Throne : toaster = condition + effet fierce (pas seulement spot)', () => {
        const card = getCardById('17R39');
        const ability = card?.abilities?.find(
            (a) => a.trigger?.type === 'YOU_PLAY'
        );
        expect(ability).toBeTruthy();
        const clause = getAbilityToastClause(ability, card, 'fr');
        expect(clause).toMatch(/chaque fois que vous jouez saroumane/i);
        expect(clause).toMatch(/acharné|fierce/i);
        expect(clause).not.toMatch(/chaque magicien|each wizard/i);
    });

    it('Aragorn Guide : toaster = clause « Chaque fois », pas le mot-clé Rôdeur', () => {
        const card = getCardById('11S53');
        const ability = card?.abilities?.find(
            (a) => a.trigger?.type === 'YOU_PLAY'
        );
        expect(ability).toBeTruthy();
        const clause = getAbilityToastClause(ability, card, 'fr');
        expect(clause).toMatch(/chaque fois/i);
        expect(clause).toMatch(/aragorn/i);
        expect(clause).not.toMatch(/rôdeur/i);
    });
});
