'use strict';
// Realtime Firestore listeners -> Telegram notifications and status e-mails.
const log = require('./logger');
const views = require('./views');
const { esc } = require('./format');
const { chatName } = require('./store');

// Items this old at boot are still announced, so nothing is lost while a
// redeploy or restart is in progress. claim() prevents repeats.
const CATCH_UP_MS = 15 * 60 * 1000;
const RETRY_MS = 30 * 1000;

function startWatchers({ store, mailer, notify }) {
  const { db } = store;
  const since = Date.now() - CATCH_UP_MS;
  const unsubscribers = new Map();
  const retryTimers = new Set();
  const lastStatus = new Map();
  let stopped = false;

  const isRecent = v => !v?.toDate || v.toDate().getTime() >= since;
  const guard = promise => promise.catch(e => log.error('notify', e.message));

  // A Firestore listener is dead after an error, so it is attached again.
  function listen(key, query, onSnapshot, onFail) {
    const unsubscribe = query.onSnapshot(onSnapshot, err => {
      log.error(`watch:${key}`, err.message);
      unsubscribers.delete(key);
      if (stopped) return;
      if (onFail) return onFail();
      const timer = setTimeout(() => {
        retryTimers.delete(timer);
        listen(key, query, onSnapshot);
      }, RETRY_MS);
      retryTimers.add(timer);
    });
    unsubscribers.set(key, unsubscribe);
  }

  // Claims, sends, and gives the claim back if Telegram could not be reached.
  async function once(kind, id, text, target, extra) {
    if (!(await store.claim(kind, id))) return false;
    try {
      const msg = await notify(text, extra);
      if (msg) await store.rememberReply(msg.message_id, target);
      return true;
    } catch (e) {
      await store.release(kind, id);
      throw e;
    }
  }

  listen('contacts', db.collection('contacts').orderBy('timestamp', 'desc'), snap => {
    snap.docChanges().forEach(ch => {
      const data = ch.doc.data();
      if (ch.type !== 'added' || !isRecent(data.timestamp)) return;
      guard(once('contact', ch.doc.id, views.contactText(data),
        { type: 'contact', id: ch.doc.id, email: data.email || '', subject: data.subject || 'Your message' }));
    });
  });

  listen('appointments', db.collection('appointments').orderBy('timestamp', 'desc'), snap => {
    snap.docChanges().forEach(ch => {
      const id = ch.doc.id;
      const data = ch.doc.data();
      const status = data.status || 'New';
      const previous = lastStatus.get(id);
      if (ch.type === 'removed') return lastStatus.delete(id);
      lastStatus.set(id, status);
      if (ch.type === 'added') {
        // The booking confirmation e-mail is sent by the website, not here.
        if (isRecent(data.timestamp)) {
          guard(once('appt', id, views.appointmentText({ id, ...data }), { type: 'appointment', id },
            { reply_markup: views.appointmentKeyboard(id) }));
        }
      } else if (previous !== status) {
        // Only a real status change e-mails the customer, not any other edit.
        guard(store.claim('apptEmail', `${id}_${status}`).then(ok => ok && mailer.sendStatus(data, status)));
      }
    });
  });

  async function onMessages(chatId, snap) {
    const fresh = snap.docChanges().filter(ch => {
      const data = ch.doc.data();
      return ch.type === 'added' && data.sender === 'customer' && isRecent(data.timestamp);
    });
    if (!fresh.length) return;
    const chat = (await db.collection('live_chats').doc(chatId).get()).data() || {};
    for (const ch of fresh) {
      const text = views.liveMessageText(chatName(chat), chat, ch.doc.data().message);
      if (await once('livemsg', ch.doc.id, text, { type: 'livechat', id: chatId })) {
        await db.collection('live_chats').doc(chatId).set({ unread: true }, { merge: true });
      }
    }
  }

  function detach(key) {
    unsubscribers.get(key)?.();
    unsubscribers.delete(key);
  }

  listen('live_chats', db.collection('live_chats'), snap => {
    snap.docChanges().forEach(ch => {
      const id = ch.doc.id;
      const key = `chat:${id}`;
      if (ch.type === 'removed') return detach(key);
      if (unsubscribers.has(key)) return;
      listen(key, db.collection('live_chats').doc(id).collection('messages').orderBy('timestamp', 'asc'),
        messages => guard(onMessages(id, messages)),
        () => {}); // re-attached the next time this chat changes
    });
  });

  return function stop() {
    stopped = true;
    retryTimers.forEach(clearTimeout);
    [...unsubscribers.keys()].forEach(detach);
  };
}

module.exports = { startWatchers };
