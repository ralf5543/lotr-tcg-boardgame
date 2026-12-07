import Router from '@koa/router';
import { getDb } from '../db';
import { normalizeEmail } from '../auth/users';
import { readBody, requireUser, type KoaCtx } from '../http';
import {
    acceptContactRequest,
    declineOrCancelContactRequest,
    listContactsForUser,
    removeAcceptedContact,
    requestContactByEmail,
} from './store';

export function createContactsRouter(): Router {
    const router = new Router({ prefix: '/api/contacts' });

    router.get('/', (ctx) => {
        const c = ctx as KoaCtx;
        const user = requireUser(c);
        if (!user) return;
        c.status = 200;
        c.body = listContactsForUser(getDb(), user.id);
    });

    /** Demande d’ami par e-mail exact. */
    router.post('/', (ctx) => {
        const c = ctx as KoaCtx;
        const user = requireUser(c);
        if (!user) return;
        const body = readBody(c);
        const email = normalizeEmail(body.email);
        if (!email) {
            c.status = 400;
            c.body = { error: 'INVALID_EMAIL' };
            return;
        }
        const result = requestContactByEmail(getDb(), user.id, email);
        if (!result.ok) {
            const status =
                result.error === 'NOT_FOUND'
                    ? 404
                    : result.error === 'SELF'
                      ? 400
                      : 409;
            c.status = status;
            c.body = { error: result.error };
            return;
        }
        c.status = 201;
        c.body = { contact: result.contact };
    });

    router.post('/:userId/accept', (ctx) => {
        const c = ctx as KoaCtx;
        const user = requireUser(c);
        if (!user) return;
        const fromUserId = String(c.params.userId || '');
        const result = acceptContactRequest(getDb(), user.id, fromUserId);
        if (!result.ok) {
            c.status =
                result.error === 'FORBIDDEN'
                    ? 403
                    : result.error === 'NOT_PENDING'
                      ? 409
                      : 404;
            c.body = { error: result.error };
            return;
        }
        c.status = 200;
        c.body = { contact: result.contact };
    });

    /** Refuse une demande entrante ou annule une sortante. */
    router.post('/:userId/decline', (ctx) => {
        const c = ctx as KoaCtx;
        const user = requireUser(c);
        if (!user) return;
        const otherUserId = String(c.params.userId || '');
        const result = declineOrCancelContactRequest(
            getDb(),
            user.id,
            otherUserId
        );
        if (!result.ok) {
            c.status =
                result.error === 'FORBIDDEN'
                    ? 403
                    : result.error === 'NOT_PENDING'
                      ? 409
                      : 404;
            c.body = { error: result.error };
            return;
        }
        c.status = 200;
        c.body = { contact: result.contact };
    });

    router.delete('/:userId', (ctx) => {
        const c = ctx as KoaCtx;
        const user = requireUser(c);
        if (!user) return;
        const otherUserId = String(c.params.userId || '');
        const result = removeAcceptedContact(getDb(), user.id, otherUserId);
        if (!result.ok) {
            c.status = result.error === 'NOT_FRIENDS' ? 409 : 404;
            c.body = { error: result.error };
            return;
        }
        c.status = 204;
    });

    return router;
}
