'use strict';
// End-to-end: the real app against a fake Telegram API and fake Firestore.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { fork } = require('node:child_process');
const path = require('node:path');

const ADMIN = 111;
const sent = [];
const updates = [];
let updateId = 0, messageId = 1000;

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function until(check, label) {
  for (let i = 0; i < 150; i++) {
    const found = await check();
    if (found) return found;
    await sleep(40);
  }
  assert.fail('timed out: ' + label);
}

function parseBody(req, body) {
  const type = req.headers['content-type'] || '';
  if (type.includes('json')) return JSON.parse(body || '{}');
  return Object.fromEntries(new URLSearchParams(body));
}

const telegram = http.createServer((req, res) => {
  let body = '';
  req.on('data', c => (body += c));
  req.on('end', async () => {
    const method = req.url.split('/').pop().split('?')[0];
    const params = { ...Object.fromEntries(new URL(req.url, 'http://x').searchParams), ...parseBody(req, body) };
    let result = true;
    if (method === 'getUpdates') {
      await sleep(30);
      const offset = Number(params.offset || 0);
      result = updates.filter(u => u.update_id >= offset);
    } else {
      result = { message_id: ++messageId, chat: { id: ADMIN } };
      sent.push({ method, ...params, id: messageId });
    }
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ ok: true, result }));
  });
});

const push = u => updates.push({ update_id: ++updateId, ...u });
const say = (text, extra = {}, from = ADMIN) =>
  push({ message: { message_id: ++messageId, date: 0, chat: { id: from, type: 'private' }, text, ...extra } });
const tap = data => push({ callback_query: { id: String(updateId), data, message: { message_id: 5, chat: { id: ADMIN } } } });

let child, seq = 0;
const db = (op, key, value) => new Promise(resolve => {
  const n = ++seq;
  const on = m => { if (m.n === n) { child.off('message', on); resolve(m.result); } };
  child.on('message', on);
  child.send({ n, op, key, value });
});
const found = (re, label) => until(() => sent.find(s => re.test(s.text || '')), label || String(re));

