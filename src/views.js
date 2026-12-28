'use strict';
// Message text and inline keyboards.
const { esc, clean, fmtTime } = require('./format');

const button = (text, data) => ({ text, callback_data: data });

function appointmentText(a, title = '📅 <b>New Appointment</b>') {
  return `${title}\n\n` +
    `<b>Reference:</b> ${esc(a.referenceNumber || a.id)}\n` +
    `<b>Status:</b> ${esc(a.status || 'New')}\n` +
    `<b>Name:</b> ${esc(a.name || '—')}\n` +
    `<b>Phone:</b> ${esc(a.phone || '—')}\n` +
    `<b>Email:</b> ${esc(a.email || '—')}\n` +
    `<b>Service:</b> ${esc(a.serviceType || '—')} ${a.serviceOption ? '— ' + esc(a.serviceOption) : ''}\n` +
    `<b>Date:</b> ${esc(a.appointmentDate || '—')}\n` +
    `<b>Time:</b> ${esc(a.appointmentTime || '—')}\n` +
    `<b>Notes:</b> ${esc(clean(a.problemDetails || '—', 2500))}`;
}

const appointmentKeyboard = id => ({
  inline_keyboard: [
    [button('📞 Contacted', `ap:s:Contacted:${id}`), button('✅ Completed', `ap:s:Completed:${id}`)],
    [button('❌ Cancel', `ap:x:${id}`)]
  ]
});

const contactText = c =>
  `📩 <b>New Contact Message</b>\n\n` +
  `<b>Name:</b> ${esc(c.name || '—')}\n` +
  `<b>Email:</b> ${esc(c.email || '—')}\n` +
  `<b>Subject:</b> ${esc(c.subject || '—')}\n\n` +
  `<b>Message:</b>\n${esc(clean(c.message, 3000))}\n\n` +
  `↩️ Reply করলে ইমেইলে উত্তর যাবে।`;

const liveMessageText = (name, chat, message) =>
  `💬 <b>New Live Chat Message</b>\n\n` +
  `<b>Visitor:</b> ${esc(name)}\n` +
  `<b>Email:</b> ${esc(chat.email || '—')}\n\n` +
  `<b>Message:</b>\n${esc(clean(message, 3000))}`;

function chatList(chats) {
  if (!chats.length) return { text: '📭 এখনো কোনো লাইভ চ্যাট নেই।', reply_markup: { inline_keyboard: [] } };
  return {
    text: `💬 <b>লাইভ চ্যাট</b> (${chats.length}টি)\n🔴 = অপঠিত`,
    reply_markup: {
      inline_keyboard: chats.map(c => [button(
        `${c.unread ? '🔴 ' : ''}${c.pinned ? '📌 ' : ''}${c.displayName}${c.lastMessage ? ' — ' + String(c.lastMessage).slice(0, 25) : ''}`,
        `cl:o:${c.id}`
      )])
    }
  };
}

function chatDetail(c) {
  return {
    text: `👤 <b>${esc(c.displayName)}</b>\nEmail: ${esc(c.email || '—')}\n` +
      (c.pinned ? '📌 পিন করা\n' : '') +
      `\nসর্বশেষ মেসেজ:\n${esc(clean(c.lastMessage || '—', 300))}\n\nআপডেট: ${fmtTime(c.lastUpdated)}`,
    reply_markup: {
      inline_keyboard: [
        [button('💬 মেসেজ পাঠান', `cl:m:${c.id}`)],
        [c.pinned ? button('📌 আনপিন', `cl:u:${c.id}`) : button('📌 পিন', `cl:p:${c.id}`), button('✏️ রিনেইম', `cl:r:${c.id}`)],
        [button('🗑 ডিলিট', `cl:d:${c.id}`)],
        [button('⬅️ লিস্টে ফিরুন', 'cl:list')]
      ]
    }
  };
}

function appointmentList(items) {
  if (!items.length) return { text: '🎉 কোনো অ্যাপয়েন্টমেন্ট বাকি নেই।', reply_markup: { inline_keyboard: [] } };
  return {
    text: `📅 <b>বাকি অ্যাপয়েন্টমেন্ট</b> (${items.length}টি)`,
    reply_markup: {
      inline_keyboard: items.map(a => [button(
        `${a.status === 'Contacted' ? '📞' : '🆕'} ${a.appointmentDate || '—'} · ${a.name || a.referenceNumber || a.id}`,
        `ap:o:${a.id}`
      )])
    }
  };
}

module.exports = {
  button, appointmentText, appointmentKeyboard, contactText, liveMessageText, chatList, chatDetail, appointmentList
};
