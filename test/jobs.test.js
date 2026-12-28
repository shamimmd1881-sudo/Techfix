'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('./fake-firebase');
const { initFirestore, Timestamp } = require('../src/firebase');
const { createStore } = require('../src/store');
const { autoCancel, cleanup, parseAppointmentEnd } = require('../src/maintenance');
const { loadConfig } = require('../src/config');

test('slot end is read as Dhaka time', () => {
  assert.equal(parseAppointmentEnd('2026-09-20', '09:00-11:00').toISOString(), '2026-09-20T05:00:00.000Z');
});

test('RETENTION_DAYS=0 is refused', () => {
  process.env.RETENTION_DAYS = '0';
  assert.throws(loadConfig, /RETENTION_DAYS/);
  delete process.env.RETENTION_DAYS;
});

test('auto-cancel and cleanup', async () => {
  const db = initFirestore();
  const store = createStore(db);
  const config = { autoCancelDays: 5, retentionDays: 30 };
  const old = Timestamp.fromMillis(Date.now() - 40 * 86400000);
  const put = (col, id, v) => db.collection(col).doc(id).set(v);
  const exists = async (col, id) => (await db.collection(col).doc(id).get()).exists;

  await put('appointments', 'stale', { status: 'New', appointmentDate: '2020-01-01', timestamp: Timestamp.fromMillis(Date.now()) });
  await put('appointments', 'done', { status: 'Completed', timestamp: old });
  await put('appointments', 'open', { status: 'Contacted', timestamp: old });
  await put('contacts', 'old', { timestamp: old });
  const notices = [];
  await autoCancel({ store, config, notify: async t => notices.push(t) });
  await cleanup({ store, config });

  assert.equal((await store.getAppointment('stale')).status, 'Cancelled');
  assert.equal(notices.length, 1);
  assert.equal(await exists('appointments', 'done'), false);
  assert.equal(await exists('appointments', 'open'), true);
  assert.equal(await exists('contacts', 'old'), false);
});