test('bridge end to end', async t => {
  await new Promise(r => telegram.listen(0, r));
  const logs = [];
  child = fork(path.join(__dirname, '..', 'server.js'), [], {
    execArgv: ['--require', path.join(__dirname, 'fake-firebase.js')],
    silent: true,
    env: {
      PATH: process.env.PATH, PORT: '39871', TELEGRAM_BOT_TOKEN: '1234567:test',
      ADMIN_TELEGRAM_CHAT_ID: String(ADMIN), TELEGRAM_API_URL: `http://127.0.0.1:${telegram.address().port}`
    }
  });
  child.stdout.on('data', d => logs.push(String(d)));
  child.stderr.on('data', d => logs.push(String(d)));
  t.after(() => { child.kill('SIGKILL'); telegram.closeAllConnections(); telegram.close(); });
  await until(() => logs.join('').includes('ready'), 'boot');

  await t.test('health endpoint', async () => {
    assert.equal((await fetch('http://127.0.0.1:39871/health')).status, 200);
    assert.equal((await fetch('http://127.0.0.1:39871/x')).status, 404);
  });

  await t.test('menu is registered', () => until(() => sent.find(s => s.method === 'setMyCommands'), 'menu'));

  await t.test('contact notification; reply without SMTP reports the problem', async () => {
    await db('set', 'contacts/c1', { name: 'Rahim <b>', email: 'r@x.com', message: 'hi', timestamp: 'now' });
    const n = await found(/New Contact Message/);
    assert.match(n.text, /Rahim &lt;b&gt;/);
    say('reply', { reply_to_message: { message_id: n.id } });
    await found(/SMTP সেট করা নেই/);
  });

  await t.test('appointment: notification, buttons, status change', async () => {
    await db('set', 'appointments/a1', { name: 'Karim', referenceNumber: 'TF-1', status: 'New', appointmentDate: '2030-01-01', timestamp: 'now' });
    const n = await found(/New Appointment/);
    assert.match(n.reply_markup, /ap:s:Contacted:a1/);
    tap('ap:s:Contacted:a1');
    await found(/TF-1 → <b>Contacted/);
    assert.equal((await db('get', 'appointmentTracking/TF-1')).status, 'Contacted');
    say('/status completed', { reply_to_message: { message_id: n.id } });
    await found(/TF-1 → <b>Completed/);
    await until(() => db('get', 'tg_notified/apptEmail_a1_Completed'), 'email claim');
  });

  await t.test('editing an appointment without a status change sends nothing', async () => {
    await db('set', 'appointments/a2', { name: 'N', referenceNumber: 'TF-2', status: 'New', timestamp: 'now' });
    await until(() => sent.find(s => /TF-2/.test(s.text || '')), 'a2');
    await db('set', 'appointments/a2', { note: 'edited' });
    await sleep(200);
    assert.equal(await db('get', 'tg_notified/apptEmail_a2_New'), null);
  });

  await t.test('open appointment list', async () => {
    say('📅 অ্যাপয়েন্টমেন্ট');
    const list = await found(/বাকি অ্যাপয়েন্টমেন্ট/);
    assert.match(list.reply_markup, /ap:o:a2/);
    assert.doesNotMatch(list.reply_markup, /ap:o:a1/);
  });

  await t.test('live chat: notify, select, send, keyboard buttons are not forwarded', async () => {
    await db('set', 'live_chats/v1', { name: 'Visitor', lastUpdated: 1 });
    await db('set', 'live_chats/v1/messages/m1', { sender: 'customer', message: 'help me', timestamp: 'now' });
    await found(/New Live Chat Message/);
    tap('cl:m:v1');
    await found(/এখন যা লিখবেন/);
    say('আসছি');
    await found(/পাঠানো হয়েছে → Visitor/);
    say('📊 স্ট্যাটাস');
    await found(/বট স্ট্যাটাস/);
    say('/oops');
    await found(/এই কমান্ড নেই/);
    const messages = await db('list', 'live_chats/v1/messages');
    assert.equal(messages.length, 2);
  });

  await t.test('reply to an unmapped message is not forwarded', async () => {
    say('secret', { reply_to_message: { message_id: 1 } });
    await found(/কাকে পাঠাবেন/);
    assert.equal((await db('list', 'live_chats/v1/messages')).length, 2);
  });

  await t.test('broadcast needs confirmation and sends once', async () => {
    say('/broadcast ছুটি');
    await found(/সব ভিজিটরকে পাঠাবেন/);
    assert.equal((await db('list', 'live_chats/v1/messages')).length, 2);
    tap('bc:yes');
    tap('bc:yes');
    await found(/<b>1<\/b> জনকে/);
    await sleep(200);
    assert.equal((await db('list', 'live_chats/v1/messages')).length, 3);
  });

  await t.test('rename and delete chat; stale button does not recreate it', async () => {
    tap('cl:r:v1');
    await found(/নতুন নাম লিখে/);
    say('Sumon');
    await found(/নতুন নাম: <b>Sumon/);
    tap('cl:dy:v1');
    await until(async () => !(await db('get', 'live_chats/v1')), 'deleted');
    tap('cl:p:v1');
    await sleep(300);
    assert.equal(await db('get', 'live_chats/v1'), null);
  });

  await t.test('strangers are ignored', async () => {
    say('/chats', {}, 999);
    say('/start', {}, 999);
    await found(/private bot/);
    const toStranger = sent.filter(s => String(s.chat_id) === '999');
    assert.equal(toStranger.length, 1); // only the "private bot" answer to /start
  });

  await t.test('SIGTERM shuts down cleanly', async () => {
    const exit = new Promise(r => child.once('exit', r));
    child.kill('SIGTERM');
    assert.equal(await exit, 0);
  });
});
