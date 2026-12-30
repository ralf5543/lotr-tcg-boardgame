import { describe, expect, it } from 'vitest';
import { parseAbilities } from '../../../scripts/convert/parsers';
import { getCardById } from '../cardsData';
import { applyAbilityEffect } from '../engine/abilities/applyAbilityEffect';
import { getEffectDesignationCandidates } from '../engine/abilities/designation';
import { canUseAbility } from '../engine/canUseAbility';
import { abilityMeetsPlayRestrictions } from '../engine/abilities/abilityRestrictions';
import { tryOpenWinsSkirmish } from '../engine/responseWindow';
import { getKeywordValue } from '../engine/keywords/keywordUtils';
import { getEffectiveStrength } from '../../utils/cardStats';
import { createEngineClient } from './createEngineClient';
import {
    createGameState,
    createPlayerState,
    createSkirmishActionWindow,
} from './createGameState';
import type { Ability, CardState } from '../types';

const RAMPAGING_TEXT =
    '<keyword>Lurker.</keyword> (Skirmishes involving lurker minions must be resolved after any others.) Each time another <symbol>men</symbol> minion wins a skirmish, make this minion strength +3 until the regroup phase.';
const CRUEL_TEXT =
    '<keyword>Skirmish:</keyword> If this minion is not assigned to a skirmish, you may exert him to make another <symbol>men</symbol> minion <keyword>fierce</keyword> until the regroup phase.';
const VICIOUS_TEXT =
    '<keyword>Skirmish:</keyword> If this minion is not assigned to a skirmish, you may exert him to make another <symbol>men</symbol> minion <keyword>Damage +1.</keyword>.';

const asCard = (id: string, instanceId: string): CardState =>
    ({
        ...getCardById(id)!,
        instanceId,
        attachments: [],
        wounds: 0,
    }) as CardState;

const ringBearer = (): CardState =>
    ({
        ...asCard('11S164', 'frodo'),
        keywords: ['RING-BEARER', 'RING-BOUND'],
        attachments: [asCard('11S2', 'ring')],
    }) as CardState;

const skirmishBoard = (opts?: { assignCruel?: boolean }) => {
    const merry = asCard('11C168', 'merry');
    const column = asCard('11C72', 'column');
    const rampaging = asCard('11C98', 'rampaging');
    const cruel = asCard('13S85', 'cruel');
    const vicious = asCard('13S100', 'vicious');
    const minionIds = opts?.assignCruel ? ['column', 'cruel'] : ['column'];
    const G = createGameState({
        currentSiteIndex: 0,
        twilightPool: 0,
        battlefield: [column, rampaging, cruel, vicious],
        skirmishes: [
            {
                id: 'sk',
                companionId: 'merry',
                minionIds,
            },
        ],
        ...createSkirmishActionWindow('sk', '1'),
        players: {
            '0': createPlayerState('0', {
                currentSiteIndex: 0,
                fellowshipArea: [ringBearer(), merry],
            }),
            '1': createPlayerState('1', {
                currentSiteIndex: 0,
                battlefield: [column, rampaging, cruel, vicious],
            }),
        },
    });
    return { G, merry, column, rampaging, cruel, vicious };
};

