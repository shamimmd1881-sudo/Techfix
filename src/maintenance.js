'use strict';
// Scheduled jobs: auto-cancel stale appointments and delete old data.
const log = require('./logger');
const { esc } = require('./format');
const { Timestamp } = require('./firebase');
const { NOTIFIED, REPLY_MAP } = require('./store');

const DAY = 24 * 60 * 60 * 1000;

// "2026-09-20" + "09:00-11:00" -> end of the slot in Asia/Dhaka (UTC+6).
function parseAppointmentEnd(date, time) {
  if (!date) return null;
  const [start, end] = String(time || '').split('-');
  const [h, m] = (end || start || '23:59').split(':').map(n => parseInt(n, 10) || 0);
  const pad = n => String(n).padStart(2, '0');
  const d = new Date(`${date}T${pad(h)}:${pad(m)}:00+06:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

async function autoCancel({ store, config, notify }) {
  const snap = await store.db.collection('appointments').get();
  for (const doc of snap.docs) {
    const data = doc.data();
    if ((data.status || 'New') !== 'New') continue;
    const end = parseAppointmentEnd(data.appointmentDate, data.appointmentTime);
    if (!end || Date.now() - end.getTime() < config.autoCancelDays * DAY) continue;
    await store.setStatus(doc.id, 'Cancelled', { autoCancelled: true });
    await notify(`⏰ <b>Auto-cancelled</b> (${config.autoCancelDays} দিনে কোনো অ্যাকশন হয়নি): ` +
      `${esc(data.referenceNumber || doc.id)} — ${esc(data.name || '—')}`).catch(e => log.error('notify', e.message));
  }
}

async function deleteOlder(db, collection, cutoff, field) {
  for (;;) {
    const snap = await collection.where(field, '<', cutoff).limit(400).get();
    if (snap.empty) return;
    const batch = db.batch();
    snap.docs.forEach(d => batch.delete(d.ref));
    await batch.commit();
    if (snap.size < 400) return;
  }
}

async function cleanup({ store, config }) {
  const { db } = store;
  const cutoff = Timestamp.fromMillis(Date.now() - config.retentionDays * DAY);
  await deleteOlder(db, db.collection('contacts'), cutoff, 'timestamp');
  await deleteOlder(db, db.collection(NOTIFIED), cutoff, 'at');
  await deleteOlder(db, db.collection(REPLY_MAP), cutoff, 'createdAt');

  // Resolved appointments only; open ones are kept whatever their age.
  const old = await db.collection('appointments').where('timestamp', '<', cutoff).get();
  for (const doc of old.docs) {
    const { status, referenceNumber } = doc.data();
    if (status !== 'Completed' && status !== 'Cancelled') continue;
    await doc.ref.delete();
    if (referenceNumber) await db.collection('appointmentTracking').doc(referenceNumber).delete();
  }

  // Old messages, then chats that are stale, empty and not pinned.
  const chats = await db.collection('live_chats').get();
  for (const chat of chats.docs) {
    await deleteOlder(db, chat.ref.collection('messages'), cutoff, 'timestamp');
    const { lastUpdated, pinned } = chat.data();
    if (pinned || !lastUpdated?.toMillis || lastUpdated.toMillis() >= cutoff.toMillis()) continue;
    if ((await chat.ref.collection('messages').limit(1).get()).empty) await chat.ref.delete();
  }
  log.info('cleanup', 'pass complete');
}

function startMaintenance(deps) {
  const run = async () => {
    for (const job of [autoCancel, cleanup]) {
      await job(deps).catch(e => log.error(job.name, e.message));
    }
  };
  const first = setTimeout(run, 60 * 1000);
  const every = setInterval(run, 6 * 60 * 60 * 1000);
  return () => { clearTimeout(first); clearInterval(every); };
}

module.exports = { startMaintenance, parseAppointmentEnd, autoCancel, cleanup };
