'use strict';
// In-memory stand-in for Firestore, preloaded into the bot process by the test.
const path = require.resolve('../src/firebase');

const DELETE = Symbol('delete');
class Timestamp {
  constructor(ms) { this.ms = ms; }
  static fromMillis(ms) { return new Timestamp(ms); }
  toMillis() { return this.ms; }
  toDate() { return new Date(this.ms); }
  valueOf() { return this.ms; }
}
const FieldValue = { serverTimestamp: () => new Timestamp(Date.now()), delete: () => DELETE };

const data = new Map(); // "collection/id[/sub/id]" -> object
const listeners = new Set();
let auto = 0;

const childIds = col => [...data.keys()]
  .filter(k => k.startsWith(col + '/') && !k.slice(col.length + 1).includes('/'));
const changed = () => setImmediate(() => listeners.forEach(fire));

function fire(l) {
  const now = new Map(l.query.run().map(d => [d.id, d]));
  const changes = [];
  for (const [id, doc] of now) {
    const json = JSON.stringify(doc.data());
    if (!l.seen.has(id)) changes.push({ type: 'added', doc });
    else if (l.seen.get(id).json !== json) changes.push({ type: 'modified', doc });
  }
  for (const [id, old] of l.seen) if (!now.has(id)) changes.push({ type: 'removed', doc: old.doc });
  l.seen = new Map([...now].map(([id, doc]) => [id, { doc, json: JSON.stringify(doc.data()) }]));
  if (changes.length || !l.fired) { l.fired = true; l.next({ docChanges: () => changes }); }
}

function docRef(key) {
  const ref = {
    id: key.split('/').pop(),
    collection: name => colRef(`${key}/${name}`),
    async get() {
      const v = data.get(key);
      return { id: ref.id, ref, exists: v !== undefined, data: () => v && { ...v } };
    },
    async set(patch, opts) {
      const next = opts?.merge ? { ...data.get(key), ...patch } : { ...patch };
      for (const k of Object.keys(next)) if (next[k] === DELETE) delete next[k];
      data.set(key, next); changed();
    },
    async update(patch) {
      if (!data.has(key)) throw new Error('NOT_FOUND');
      await ref.set(patch, { merge: true });
    },
    async create(value) {
      if (data.has(key)) throw Object.assign(new Error('exists'), { code: 6 });
      await ref.set(value);
    },
    async delete() { data.delete(key); changed(); }
  };
  return ref;
}

function colRef(col, q = { where: [], order: null, limit: Infinity }) {
  const api = {
    doc: id => docRef(`${col}/${id}`),
    async add(value) { const r = docRef(`${col}/auto${++auto}`); await r.set(value); return r; },
    where: (f, op, v) => colRef(col, { ...q, where: [...q.where, [f, op, v]] }),
    orderBy: (f, dir) => colRef(col, { ...q, order: [f, dir] }),
    limit: n => colRef(col, { ...q, limit: n }),
    run() {
      let docs = childIds(col).map(k => {
        const v = data.get(k);
        return { id: k.split('/').pop(), ref: docRef(k), data: () => ({ ...v }) };
      });
      for (const [f, op, v] of q.where) {
        if (op !== '<') throw new Error('unsupported op ' + op);
        docs = docs.filter(d => d.data()[f] !== undefined && d.data()[f] < v);
      }
      if (q.order) {
        const [f, dir] = q.order;
        docs = docs.filter(d => d.data()[f] !== undefined)
          .sort((a, b) => (a.data()[f] - b.data()[f]) * (dir === 'desc' ? -1 : 1));
      }
      return docs.slice(0, q.limit);
    },
    async get() { const docs = api.run(); return { docs, empty: !docs.length, size: docs.length }; },
    onSnapshot(next) {
      const l = { query: api, next, seen: new Map(), fired: false };
      listeners.add(l); setImmediate(() => fire(l));
      return () => listeners.delete(l);
    }
  };
  return api;
}

const db = {
  collection: name => colRef(name),
  batch: () => {
    const ops = [];
    return { delete: ref => ops.push(ref), commit: async () => { for (const r of ops) await r.delete(); } };
  }
};

require.cache[path] = {
  id: path, filename: path, loaded: true,
  exports: { initFirestore: () => db, FieldValue, Timestamp }
};

// Test controls over IPC.
process.on('message', async m => {
  let result = null;
  if (m.op === 'set') await docRef(m.key).set(m.value.timestamp === 'now' ? { ...m.value, timestamp: FieldValue.serverTimestamp() } : m.value, { merge: true });
  if (m.op === 'get') result = data.get(m.key) ?? null;
  if (m.op === 'list') result = childIds(m.key);
  process.send({ n: m.n, result });
});
