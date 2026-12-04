/** Settings for the scheduled jobs. All optional: a job without its settings returns 503. */
export interface JobConfig {
  /** Shared secret the scheduler sends in the x-jobs-key header. */
  jobsKey?: string;
  /** Teams Workflows "post to a channel when a webhook request is received" URL. */
  teamsWebhookUrl?: string;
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
    teamsWebhookUrl: env.TEAMS_WEBHOOK_URL || undefined,
    sendgridApiKey: env.SENDGRID_API_KEY || undefined,
    mailFrom: env.MAIL_FROM || undefined,
    appUrl: (env.APP_URL || 'https://brave-desert-0bd136403.8.azurestaticapps.net').replace(/\/$/, ''),
    fetch: globalThis.fetch,
  };
}
