'use strict';
// Everything the admin does in Telegram.
const log = require('./logger');
const views = require('./views');
const { esc, clean } = require('./format');
const { BUTTONS, keyboard, helpText } = require('./menu');

function registerHandlers({ bot, store, mailer, config, health }) {
  let renameChatId = null;     // waiting for a new visitor name
  let pendingBroadcast = null; // waiting for confirmation

  const isAdmin = chatId => !!config.adminChatId && String(chatId) === config.adminChatId;
  const html = (chatId, text, extra = {}) => bot.sendMessage(chatId, text, { parse_mode: 'HTML', ...extra });

  // Edits the tapped message, or sends a new one if Telegram refuses the edit.
  async function show(chatId, messageId, view) {
    const opts = { parse_mode: 'HTML', reply_markup: view.reply_markup };
    if (!messageId) return bot.sendMessage(chatId, view.text, opts);
    return bot.editMessageText(view.text, { chat_id: chatId, message_id: messageId, ...opts })
      .catch(e => (/not modified/i.test(e.message) ? null : bot.sendMessage(chatId, view.text, opts)));
  }

  const showChats = async (chatId, messageId) => show(chatId, messageId, views.chatList(await store.listChats()));
  const showAppointments = async (chatId, messageId) =>
    show(chatId, messageId, views.appointmentList(await store.openAppointments()));

  async function showChat(chatId, messageId, id) {
    const chat = await store.getChat(id);
    await show(chatId, messageId, chat ? views.chatDetail(chat) : {
      text: '⚠️ এই চ্যাটটি আর নেই।',
      reply_markup: { inline_keyboard: [[views.button('⬅️ লিস্টে ফিরুন', 'cl:list')]] }
    });
  }

  async function showStatus(chatId) {
    const s = await health();
    const smtp = { ok: '✅ ঠিক আছে', error: '❌ সমস্যা (লগ দেখুন)', off: '⚠️ সেট করা নেই', checking: '⏳ যাচাই হচ্ছে' }[s.smtp];
    const active = store.activeChatId && await store.getChat(store.activeChatId);
    await html(chatId,
      `📊 <b>বট স্ট্যাটাস</b>\n\n` +
      `চালু আছে: ${s.uptime}\n` +
      `Firestore: ${s.firestore ? '✅' : '❌'}\n` +
      `ইমেইল (SMTP): ${smtp}\n` +
      `মেসেজিং মোড: ${active ? esc(active.displayName) : 'বন্ধ'}`);
  }

  const commands = {
    async start(chatId) {
      if (isAdmin(chatId)) return html(chatId, `✅ TechFix বট চালু আছে।\n\n${helpText}`, { reply_markup: keyboard });
      if (config.adminChatId) return bot.sendMessage(chatId, 'This is a private bot.');
      return html(chatId, `আপনার chat ID: <code>${esc(chatId)}</code>\n\nএটা <code>ADMIN_TELEGRAM_CHAT_ID</code>-এ বসিয়ে সার্ভিস restart করুন।`);
    },
    help: chatId => html(chatId, helpText, { reply_markup: keyboard }),
    chats: chatId => showChats(chatId),
    appointments: chatId => showAppointments(chatId),
    status: async (chatId, arg, msg) => {
      // Bare /status reports on the bot; with a value it updates the replied-to appointment.
      if (!arg) return showStatus(chatId);
      const replied = msg.reply_to_message;
      const target = replied && await store.replyTarget(replied.message_id);
      if (!target || target.type !== 'appointment') throw new Error('Appointment নোটিফিকেশনে Reply করে /status লিখুন, অথবা /appointments ব্যবহার করুন।');
      const a = await store.setStatus(target.id, arg);
      return html(chatId, `✅ ${esc(a.referenceNumber || a.id)} → <b>${a.status}</b>`);
    },
    stopchat: async chatId => {
      await store.setActiveChat(null);
      return bot.sendMessage(chatId, '🛑 মেসেজিং মোড বন্ধ।');
    },
    cancel: async chatId => {
      pendingBroadcast = null;
      return bot.sendMessage(chatId, '❎ বাতিল করা হয়েছে।');
    },
    broadcast: async (chatId, arg) => {
      if (!arg) return html(chatId, 'লেখাসহ পাঠান: <code>/broadcast আজ আমরা বন্ধ</code>');
      pendingBroadcast = clean(arg, 1500);
      return html(chatId, `📣 <b>সব ভিজিটরকে পাঠাবেন?</b>\n\n${esc(pendingBroadcast)}`, {
        reply_markup: { inline_keyboard: [[views.button('✅ পাঠান', 'bc:yes'), views.button('❌ না', 'bc:no')]] }
      });
    }
  };
  const byButton = {
    [BUTTONS.chats]: 'chats', [BUTTONS.appointments]: 'appointments', [BUTTONS.status]: 'status', [BUTTONS.help]: 'help'
  };

  async function onPlainText(chatId, msg, text) {
    if (renameChatId) {
      const id = renameChatId;
      renameChatId = null;
      await store.updateChat(id, { adminAlias: text.slice(0, 60) });
      return html(chatId, `✅ নতুন নাম: <b>${esc(text.slice(0, 60))}</b>`);
    }
    const replied = msg.reply_to_message;
    const target = replied && await store.replyTarget(replied.message_id);
    if (target?.type === 'livechat') {
      await store.sendToVisitor(target.id, text);
      return bot.sendMessage(chatId, '✅ ভিজিটরকে পাঠানো হয়েছে।');
    }
    if (target?.type === 'contact') {
      if (!target.email) throw new Error('এই contact-এর কোনো ইমেইল নেই।');
      await mailer.send({ to: target.email, subject: target.subject ? `Re: ${target.subject}` : 'Reply from TechFix', text });
      await store.saveContactReply(target.id, text);
      return bot.sendMessage(chatId, `✅ ইমেইল পাঠানো হয়েছে: ${target.email}`);
    }
    if (target?.type === 'appointment') {
      return bot.sendMessage(chatId, 'ℹ️ Appointment-এর status বদলাতে বাটন চাপুন বা /status Contacted লিখুন।');
    }
    // A reply to anything that is not a mapped notification is never
    // forwarded silently to whichever visitor happens to be selected.
    if (store.activeChatId && !replied) {
      const chat = await store.getChat(store.activeChatId);
      await store.sendToVisitor(store.activeChatId, text);
      return bot.sendMessage(chatId, `✅ পাঠানো হয়েছে → ${chat?.displayName || 'Guest'}`);
    }
    return bot.sendMessage(chatId, '⚠️ কাকে পাঠাবেন বুঝতে পারিনি। 💬 চ্যাট চেপে একজনকে বেছে নিন।', { reply_markup: keyboard });
  }

  bot.on('message', async msg => {
    const chatId = msg.chat.id;
    const raw = msg.text;
    if (!raw) return;
    const match = raw.match(/^\/([a-z_]+)(?:@\w+)?(?:\s+([\s\S]*))?$/i);
    const name = match ? match[1].toLowerCase() : byButton[raw];
    if (!isAdmin(chatId) && name !== 'start') return;
    try {
      if (name || raw.startsWith('/')) {
        renameChatId = null; // any command abandons a half-finished rename
        if (!commands.hasOwnProperty(name)) return await html(chatId, `❓ এই কমান্ড নেই।\n\n${helpText}`);
        return await commands[name](chatId, match?.[2]?.trim(), msg);
      }
      await onPlainText(chatId, msg, clean(raw, 2000));
    } catch (e) {
      log.error('message', e.message);
      await bot.sendMessage(chatId, `❌ ${e.message}`).catch(() => {});
    }
  });

  const callbacks = [
    [/^cl:list$/, (c, m) => showChats(c, m)],
    [/^cl:o:(.+)$/, (c, m, id) => showChat(c, m, id)],
    [/^cl:([pu]):(.+)$/, async (c, m, op, id) => {
      await store.updateChat(id, { pinned: op === 'p' });
      await showChat(c, m, id);
    }],
    [/^cl:r:(.+)$/, async (c, m, id) => {
      renameChatId = id;
      await bot.sendMessage(c, '✏️ নতুন নাম লিখে পাঠান (/cancel দিয়ে বাতিল):');
    }],
    [/^cl:m:(.+)$/, async (c, m, id) => {
      const chat = await store.getChat(id);
      if (!chat) throw new Error('এই চ্যাটটি আর নেই।');
      renameChatId = null;
      await store.setActiveChat(id);
      await store.updateChat(id, { unread: false });
      await html(c, `🗒 <b>${esc(chat.displayName)}</b>-এর কথোপকথন:\n\n${esc(await store.chatHistory(id))}`);
      await html(c, `✍️ এখন যা লিখবেন <b>${esc(chat.displayName)}</b> পাবে। থামাতে /stopchat`);
    }],
    [/^cl:d:(.+)$/, (c, m, id) => show(c, m, {
      text: '⚠️ চ্যাটটি ডিলিট করবেন? ফেরানো যাবে না।',
      reply_markup: { inline_keyboard: [[views.button('✅ হ্যাঁ', `cl:dy:${id}`), views.button('❌ না', `cl:o:${id}`)]] }
    })],
    [/^cl:dy:(.+)$/, async (c, m, id) => {
      await store.deleteChat(id);
      await show(c, m, { text: '🗑 ডিলিট হয়েছে।', reply_markup: { inline_keyboard: [[views.button('⬅️ লিস্টে ফিরুন', 'cl:list')]] } });
    }],
    [/^ap:list$/, (c, m) => showAppointments(c, m)],
    [/^ap:o:(.+)$/, async (c, m, id) => {
      const a = await store.getAppointment(id);
      if (!a) throw new Error('এই অ্যাপয়েন্টমেন্টটি আর নেই।');
      const markup = views.appointmentKeyboard(id);
      markup.inline_keyboard.push([views.button('⬅️ লিস্টে ফিরুন', 'ap:list')]);
      await show(c, m, { text: views.appointmentText(a, '📅 <b>Appointment</b>'), reply_markup: markup });
    }],
    // Cancelling e-mails the customer, so it asks first.
    [/^ap:x:(.+)$/, (c, m, id) => html(c, '⚠️ অ্যাপয়েন্টমেন্ট বাতিল করবেন? কাস্টমার ইমেইল পাবে।', {
      reply_markup: { inline_keyboard: [[views.button('✅ হ্যাঁ, বাতিল', `ap:s:Cancelled:${id}`), views.button('❌ না', 'bc:close')]] }
    })],
    [/^ap:s:(\w+):(.+)$/, async (c, m, status, id) => {
      const a = await store.setStatus(id, status);
      await html(c, `✅ ${esc(a.referenceNumber || a.id)} → <b>${a.status}</b>`);
    }],
    [/^bc:yes$/, async (c, m) => {
      const text = pendingBroadcast;
      pendingBroadcast = null; // taken before sending so a double tap sends once
      if (!text) throw new Error('পাঠানোর কিছু নেই। আবার /broadcast লিখুন।');
      await show(c, m, { text: '⏳ পাঠানো হচ্ছে…' });
      const { sent, failed } = await store.broadcast(text);
      await html(c, `📣 <b>${sent}</b> জনকে পাঠানো হয়েছে${failed ? `, ${failed} জনকে যায়নি` : ''}।`);
    }],
    [/^bc:(?:no|close)$/, async (c, m) => {
      pendingBroadcast = null;
      await show(c, m, { text: '❎ বাতিল।' });
    }]
  ];

  bot.on('callback_query', async query => {
    const chatId = query.message?.chat.id;
    const ack = opts => bot.answerCallbackQuery(query.id, opts).catch(() => {});
    if (!chatId || !isAdmin(chatId)) return ack();
    try {
      for (const [pattern, handler] of callbacks) {
        const match = (query.data || '').match(pattern);
        if (match) {
          await handler(chatId, query.message.message_id, ...match.slice(1));
          break;
        }
      }
      await ack();
    } catch (e) {
      log.error('callback', e.message);
      await ack({ text: e.message.slice(0, 190), show_alert: true });
    }
  });
}

module.exports = { registerHandlers };