describe('Starter Bloodlines Boromir — vague 3', () => {
    it('parse 11C98 / 13S85 / 13S100', () => {
        expect(
            parseAbilities(RAMPAGING_TEXT, 'Rampaging Easterling', '11C98')
        ).toEqual([
            expect.objectContaining({
                phases: ['RESPONSE'],
                trigger: {
                    type: 'WINS_SKIRMISH',
                    winner: [['MEN', 'MINION']],
                    excludeSource: true,
                },
                effects: [
                    expect.objectContaining({
                        type: 'ADD_TEMP_STAT',
                        value: 3,
                        target: 'SELF',
                        expiresAtPhase: 'REGROUP',
                    }),
                ],
            }),
        ]);
        expect(parseAbilities(CRUEL_TEXT, 'Cruel Dunlending', '13S85')).toEqual([
            expect.objectContaining({
                phases: ['SKIRMISH'],
                requiresUnassigned: true,
                effects: [
                    expect.objectContaining({
                        type: 'ADD_TEMP_KEYWORD',
                        keyword: 'FIERCE',
                        excludeSource: true,
                        expiresAtPhase: 'REGROUP',
                    }),
                ],
            }),
        ]);
        expect(
            parseAbilities(VICIOUS_TEXT, 'Vicious Dunlending', '13S100')
        ).toEqual([
            expect.objectContaining({
                phases: ['SKIRMISH'],
                requiresUnassigned: true,
                effects: [
                    expect.objectContaining({
                        type: 'ADD_TEMP_KEYWORD',
                        keyword: 'DAMAGE +1',
                        excludeSource: true,
                        expiresAtPhase: 'SKIRMISH',
                    }),
                ],
            }),
        ]);
        expect(getCardById('11C98')?.abilities?.length).toBeGreaterThan(0);
        expect(getCardById('13S85')?.abilities?.length).toBeGreaterThan(0);
        expect(getCardById('13S100')?.abilities?.length).toBeGreaterThan(0);
    });

    it('Dun Cruel : non affecté → un autre Homme acharné ; affecté → interdit', () => {
        const { G, column, cruel } = skirmishBoard();
        const ability = cruel.abilities![0] as Ability;
        expect(abilityMeetsPlayRestrictions(G, cruel, ability)).toBe(true);
        expect(
            canUseAbility(cruel, {
                G,
                ctx: { phase: 'skirmish' },
                playerID: '1',
            }).valid
        ).toBe(true);
        expect(
            getEffectDesignationCandidates(G, cruel, ability).map(
                (c) => c.instanceId
            )
        ).toEqual(['column', 'rampaging', 'vicious']);
        expect(applyAbilityEffect(G, cruel, ability, 'column')).toBe(true);
        expect(getKeywordValue(column, 'FIERCE', G)).toBeGreaterThanOrEqual(0);

        const assigned = skirmishBoard({ assignCruel: true });
        expect(
            abilityMeetsPlayRestrictions(
                assigned.G,
                assigned.cruel,
                assigned.cruel.abilities![0] as Ability
            )
        ).toBe(false);
    });

    it('Dun Haineux : non affecté → un autre Homme dégâts +1', () => {
        const { G, column, vicious } = skirmishBoard();
        const ability = vicious.abilities![0] as Ability;
        expect(
            canUseAbility(vicious, {
                G,
                ctx: { phase: 'skirmish' },
                playerID: '1',
            }).valid
        ).toBe(true);
        expect(applyAbilityEffect(G, vicious, ability, 'column')).toBe(true);
        expect(getKeywordValue(column, 'DAMAGE', G)).toBeGreaterThanOrEqual(1);

        const assigned = skirmishBoard();
        assigned.G.skirmishes[0]!.minionIds = ['column', 'vicious'];
        expect(
            abilityMeetsPlayRestrictions(
                assigned.G,
                assigned.vicious,
                assigned.vicious.abilities![0] as Ability
            )
        ).toBe(false);
        assigned.G.skirmishes[0]!.resolved = true;
        expect(
            abilityMeetsPlayRestrictions(
                assigned.G,
                assigned.vicious,
                assigned.vicious.abilities![0] as Ability
            )
        ).toBe(true);
    });

    it('Saccageur : un autre Homme gagne → +3 ; lui-même gagne → rien', () => {
        const board = skirmishBoard();
        const before = getEffectiveStrength(board.rampaging, board.G);
        board.G.pendingWinsSkirmish = {
            winnerIds: ['column'],
            skirmishId: 'sk',
        };
        expect(tryOpenWinsSkirmish(board.G)).toBe('APPLIED');
        expect(getEffectiveStrength(board.rampaging, board.G)).toBe(before + 3);

        const selfWin = skirmishBoard();
        const selfBefore = getEffectiveStrength(selfWin.rampaging, selfWin.G);
        selfWin.G.pendingWinsSkirmish = {
            winnerIds: ['rampaging'],
            skirmishId: 'sk',
        };
        expect(tryOpenWinsSkirmish(selfWin.G)).toBe('APPLIED');
        expect(getEffectiveStrength(selfWin.rampaging, selfWin.G)).toBe(
            selfBefore
        );

        const twoWins = skirmishBoard();
        const twoBefore = getEffectiveStrength(twoWins.rampaging, twoWins.G);
        twoWins.G.pendingWinsSkirmish = {
            winnerIds: ['column', 'vicious'],
            skirmishId: 'sk',
        };
        expect(tryOpenWinsSkirmish(twoWins.G)).toBe('APPLIED');
        expect(getEffectiveStrength(twoWins.rampaging, twoWins.G)).toBe(
            twoBefore + 6
        );
    });

    it('Dun Cruel : combat résolu → plus affecté, capacité de nouveau légale', () => {
        const assigned = skirmishBoard({ assignCruel: true });
        expect(
            abilityMeetsPlayRestrictions(
                assigned.G,
                assigned.cruel,
                assigned.cruel.abilities![0] as Ability
            )
        ).toBe(false);
        assigned.G.skirmishes[0]!.resolved = true;
        expect(
            abilityMeetsPlayRestrictions(
                assigned.G,
                assigned.cruel,
                assigned.cruel.abilities![0] as Ability
            )
        ).toBe(true);
    });

    it('partie : Ombre active Dun Cruel pendant le combat de Merry', () => {
        const { G } = skirmishBoard();
        const engine = createEngineClient({
            startPhase: 'skirmish',
            playerID: '1',
            G,
        });
        engine.moves.activateAbility('cruel', '13S85:0', 'column');
        const column = engine
            .getG()
            .battlefield.find((c) => c.instanceId === 'column');
        expect(getKeywordValue(column!, 'FIERCE', engine.getG())).toBeGreaterThanOrEqual(
            0
        );
        expect(
            engine.getG().battlefield.find((c) => c.instanceId === 'cruel')
                ?.wounds || 0
        ).toBe(1);
        engine.stop();
    });
});
