import type Application from 'koa';
import koaBody from 'koa-body';
import { getDb } from './db';
import { deleteExpiredSessions } from './auth/sessions';
import { attachUserMiddleware, createAuthRouter } from './auth/routes';
import { createContactsRouter } from './contacts/routes';
import { createDecksRouter } from './decks/routes';
import { createMessagesRouter } from './messages/routes';
import { createPresenceRouter } from './presence/routes';

/**
 * Monte l’API comptes (`/api/auth/…`, `/api/decks/…`, `/api/contacts/…`,
 * `/api/presence/…`, `/api/messages/…`) sur l’app Koa boardgame.io.
 */
export function mountAccountsApi(app: Application): void {
    getDb();
    try {
        deleteExpiredSessions(getDb());
    } catch (err) {
        console.warn('[accounts] nettoyage sessions échoué', err);
    }

    const apiBody = koaBody({
        json: true,
        jsonLimit: '2mb',
        multipart: false,
        urlencoded: true,
        text: false,
    });

    app.use(async (ctx, next) => {
        if (ctx.path.startsWith('/api/')) {
            await apiBody(ctx, next);
            return;
        }
        await next();
    });
    app.use(attachUserMiddleware());

    const authRouter = createAuthRouter();
    app.use(authRouter.routes());
    app.use(authRouter.allowedMethods());

    const decksRouter = createDecksRouter();
    app.use(decksRouter.routes());
    app.use(decksRouter.allowedMethods());

    const contactsRouter = createContactsRouter();
    app.use(contactsRouter.routes());
    app.use(contactsRouter.allowedMethods());

    const presenceRouter = createPresenceRouter();
    app.use(presenceRouter.routes());
    app.use(presenceRouter.allowedMethods());

    const messagesRouter = createMessagesRouter();
    app.use(messagesRouter.routes());
    app.use(messagesRouter.allowedMethods());
}
