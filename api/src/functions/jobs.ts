import { app, type HttpRequest, type HttpResponseInit, type InvocationContext } from '@azure/functions';
import { createHash, timingSafeEqual } from 'node:crypto';
import { gameDeps } from '../game/deps.js';
import { GameError, refreshNames } from '../game/service.js';
import { jobConfig } from '../jobs/config.js';
import { previewMonthlyEmail, runMonthlyReport, runReminder } from '../jobs/jobs.js';

const digest = (s: string) => createHash('sha256').update(s).digest();

/**
 * Jobs are called by the scheduler (Logic Apps), not by signed-in users, so the
 * SWA route allows anonymous access and this checks a shared key instead.
 */
function withJobKey(fn: (req: HttpRequest) => Promise<HttpResponseInit>) {
  return async (req: HttpRequest, ctx: InvocationContext): Promise<HttpResponseInit> => {
    const expected = jobConfig().jobsKey;
    if (!expected || expected.length < 32) return { status: 503, jsonBody: { error: 'not_configured', message: 'Jobs are not configured here' } };
    const given = req.headers.get('x-jobs-key') ?? '';
    if (!timingSafeEqual(digest(given), digest(expected))) return { status: 403, jsonBody: { error: 'forbidden' } };
    try {
      const res = await fn(req);
      ctx.log(`Job ${req.url}: ${JSON.stringify(res.jsonBody ?? res.status ?? 200)}`);
      return res;
    } catch (e) {
      if (e instanceof GameError) return { status: e.status, jsonBody: { error: e.code, message: e.message } };
      ctx.error(e);
      return { status: 500, jsonBody: { error: 'job_failed', message: (e as Error).message } };
    }
  };
}

app.http('jobReminder', {
  methods: ['POST'],
  authLevel: 'anonymous',
  route: 'jobs/reminder',
  handler: withJobKey(async () => ({ jsonBody: await runReminder(gameDeps(), jobConfig()) })),
});

app.http('jobMonthlyReport', {
  methods: ['POST'],
  authLevel: 'anonymous',
  route: 'jobs/monthly-report',
  handler: withJobKey(async (req) => ({ jsonBody: await runMonthlyReport(gameDeps(), jobConfig(), req.query.get('month')) })),
});

app.http('jobRefreshNames', {
  methods: ['POST'],
  authLevel: 'anonymous',
  route: 'jobs/refresh-names',
  handler: withJobKey(async () => ({ jsonBody: await refreshNames(gameDeps()) })),
});

app.http('jobMonthlyPreview', {
  methods: ['GET'],
  authLevel: 'anonymous',
  route: 'jobs/monthly-report/preview',
  handler: withJobKey(async (req) => {
    const mail = await previewMonthlyEmail(gameDeps(), jobConfig(), req.query.get('month') ?? '', req.query.get('user'));
    return { body: mail.html, headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Subject': encodeURIComponent(mail.subject) } };
  }),
});
