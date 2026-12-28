'use strict';
// Wires the parts together and handles start-up and shutdown.
const http = require('node:http');
const TelegramBot = require('node-telegram-bot-api').default;
const log = require('./logger');
const { loadConfig } = require('./config');
const { initFirestore } = require('./firebase');
const { createStore } = require('./store');
const { createMailer } = require('./mailer');
const { registerHandlers } = require('./handlers');
const { startWatchers } = require('./watchers');
const { startMaintenance } = require('./maintenance');
const { COMMANDS } = require('./menu');

function formatUptime(seconds) {
  const d = Math.floor(seconds / 86400), h = Math.floor(seconds / 3600) % 24, m = Math.floor(seconds / 60) % 60;
  return `${d} দিন ${h} ঘণ্টা ${m} মিনিট`;
}

async function start() {
  const config = loadConfig();
  const store = createStore(initFirestore());
  const mailer = createMailer(config);
  const bot = new TelegramBot(config.botToken, {
    polling: false,
    ...(config.telegramApiUrl && { baseApiUrl: config.telegramApiUrl })
  });

  const notify = async (text, extra = {}) => {
    if (!config.adminChatId) {
      log.warn('telegram', 'ADMIN_TELEGRAM_CHAT_ID is not set; notification skipped');
      return null;
    }
    return bot.sendMessage(config.adminChatId, text, { parse_mode: 'HTML', ...extra });
  };

  const health = async () => ({
    uptime: formatUptime(process.uptime()),
    smtp: mailer.state,
    firestore: await store.db.collection('bot_state').doc('admin').get().then(() => true, () => false)
  });

  // Small health endpoint for the host or an uptime check; it exposes no data.
  const server = http.createServer((req, res) => {
    const ok = req.url === '/health' || req.url === '/';
    res.writeHead(ok ? 200 : 404, { 'content-type': 'application/json' });
    res.end(JSON.stringify(ok ? { ok: true, service: 'techfix-telegram-bridge' } : { ok: false }));
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(config.port, '0.0.0.0', resolve);
  });
  log.info('http', `listening on port ${config.port}`);

  let lastPollingLog = 0;
  bot.on('polling_error', e => {
    if (Date.now() - lastPollingLog < 60000) return;
    lastPollingLog = Date.now();
    log.error('polling', /409/.test(e.message)
      ? 'another copy of this bot is running with the same token (brief during a redeploy is normal)'
      : e.message);
  });

  await store.loadActiveChat();
  registerHandlers({ bot, store, mailer, config, health });
  await bot.startPolling();
  const stopWatchers = startWatchers({ store, mailer, notify });
  const stopMaintenance = startMaintenance({ store, config, notify });

  // Telegram's "/" menu, shown to the admin only.
  if (config.adminChatId) {
    bot.setMyCommands(COMMANDS, { scope: { type: 'chat', chat_id: config.adminChatId } })
      .catch(e => log.warn('telegram', `could not set command menu: ${e.message}`));
  }
  mailer.verify();
  log.info('bridge', 'ready: Telegram and Firestore listeners active');

  let stopping = false;
  const shutdown = async signal => {
    if (stopping) return;
    stopping = true;
    log.info('bridge', `${signal} received, shutting down`);
    setTimeout(() => process.exit(0), 8000).unref();
    stopMaintenance();
    stopWatchers();
    await bot.stopPolling().catch(e => log.error('polling', e.message));
    server.close(() => process.exit(0));
    server.closeAllConnections();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('unhandledRejection', e => log.error('unhandled', e?.message || e));
}

module.exports = { start };
