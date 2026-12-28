'use strict';
// One place for every command and button, so /help, Telegram's "/" menu and
// the keyboard never drift apart.
const BUTTONS = {
  chats: '💬 চ্যাট',
  appointments: '📅 অ্যাপয়েন্টমেন্ট',
  status: '📊 স্ট্যাটাস',
  help: '❓ সাহায্য'
};

const COMMANDS = [
  { command: 'chats', description: 'লাইভ চ্যাট লিস্ট' },
  { command: 'appointments', description: 'বাকি থাকা অ্যাপয়েন্টমেন্ট' },
  { command: 'status', description: 'বট ঠিকমতো চলছে কিনা' },
  { command: 'broadcast', description: 'সবাইকে মেসেজ: /broadcast আপনার লেখা' },
  { command: 'stopchat', description: 'মেসেজিং মোড বন্ধ' },
  { command: 'cancel', description: 'চলমান কাজ বাতিল' },
  { command: 'help', description: 'সব কমান্ড দেখুন' }
];

const keyboard = {
  keyboard: [
    [{ text: BUTTONS.chats }, { text: BUTTONS.appointments }],
    [{ text: BUTTONS.status }, { text: BUTTONS.help }]
  ],
  resize_keyboard: true,
  is_persistent: true
};

const helpText =
  `<b>TechFix কন্ট্রোল</b>\nকমান্ড মনে রাখতে হবে না — নিচের বাটন বা "/" মেনু ব্যবহার করুন।\n\n` +
  COMMANDS.map(c => `/${c.command} — ${c.description}`).join('\n') +
  `\n\n<b>Reply দিয়ে যা করা যায়</b>\n` +
  `• Contact নোটিফিকেশনে Reply → কাস্টমারকে ইমেইল যাবে\n` +
  `• Live chat নোটিফিকেশনে Reply → ভিজিটর মেসেজ পাবে\n` +
  `• Appointment-এ বাটন চাপুন, অথবা Reply করে <code>/status Contacted</code>`;

module.exports = { BUTTONS, COMMANDS, keyboard, helpText };
