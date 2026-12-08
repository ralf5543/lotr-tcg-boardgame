import Router from '@koa/router';
import { getDb } from '../db';
import { findUserById } from '../auth/users';
import { readBody, requireUser, type KoaCtx } from '../http';
import {
    listDirectMessages,
    markMessagesRead,
    MAX_MESSAGE_LENGTH,
    sendDirectMessage,
} from './store';

export function createMessagesRouter(): Router {
    const router = new Router({ prefix: '/api/messages' });

    router.get('/:userId', (ctx) => {
        const c = ctx as KoaCtx;
        const user = requireUser(c);
        if (!user) return;
        const otherId = String(c.params.userId || '');
        if (!findUserById(getDb(), otherId)) {
            c.status = 404;
            c.body = { error: 'NOT_FOUND' };
            return;
        }
        const result = listDirectMessages(getDb(), user.id, otherId);
        if (!result.ok) {
            c.status = 403;
            c.body = { error: result.error };
            return;
        }
        c.status = 200;
        c.body = { messages: result.messages };
    });

    router.post('/:userId', (ctx) => {
        const c = ctx as KoaCtx;
        const user = requireUser(c);
        if (!user) return;
        const otherId = String(c.params.userId || '');
        if (!findUserById(getDb(), otherId)) {
            c.status = 404;
            c.body = { error: 'NOT_FOUND' };
            return;
        }
        const body = readBody(c);
        const text = typeof body.body === 'string' ? body.body : '';
        const result = sendDirectMessage(getDb(), user.id, otherId, text);
        if (!result.ok) {
            const status =
                result.error === 'NOT_FRIENDS'
                    ? 403
                    : result.error === 'TOO_LONG'
                      ? 400
                      : 400;
            c.status = status;
            c.body = {
                error: result.error,
                ...(result.error === 'TOO_LONG'
                    ? { maxLength: MAX_MESSAGE_LENGTH }
                    : {}),
            };
            return;
        }
        c.status = 201;
        c.body = { message: result.message };
    });

    router.post('/:userId/read', (ctx) => {
        const c = ctx as KoaCtx;
        const user = requireUser(c);
        if (!user) return;
        const otherId = String(c.params.userId || '');
        const result = markMessagesRead(getDb(), user.id, otherId);
        if (!result.ok) {
            c.status = 403;
            c.body = { error: result.error };
            return;
        }
        c.status = 200;
        c.body = { marked: result.marked };
    });

    return router;
}
