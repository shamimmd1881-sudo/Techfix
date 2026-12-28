'use strict';
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const clean = (s, max = 3500) => String(s ?? '').replace(/\r/g, '').trim().slice(0, max);

function fmtTime(v) {
  if (!v) return '—';
  try {
    const date = v.toDate ? v.toDate() : new Date(v);
    return date.toLocaleString('en-BD', { timeZone: 'Asia/Dhaka' });
  } catch (_) {
    return String(v);
  }
}

module.exports = { esc, clean, fmtTime };
