import { describe, expect, it } from 'vitest';
import { parseAbilities } from '../../../scripts/convert/parsers';
import { getCardById } from '../cardsData';
import { applyEventAbility } from '../engine/abilities/playEventAbility';
import { abilityNeedsEffectDesignation } from '../engine/abilities/designation';
import { canPayEventAbility } from '../engine/abilities/playEventAbility';
import {
    chooseRevealBonusTarget,
    chooseRevealBottomOrder,
    confirmPendingReveal,
    revealBonusTargetCandidates,
} from '../logic/pendingReveal';
import { getEffectiveStrength } from '../../utils/cardStats';
import {
    createCompanion,
    createGameState,
    createMinion,
} from './createGameState';
import type { CardState } from '../types';

const ATTUNEMENT_TEXT =
    'Spot an Elf to reveal cards from the top of your draw deck until you reveal a Shadow card. Make an Elf strength +2 for each card revealed. Place the revealed cards in any order on the bottom of your draw deck.';

function fromId(id: string, instanceId: string): CardState {
    const card = getCardById(id);
    if (!card) throw new Error(`Carte introuvable : ${id}`);
    return {
        ...card,
        instanceId,
        attachments: [],
        keywords: [...(card.keywords || [])],
        abilities: card.abilities ? [...card.abilities] : [],
    } as CardState;
}

describe('Starter Bloodlines Arwen — vague 7', () => {
    it('parse 12C16 Concertation', () => {
        expect(parseAbilities(ATTUNEMENT_TEXT, 'Attunement', '12C16')).toEqual([
            expect.objectContaining({
                cost: [
                    {
                        spot: [
                            {
                                count: 1,
                                target: [['ELF']],
                            },
                        ],
                    },
                ],
                effects: [
                    {
                        type: 'REVEAL_OWN_UNTIL',
                        untilKind: 'SHADOW',
                        target: [['ELF']],
                        strengthPerCard: 2,
                        expiresAtPhase: 'SKIRMISH',
                        placeBottomAnyOrder: true,
                    },
                ],
            }),
        ]);
        expect(getCardById('12C16')?.abilities?.length).toBeGreaterThan(0);
    });

    it('révèle jusqu’à l’Ombre, +2 par carte, puis ordre sous la pioche', () => {
        const event = fromId('12C16', 'attune');
        const arwen = fromId('13S9', 'arwen');
        const rumil = fromId('12C22', 'rumil');
        const shot = fromId('13C14', 'shot');
        const city = fromId('13C12', 'city');
        const skulkerDeck = fromId('12C95', 'skulker-deck');
        const leftover = fromId('11C19', 'farewell');
        const orc = createMinion({ id: 'orc', instanceId: 'orc' });
        const G = createGameState({
            battlefield: [orc],
            players: {
                '0': {
                    ...createGameState().players['0']!,
                    fellowshipArea: [arwen, rumil],
                    deck: [shot, city, skulkerDeck, leftover],
                },
            },
            skirmishes: [
                {
                    id: 'sk1',
                    companionId: 'arwen',
                    minionIds: ['orc'],
                },
            ],
            activeSkirmishId: 'sk1',
        });

        expect(canPayEventAbility(G, event, 'skirmish').valid).toBe(true);
        expect(
            abilityNeedsEffectDesignation(G, event, event.abilities![0]!)
        ).toBe(false);

        const arwenStr = getEffectiveStrength(arwen, G);
        const rumilStr = getEffectiveStrength(rumil, G);
        expect(applyEventAbility(G, event, 'skirmish')).toBe(true);
        expect(G.pendingReveal?.cardIds).toEqual(['shot', 'city', 'skulker-deck']);
        expect(G.players['0']!.deck.map((c) => c.instanceId)).toEqual([
            'shot',
            'city',
            'skulker-deck',
            'farewell',
        ]);
        expect(getEffectiveStrength(arwen, G)).toBe(arwenStr);

        expect(confirmPendingReveal(G, '0')).toBe(true);
        expect(G.pendingReveal).toBeDefined();
        expect(confirmPendingReveal(G, '1')).toBe(true);
        expect(G.pendingReveal?.choosingBonusTarget).toBe(true);
        expect(
            revealBonusTargetCandidates(G).map((c) => c.instanceId)
        ).toEqual(expect.arrayContaining(['arwen', 'rumil']));
        expect(getEffectiveStrength(rumil, G)).toBe(rumilStr);

        expect(chooseRevealBonusTarget(G, '0', 'rumil')).toBe(true);
        expect(G.pendingReveal?.ordering).toBe(true);
        expect(getEffectiveStrength(rumil, G)).toBe(rumilStr + 6);
        expect(getEffectiveStrength(arwen, G)).toBe(arwenStr);

        expect(chooseRevealBottomOrder(G, '0', 'skulker-deck')).toBe(true);
        expect(chooseRevealBottomOrder(G, '0', 'shot')).toBe(true);
        expect(G.pendingReveal?.ordering).toBe(true);
        expect(chooseRevealBottomOrder(G, '0', 'city')).toBe(true);
        expect(G.pendingReveal).toBeUndefined();
        expect(G.players['0']!.deck.map((c) => c.instanceId)).toEqual([
            'farewell',
            'skulker-deck',
            'shot',
            'city',
        ]);
    });

    it('première carte Ombre : une seule révélée, pose directe sous la pioche', () => {
        const event = fromId('12C16', 'attune');
        const arwen = fromId('13S9', 'arwen');
        const shadow = fromId('12C95', 'top-shadow');
        const leftover = fromId('13C14', 'shot');
        const G = createGameState({
            players: {
                '0': {
                    ...createGameState().players['0']!,
                    fellowshipArea: [arwen],
                    deck: [shadow, leftover],
                },
            },
        });
        const before = getEffectiveStrength(arwen, G);
        expect(applyEventAbility(G, event, 'skirmish')).toBe(true);
        expect(G.pendingReveal?.cardIds).toEqual(['top-shadow']);
        expect(confirmPendingReveal(G, '0')).toBe(true);
        expect(confirmPendingReveal(G, '1')).toBe(true);
        expect(G.pendingReveal?.choosingBonusTarget).toBe(true);
        expect(chooseRevealBonusTarget(G, '0', 'arwen')).toBe(true);
        expect(G.pendingReveal).toBeUndefined();
        expect(getEffectiveStrength(arwen, G)).toBe(before + 2);
        expect(G.players['0']!.deck.map((c) => c.instanceId)).toEqual([
            'shot',
            'top-shadow',
        ]);
    });

    it('sans Elfe : événement injouable', () => {
        const event = fromId('12C16', 'attune');
        const frodo = createCompanion({
            id: 'frodo',
            instanceId: 'frodo',
            race: 'HOBBIT',
            culture: 'SHIRE',
        });
        const G = createGameState({
            players: {
                '0': {
                    ...createGameState().players['0']!,
                    fellowshipArea: [frodo],
                    deck: [fromId('12C95', 'shadow')],
                },
            },
        });
        expect(canPayEventAbility(G, event, 'skirmish').valid).toBe(false);
    });
});
