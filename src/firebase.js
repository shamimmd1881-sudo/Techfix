'use strict';
const { initializeApp, cert, applicationDefault } = require('firebase-admin/app');
const { getFirestore, FieldValue, Timestamp } = require('firebase-admin/firestore');

// Credentials, in order of preference:
//   1. FIREBASE_SERVICE_ACCOUNT_BASE64  (recommended for Northflank)
//   2. FIREBASE_SERVICE_ACCOUNT_JSON
//   3. GOOGLE_APPLICATION_CREDENTIALS   (local file path)
function loadCredential() {
  const { FIREBASE_SERVICE_ACCOUNT_BASE64: b64, FIREBASE_SERVICE_ACCOUNT_JSON: raw } = process.env;
  const fromJson = (name, json) => {
    try {
      return cert(JSON.parse(json));
    } catch (_) {
      // The parser's own message can quote part of the key, so it is not repeated here.
      throw new Error(`${name} is set but is not a valid service-account key`);
    }
  };
  if (b64) return fromJson('FIREBASE_SERVICE_ACCOUNT_BASE64', Buffer.from(b64, 'base64').toString('utf8'));
  if (raw) return fromJson('FIREBASE_SERVICE_ACCOUNT_JSON', raw);
  if (process.env.GOOGLE_APPLICATION_CREDENTIALS) return applicationDefault();
  throw new Error('Missing Firebase credentials. Set FIREBASE_SERVICE_ACCOUNT_BASE64 (run: npm run encode-key -- serviceAccountKey.json)');
}

function initFirestore() {
  initializeApp({ credential: loadCredential() });
  return getFirestore();
}

module.exports = { initFirestore, FieldValue, Timestamp };
