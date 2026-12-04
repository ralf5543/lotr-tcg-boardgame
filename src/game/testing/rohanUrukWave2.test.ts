import { describe, expect, it } from 'vitest';
import { parseAbilities } from '../../../scripts/convert/parsers';
import { getCardById } from '../cardsData';
import { getEffectiveKeywords } from '../engine/keywords/keywordUtils';
import { cardCannotTakeWoundsWhile } from '../logic/stats/mechanics/whileModifier';
import { getCalculatedStrength } from '../logic/stats/statCalculator';
import {
    createCompanion,
    createGameState,
    createPlayerState,
    createSite,
} from './createGameState';

describe('Rohan / Uruk deck vague 2 — parsers', () => {
    it('Feral Uruk : battleground → +1 force et Damage +1', () => {
        const text =
            getCardById('11S183')?.i18n?.en?.gameText ||
            'While this minion is at a battleground site, it is strength +1 and **Damage +1.**';
        expect(parseAbilities(text, 'Feral Uruk', '11S183')).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    trigger: {
                        type: 'WHILE',
                        atSiteKeyword: 'BATTLEGROUND',
                    },
                    effects: [
                        expect.objectContaining({
                            type: 'MODIFY_STAT',
                            stat: 'STRENGTH',
                            value: 1,
                            target: 'SELF',
                        }),
                        expect.objectContaining({
                            type: 'MODIFY_KEYWORD',
                            keyword: 'DAMAGE +1',
                            target: 'SELF',
                        }),
                    ],
                }),
            ])
        );
    });

    it('Invincible Uruk : battleground / spot 6 → cannot take wounds', () => {
        const text =
            getCardById('11S190')?.i18n?.en?.gameText ||
            '**Damage +1.** While this minion is at a battleground site, it cannot take wounds. While you can spot 6 companions, each <symbol>urukhai</symbol> minion cannot take wounds.';
        const abs = parseAbilities(text, 'Invincible Uruk', '11S190') || [];
        expect(abs).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    trigger: {
                        type: 'WHILE',
                        atSiteKeyword: 'BATTLEGROUND',
                    },
                    effects: [
                        expect.objectContaining({
                            type: 'FORBID_WOUNDS',
                            target: 'SELF',
                        }),
                    ],
                }),
                expect.objectContaining({
                    trigger: {
                        type: 'WHILE',
                        spot: [
                            { count: 6, target: [['COMPANION']] },
                        ],
                    },
                    effects: [
                        expect.objectContaining({
                            type: 'FORBID_WOUNDS',
                            target: [['URUK-HAI', 'MINION']],
                        }),
                    ],
                }),
            ])
        );
    });

    it('Overpowering Uruk : escarmouche vs résist. ≤3 → +3 force', () => {
        const text =
            getCardById('11U197')?.i18n?.en?.gameText ||
            '**Damage +1.** **Muster.** While this minion is skirmishing a character who has resistance 3 or less, this minion is strength +3.';
        expect(parseAbilities(text, 'Overpowering Uruk', '11U197')).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    trigger: {
                        type: 'WHILE',
                        skirmishing: {
                            target: [['CHARACTER']],
                            resistanceAtMost: 3,
                        },
                    },
                    effects: [
                        expect.objectContaining({
                            type: 'MODIFY_STAT',
                            stat: 'STRENGTH',
                            value: 3,
                            target: 'SELF',
                        }),
                    ],
                }),
            ])
        );
    });
});

describe('Rohan / Uruk deck vague 2 — runtime', () => {
    it('Feral : force + Damage au champ de bataille', () => {
        const feral = {
            ...getCardById('11S183')!,
            instanceId: 'feral',
        };
        const battleground = createSite({
            id: 'bg',
            siteNumber: 1,
            keywords: ['BATTLEGROUND'],
        });
        const G = createGameState({
            currentSiteIndex: 0,
            path: [
                battleground,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
            ],
            players: {
                '0': createPlayerState('0', {
                    currentSiteIndex: 0,
                    fellowshipArea: [
                        createCompanion({
                            id: '11S164',
                            instanceId: 'frodo',
                        }),
                    ],
                }),
                '1': createPlayerState('1', {
                    currentSiteIndex: 0,
                }),
            },
            battlefield: [feral],
        });
        expect(getCalculatedStrength(G, feral)).toBe(
            (Number(feral.strength) || 0) + 1
        );
        const kws = getEffectiveKeywords(feral, G).map((k) => k.key);
        expect(kws.some((k) => k.startsWith('DAMAGE'))).toBe(true);
    });

    it('Invincible : immunité blessures au battleground', () => {
        const inv = {
            ...getCardById('11S190')!,
            instanceId: 'inv',
        };
        const battleground = createSite({
            id: 'bg2',
            siteNumber: 1,
            keywords: ['BATTLEGROUND'],
        });
        const G = createGameState({
            currentSiteIndex: 0,
            path: [
                battleground,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
            ],
            players: {
                '0': createPlayerState('0', {
                    currentSiteIndex: 0,
                    fellowshipArea: [
                        createCompanion({
                            id: 'c1',
                            instanceId: 'c1',
                        }),
                    ],
                }),
                '1': createPlayerState('1', { currentSiteIndex: 0 }),
            },
            battlefield: [inv],
        });
        expect(cardCannotTakeWoundsWhile(G, inv)).toBe(true);
    });

    it('Overpowering : +3 vs compagnon résist. ≤3', () => {
        const uruk = {
            ...getCardById('11U197')!,
            instanceId: 'over',
        };
        const weak = createCompanion({
            id: 'weak',
            instanceId: 'weak',
            resistance: 2,
            strength: 4,
        });
        const G = createGameState({
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [weak],
                    burdens: 0,
                }),
                '1': createPlayerState('1'),
            },
            battlefield: [uruk],
            skirmishes: [
                {
                    id: 'sk1',
                    companionId: 'weak',
                    minionIds: ['over'],
                },
            ],
            activeSkirmishId: 'sk1',
        });
        expect(getCalculatedStrength(G, uruk)).toBe(
            (Number(uruk.strength) || 0) + 3
        );
    });
});
