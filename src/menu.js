'use strict';
// One place for every command and button, so /help, Telegram's "/" menu and
// the keyboard never drift apart.
const BUTTONS = {
  chats: '💬 Chats',
  appointments: '📅 Appointments',
  status: '📊 Status',
  help: '❓ Help'
};

const COMMANDS = [
  { command: 'chats', description: 'Live chat list' },
  { command: 'appointments', description: 'Pending appointments' },
  { command: 'status', description: 'Check that the bot is working' },
  { command: 'broadcast', description: 'Message everyone: /broadcast your text' },
  { command: 'stopchat', description: 'Turn off messaging mode' },
  { command: 'cancel', description: 'Cancel the current action' },
  { command: 'help', description: 'Show all commands' }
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
  `<b>TechFix Controls</b>\n\n` +
  COMMANDS.map(c => `/${c.command} — ${c.description}`).join('\n') +
  `\n\n<b>What you can do by replying</b>\n` +
  `• Reply to a contact notification → emails the customer\n` +
  `• Reply to a live chat notification → messages the visitor\n` +
  `• For an appointment, tap a button, or reply with <code>/status Contacted</code>`;

module.exports = { BUTTONS, COMMANDS, keyboard, helpText };
