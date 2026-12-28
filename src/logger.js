'use strict';
// Plain stdout logging (Northflank collects it). Bot tokens are redacted.
const redact = s => String(s).replace(/\d{6,}:[A-Za-z0-9_-]{30,}/g, '<bot-token>');
const line = (tag, parts) => redact(`[${tag}] ${parts.map(p => (p && p.stack) || p).join(' ')}`);

module.exports = {
  info: (tag, ...p) => console.log(line(tag, p)),
  warn: (tag, ...p) => console.warn(line(tag, p)),
  error: (tag, ...p) => console.error(line(tag, p))
};
