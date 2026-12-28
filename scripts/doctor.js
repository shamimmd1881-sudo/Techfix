'use strict';
// Checks every setting without starting the bot.
require('dotenv').config({ quiet: true });
const { loadConfig } = require('../src/config');

const ok = m => console.log(`✅ ${m}`);
const warn = m => console.log(`⚠️  ${m}`);
let failed = false;
const fail = m => { failed = true; console.log(`❌ ${m}`); };

(async () => {
  let config;
  try { config = loadConfig(); ok('প্রয়োজনীয় সেটিং পড়া গেছে'); }
  catch (e) { fail(e.message); process.exit(1); }

  try {
    const TelegramBot = require('node-telegram-bot-api').default;
    const me = await new TelegramBot(config.botToken).getMe();
    ok(`Telegram bot: @${me.username}`);
  } catch (e) { fail(`Telegram: ${e.message} (token ঠিক আছে?)`); }

  config.adminChatId ? ok('ADMIN_TELEGRAM_CHAT_ID আছে') : warn('ADMIN_TELEGRAM_CHAT_ID নেই — বটে /start লিখে ID নিন');

  try {
    const db = require('../src/firebase').initFirestore();
    await db.collection('bot_state').doc('admin').get();
    ok('Firestore সংযোগ ঠিক আছে');
  } catch (e) { fail(`Firebase: ${e.message}`); }

  if (!config.smtp) warn('SMTP সেট করা নেই — ইমেইল যাবে না');
  else {
    const mailer = require('../src/mailer').createMailer(config);
    await mailer.verify();
    mailer.state === 'ok' ? ok('SMTP ঠিক আছে') : fail('SMTP সংযোগ হয়নি');
  }
  process.exit(failed ? 1 : 0);
})();
