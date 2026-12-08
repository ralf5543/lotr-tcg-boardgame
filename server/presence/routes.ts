import Router from '@koa/router';
import { getDb } from '../db';
import { requireUser, type KoaCtx } from '../http';
import { touchLastSeen } from './store';

export function createPresenceRouter(): Router {
    const router = new Router({ prefix: '/api/presence' });

    router.post('/ping', (ctx) => {
        const c = ctx as KoaCtx;
        const user = requireUser(c);
        if (!user) return;
        touchLastSeen(getDb(), user.id);
        c.status = 204;
    });

    return router;
}
