export interface BotConfig {
  appId: string;
  appSecret: string;
  /** Only this tenant's Teams users are served. */
  tenantId: string;
}

/** Settings for the scheduled jobs and the Teams bot. All optional: a job without its settings returns 503. */
export interface JobConfig {
  /** Shared secret the scheduler sends in the x-jobs-key header. */
  jobsKey?: string;
  /** The Daily Q Teams bot (Entra app registration used by the Azure Bot resource). */
  bot?: BotConfig;
  sendgridApiKey?: string;
  /** Sender address, verified in SendGrid. */
  mailFrom?: string;
  /** Link to the game, used in messages. */
  appUrl: string;
  fetch: typeof fetch;
}

export function jobConfig(env: Record<string, string | undefined> = process.env): JobConfig {
  return {
    jobsKey: env.JOBS_KEY || undefined,
    bot:
      env.BOT_APP_ID && env.BOT_APP_SECRET && env.BOT_TENANT_ID
        ? { appId: env.BOT_APP_ID, appSecret: env.BOT_APP_SECRET, tenantId: env.BOT_TENANT_ID }
        : undefined,
    sendgridApiKey: env.SENDGRID_API_KEY || undefined,
    mailFrom: env.MAIL_FROM || undefined,
    appUrl: (env.APP_URL || 'https://brave-desert-0bd136403.8.azurestaticapps.net').replace(/\/$/, ''),
    fetch: globalThis.fetch,
  };
}
