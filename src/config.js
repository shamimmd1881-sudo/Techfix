'use strict';
const env = process.env;
const str = (key, fallback = '') => String(env[key] ?? '').trim() || fallback;

// Guards against a typo such as RETENTION_DAYS=0, which would delete everything.
function days(key, fallback) {
  const raw = str(key);
  if (!raw) return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 1) throw new Error(`${key} must be a number >= 1 (got "${raw}")`);
  return n;
}

function loadConfig() {
  const config = {
    port: Number(str('PORT', '3000')),
    botToken: str('TELEGRAM_BOT_TOKEN'),
    adminChatId: str('ADMIN_TELEGRAM_CHAT_ID'),
    telegramApiUrl: str('TELEGRAM_API_URL'), // only used by tests
    trackUrl: str('TRACK_URL', 'https://techfix24.netlify.app/appointment#trackAppointmentPanel'),
    smtp: null,
    autoCancelDays: days('AUTO_CANCEL_DAYS', 5),
    retentionDays: days('RETENTION_DAYS', 30)
  };
  if (str('SMTP_HOST') && str('SMTP_USER') && str('SMTP_PASS')) {
    const port = Number(str('SMTP_PORT', '465'));
    config.smtp = {
      host: str('SMTP_HOST'),
      port,
      secure: str('SMTP_SECURE', port === 465 ? 'true' : 'false') === 'true',
      user: str('SMTP_USER'),
      pass: env.SMTP_PASS,
      from: str('MAIL_FROM', str('SMTP_USER'))
    };
  }
  if (!config.botToken) throw new Error('Missing TELEGRAM_BOT_TOKEN (set it in .env or in the Northflank environment variables)');
  return config;
}

module.exports = { loadConfig };
