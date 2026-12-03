import type { HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { GameError } from '../game/service.js';
import { getPrincipal, type Principal } from './principal.js';

/** Wraps a handler: requires a signed-in user and turns errors into JSON responses. */
export function withUser(
  fn: (user: Principal, req: HttpRequest, ctx: InvocationContext) => Promise<unknown>,
) {
  return async (req: HttpRequest, ctx: InvocationContext): Promise<HttpResponseInit> => {
    const user = getPrincipal(req);
    if (!user) return { status: 401, jsonBody: { error: 'unauthenticated', message: 'Sign in first' } };
    try {
      return { jsonBody: await fn(user, req, ctx), headers: { 'Cache-Control': 'no-store' } };
    } catch (e) {
      if (e instanceof GameError) return { status: e.status, jsonBody: { error: e.code, message: e.message } };
      ctx.error(e);
      return { status: 500, jsonBody: { error: 'server_error', message: 'Something went wrong' } };
    }
  };
}
