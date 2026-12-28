'use strict';
// Every Firestore read/write the bridge performs outside the watchers.
const log = require('./logger');
const { FieldValue } = require('./firebase');
const { clean, fmtTime } = require('./format');

const STATUSES = ['New', 'Contacted', 'Completed', 'Cancelled'];
const NOTIFIED = 'tg_notified';
const REPLY_MAP = 'tg_reply_map';

const chatName = data => (data && (data.adminAlias || data.name)) || 'Guest';

function createStore(db) {
  const chats = db.collection('live_chats');
  const appointments = db.collection('appointments');
  const botState = db.collection('bot_state').doc('admin');
  const replyCache = new Map();
  let activeChatId = null;

  return {
    db,

    // --- exactly-once notification guard -------------------------------
    // .create() fails if the marker exists, so only one instance sends even
    // while a redeploy overlaps two of them.
    async claim(kind, id) {
      try {
        await db.collection(NOTIFIED).doc(`${kind}_${id}`).create({ at: FieldValue.serverTimestamp() });
        return true;
      } catch (e) {
        if (e && (e.code === 6 || e.code === 'already-exists')) return false;
        log.error('claim', `unexpected error, sending anyway: ${e.message}`);
        return true;
      }
    },
    async release(kind, id) {
      await db.collection(NOTIFIED).doc(`${kind}_${id}`).delete().catch(e => log.error('claim', e.message));
    },

    // --- reply targets (persisted so replies survive a restart) --------
    async rememberReply(messageId, target) {
      replyCache.set(messageId, target);
      try {
        await db.collection(REPLY_MAP).doc(String(messageId)).set({ ...target, createdAt: FieldValue.serverTimestamp() });
      } catch (e) {
        log.error('reply-map', e.message);
      }
    },
    async replyTarget(messageId) {
      if (replyCache.has(messageId)) return replyCache.get(messageId);
      try {
        const doc = await db.collection(REPLY_MAP).doc(String(messageId)).get();
        if (doc.exists) {
          replyCache.set(messageId, doc.data());
          return doc.data();
        }
      } catch (e) {
        log.error('reply-map', e.message);
      }
      return null;
    },

    // --- "messaging mode" ----------------------------------------------
    get activeChatId() { return activeChatId; },
    async setActiveChat(id) {
      activeChatId = id || null;
      await botState.set({ activeChatId: id || FieldValue.delete() }, { merge: true })
        .catch(e => log.error('bot-state', e.message));
    },
    async loadActiveChat() {
      try {
        const doc = await botState.get();
        if (doc.exists) activeChatId = doc.data().activeChatId || null;
      } catch (e) {
        log.error('bot-state', e.message);
      }
    },

    // --- live chat ------------------------------------------------------
    async listChats(limit = 30) {
      const snap = await chats.orderBy('lastUpdated', 'desc').limit(limit).get();
      return snap.docs
        .map(d => ({ id: d.id, ...d.data(), displayName: chatName(d.data()) }))
        .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned));
    },
    async getChat(id) {
      const snap = await chats.doc(id).get();
      return snap.exists ? { id, ...snap.data(), displayName: chatName(snap.data()) } : null;
    },
    async updateChat(id, patch) {
      // Checked first so that a stale button cannot recreate a deleted chat.
      if (!(await this.getChat(id))) throw new Error('এই চ্যাটটি আর নেই।');
      await chats.doc(id).set(patch, { merge: true });
    },
    async sendToVisitor(id, text) {
      if (!(await this.getChat(id))) throw new Error('এই চ্যাটটি আর নেই (ডিলিট হয়ে গেছে)।');
      await chats.doc(id).collection('messages').add({
        sender: 'admin', name: 'TechFix Support', message: text, timestamp: FieldValue.serverTimestamp()
      });
      await chats.doc(id).set({
        lastMessage: text, lastUpdated: FieldValue.serverTimestamp(), adminOnline: true, unread: false
      }, { merge: true });
    },
    async broadcast(text) {
      const snap = await chats.get();
      let sent = 0, failed = 0;
      for (const doc of snap.docs) {
        try { await this.sendToVisitor(doc.id, text); sent++; } catch (_) { failed++; }
      }
      return { sent, failed };
    },
    async chatHistory(id, limit = 25) {
      const snap = await chats.doc(id).collection('messages').orderBy('timestamp', 'desc').limit(limit).get();
      if (snap.empty) return 'এখনো কোনো মেসেজ নেই।';
      const text = snap.docs.slice().reverse().map(d => {
        const m = d.data();
        const who = m.sender === 'admin' ? '🛠 Admin' : m.sender === 'bot' ? '🤖 Bot' : '🧑 Customer';
        return `${who} (${fmtTime(m.timestamp)}):\n${clean(m.message, 500)}`;
      }).join('\n\n');
      const MAX = 3000; // leaves room for HTML escaping inside Telegram's 4096 limit
      return text.length > MAX ? `…(পুরোনো অংশ বাদ)…\n\n${text.slice(-MAX)}` : text;
    },
    async deleteChat(id) {
      const ref = chats.doc(id);
      for (;;) {
        const snap = await ref.collection('messages').limit(300).get();
        if (snap.empty) break;
        const batch = db.batch();
        snap.docs.forEach(d => batch.delete(d.ref));
        await batch.commit();
        if (snap.size < 300) break;
      }
      await ref.delete();
      if (activeChatId === id) await this.setActiveChat(null);
    },

    // --- contacts -------------------------------------------------------
    async saveContactReply(id, text) {
      await db.collection('contacts').doc(id).set({ adminReply: text, repliedAt: FieldValue.serverTimestamp() }, { merge: true });
    },

    // --- appointments ---------------------------------------------------
    async getAppointment(id) {
      const snap = await appointments.doc(id).get();
      return snap.exists ? { id, ...snap.data() } : null;
    },
    async openAppointments(limit = 20) {
      const snap = await appointments.get();
      return snap.docs.map(d => ({ id: d.id, ...d.data() }))
        .filter(a => ['New', 'Contacted'].includes(a.status || 'New'))
        .sort((a, b) => `${a.appointmentDate} ${a.appointmentTime}`.localeCompare(`${b.appointmentDate} ${b.appointmentTime}`))
        .slice(0, limit);
    },
    // Keeps the public "Track My Appointment" record in step.
    async mirrorTracking(referenceNumber, status) {
      if (!referenceNumber) return;
      await db.collection('appointmentTracking').doc(referenceNumber)
        .set({ status, statusUpdatedAt: FieldValue.serverTimestamp() }, { merge: true })
        .catch(e => log.error('tracking', `${referenceNumber}: ${e.message}`));
    },
    // The status e-mail is sent by the appointments watcher, which sees this write.
    async setStatus(id, input, extra = {}) {
      const status = STATUSES.find(s => s.toLowerCase() === String(input).trim().toLowerCase());
      if (!status) throw new Error(`ভুল status। লিখুন: ${STATUSES.join(', ')}`);
      const current = await this.getAppointment(id);
      if (!current) throw new Error('এই অ্যাপয়েন্টমেন্টটি আর নেই।');
      await appointments.doc(id).update({ status, statusUpdatedAt: FieldValue.serverTimestamp(), ...extra });
      await this.mirrorTracking(current.referenceNumber, status);
      return { ...current, status };
    }
  };
}

module.exports = { createStore, chatName, STATUSES, NOTIFIED, REPLY_MAP };
