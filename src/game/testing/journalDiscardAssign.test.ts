import { describe, expect, it } from 'vitest';
import { discardCardFromPlay } from '../../utils/discardCardFromPlay';
import { formatJournalEntry } from '../logic/journal';
import { checkAssignmentProgress } from '../logic/assignment';
import {
    assignMinion,
    passShadowAssignment,
} from '../moves/assignmentMoves';
import {
    createCompanion,
    createGameState,
    createMinion,
    createPlayerState,
} from './createGameState';

describe('journal — défausse et affectation', () => {
    it('défausse en jeu → ligne journal', () => {
        const condition = {
            ...createCompanion({
                id: 'cond',
                instanceId: 'cond-1',
                title: 'Contes pervertis',
            }),
            type: 'CONDITION' as const,
            kind: 'SHADOW' as const,
        };
        const G = createGameState({
            players: {
                '0': createPlayerState('0'),
                '1': createPlayerState('1', { supportArea: [condition] }),
            },
        });
        expect(discardCardFromPlay(G, condition)).toBe(true);
        expect(G.journalLog?.some((e) => /Contes pervertis.*défauss/i.test(
            formatJournalEntry(e, '0')
        ))).toBe(true);
    });

    it('affectation → ligne journal', () => {
        const frodo = createCompanion({
            id: 'frodo',
            instanceId: 'frodo',
            title: 'Frodo',
            i18n: { fr: { title: 'Frodo' }, en: { title: 'Frodo' } },
        });
        const orc = createMinion({
            id: 'orc',
            instanceId: 'orc',
            title: 'Orque',
            i18n: { fr: { title: 'Orque' }, en: { title: 'Orc' } },
        });
        const G = createGameState({
            assignmentStep: 'FP_ASSIGN',
            battlefield: [orc],
            players: {
                '0': createPlayerState('0', { fellowshipArea: [frodo] }),
                '1': createPlayerState('1'),
            },
        });
        const result = assignMinion(
            {
                G,
                ctx: { phase: 'assignment' } as never,
                playerID: '0',
                events: {},
            } as never,
            'orc',
            'frodo'
        );
        expect(result).not.toBe('INVALID_MOVE');
        expect(
            G.journalLog?.some((e) =>
                /Orque.*affecté.*Frodo/i.test(formatJournalEntry(e, '0'))
            )
        ).toBe(true);
    });

    it('deux compagnons même id imprimé → affectations distinctes', () => {
        const frodoA = createCompanion({
            id: '11S164',
            instanceId: 'frodo-a',
            title: 'Frodo',
        });
        const frodoB = createCompanion({
            id: '11S164',
            instanceId: 'frodo-b',
            title: 'Frodo',
        });
        const orc1 = createMinion({ id: 'orc', instanceId: 'orc-1' });
        const orc2 = createMinion({ id: 'orc', instanceId: 'orc-2' });
        const G = createGameState({
            assignmentStep: 'FP_ASSIGN',
            battlefield: [orc1, orc2],
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [frodoA, frodoB],
                }),
                '1': createPlayerState('1'),
            },
        });
        const ctx = {
            G,
            ctx: { phase: 'assignment' } as never,
            playerID: '0',
            events: {},
        } as never;

        expect(assignMinion(ctx, 'orc-1', '11S164')).toBe('INVALID_MOVE');
        expect(assignMinion(ctx, 'orc-1', 'frodo-a')).not.toBe('INVALID_MOVE');
        expect(assignMinion(ctx, 'orc-2', 'frodo-b')).not.toBe('INVALID_MOVE');

        expect(G.skirmishes).toHaveLength(2);
        expect(
            G.skirmishes.find((s) => s.companionId === 'frodo-a')?.minionIds
        ).toEqual(['orc-1']);
        expect(
            G.skirmishes.find((s) => s.companionId === 'frodo-b')?.minionIds
        ).toEqual(['orc-2']);
    });

    it('fin d’affectation → journal seulement, pas de récit bandeau', () => {
        const frodo = createCompanion({ id: 'frodo', instanceId: 'frodo' });
        const orc = createMinion({ id: 'orc', instanceId: 'orc' });
        const G = createGameState({
            assignmentStep: 'FP_ASSIGN',
            battlefield: [orc],
            skirmishes: [
                {
                    id: 'skirmish_frodo',
                    companionId: 'frodo',
                    minionIds: ['orc'],
                },
            ],
            players: {
                '0': createPlayerState('0', { fellowshipArea: [frodo] }),
                '1': createPlayerState('1'),
            },
        });
        let ended = false;
        checkAssignmentProgress(
            G,
            { phase: 'assignment' } as never,
            { endPhase: () => { ended = true; } }
        );
        expect(ended).toBe(true);
        expect(G.assignmentStep).toBe('COMPLETED');
        expect(G.statusMessage).toBe('');
        expect(G.statusNotice).toBeNull();
        expect(
            G.journalLog?.some((e) => e.notice?.key === 'ASSIGNMENT_DONE')
        ).toBe(true);

        const G2 = createGameState({
            assignmentStep: 'SHADOW_ASSIGN',
            fpPlayerId: '0',
            battlefield: [createMinion({ id: 'leftover', instanceId: 'l1' })],
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [createCompanion({ id: 'c1' })],
                }),
                '1': createPlayerState('1'),
            },
        });
        passShadowAssignment({
            G: G2,
            ctx: { phase: 'assignment' } as never,
            playerID: '1',
            events: {},
        } as never);
        expect(G2.assignmentStep).toBe('COMPLETED');
        expect(G2.statusMessage).toBe('');
        expect(G2.statusNotice).toBeNull();
    });
});


// appended wrongly - ignore
