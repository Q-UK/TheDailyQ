import type { JobConfig } from './config.js';
import type { RenderedEmail } from './emailTemplate.js';

/** Sends one email through SendGrid's v3 API. Throws on failure. */
export async function sendEmail(cfg: JobConfig, to: { email: string; name: string }, mail: RenderedEmail): Promise<void> {
  const res = await cfg.fetch('https://api.sendgrid.com/v3/mail/send', {
    method: 'POST',
    headers: { Authorization: `Bearer ${cfg.sendgridApiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      personalizations: [{ to: [to] }],
      from: { email: cfg.mailFrom, name: 'The Daily Q' },
      subject: mail.subject,
      content: [
        { type: 'text/plain', value: mail.text },
        { type: 'text/html', value: mail.html },
      ],
      categories: ['monthly-report'],
      // Internal email: no link rewriting or tracking pixels.
      tracking_settings: { click_tracking: { enable: false, enable_text: false }, open_tracking: { enable: false } },
    }),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`SendGrid returned ${res.status}: ${detail.slice(0, 300)}`);
  }
}
