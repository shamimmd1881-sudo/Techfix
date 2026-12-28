'use strict';
const nodemailer = require('nodemailer');
const log = require('./logger');
const { buildAppointmentStatusEmail } = require('./email-template');

function createMailer(config) {
  const { smtp } = config;
  const transport = smtp && nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.secure,
    auth: { user: smtp.user, pass: smtp.pass },
    connectionTimeout: 15000
  });
  let state = transport ? 'checking' : 'off';

  return {
    get enabled() { return !!transport; },
    get state() { return state; },

    async verify() {
      if (!transport) return;
      try {
        await transport.verify();
        state = 'ok';
        log.info('smtp', 'connection verified');
      } catch (e) {
        state = 'error';
        log.error('smtp', `verification failed: ${e.message}`);
      }
    },

    async send({ to, subject, text, html }) {
      if (!transport) throw new Error('SMTP সেট করা নেই। SMTP_HOST, SMTP_USER, SMTP_PASS যোগ করুন।');
      await transport.sendMail({ from: smtp.from, to, subject, text, html });
    },

    // Never throws: a failed e-mail must not undo a saved status change.
    async sendStatus(data, status) {
      if (!transport || !data?.email || !data.referenceNumber) return;
      try {
        await this.send({
          to: data.email,
          ...buildAppointmentStatusEmail({ name: data.name, trackId: data.referenceNumber, status, trackUrl: config.trackUrl })
        });
      } catch (e) {
        log.error('smtp', `status e-mail failed for ${data.referenceNumber}: ${e.message}`);
      }
    }
  };
}

module.exports = { createMailer };
