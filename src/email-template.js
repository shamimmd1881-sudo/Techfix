'use strict';
// Mirrors the website's appointment e-mail so customers see the same design.
const { esc } = require('./format');

function statusMeta(status) {
  switch (status) {
    case 'Contacted': return { label: 'Contacted', bg: '#dbeafe', fg: '#1e40af' };
    case 'Completed': return { label: 'Completed', bg: '#dcfce7', fg: '#166534' };
    case 'Cancelled': return { label: 'Cancelled', bg: '#fee2e2', fg: '#991b1b' };
    case 'New':
    default:          return { label: 'Pending',   bg: '#fff3cd', fg: '#664d03' };
  }
}

function buildAppointmentStatusEmail({ name, trackId, status, trackUrl }) {
  const safeName = esc(name || 'Customer');
  const safeId = esc(trackId);
  const meta = statusMeta(status);
  const subject = `TechFix Appointment Update: ${meta.label} – ${trackId}`;
  const introText = `Your appointment status has been updated to: ${meta.label}.`;

  const text =
    `Hello ${name || 'Customer'},\n\n${introText}\n\n` +
    `Track/Support ID: ${trackId}\nStatus: ${meta.label}\n\n` +
    `You can use your Track/Support ID to check your appointment status anytime:\n${trackUrl}\n\n` +
    `Thank you for choosing TechFix.\n\nTechFix\nComputer & Software Services\nSakhipur, Tangail, Bangladesh\n` +
    `support.techfix24@gmail.com\ntechfix24.netlify.app`;

  const html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>TechFix Appointment Update</title></head>
  <body style="margin:0;padding:0;background:#f5f7fa;font-family:Arial,Helvetica,sans-serif;color:#222;">
    <div style="width:100%;padding:30px 12px;box-sizing:border-box;">
      <div style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:10px;padding:30px;box-sizing:border-box;border:1px solid #e5e7eb;">
        <h2 style="color:#0d6efd;margin:0 0 20px;font-size:22px;line-height:1.3;">TechFix Appointment Update</h2>
        <p style="margin:0 0 16px;font-size:15px;line-height:1.6;">Hello ${safeName},</p>
        <p style="margin:0 0 20px;font-size:15px;line-height:1.6;">${introText}</p>
        <table style="width:100%;border-collapse:collapse;margin:16px 0 20px;font-size:14px;">
          <tr><td style="padding:8px 0;color:#555;width:55%;">Track/Support ID</td><td style="padding:8px 0;font-weight:bold;color:#222;">${safeId}</td></tr>
          <tr><td style="padding:8px 0;color:#555;">Status</td><td style="padding:8px 0;"><span style="background:${meta.bg};color:${meta.fg};padding:4px 10px;border-radius:12px;font-size:13px;display:inline-block;">${meta.label}</span></td></tr>
        </table>
        <p style="margin:0 0 22px;font-size:14px;line-height:1.6;color:#444;">You can use your Track/Support ID to check your appointment status anytime.</p>
        <p style="text-align:center;margin:26px 0;"><a href="${trackUrl}" style="background:#0d6efd;color:#ffffff;text-decoration:none;padding:13px 26px;border-radius:6px;display:inline-block;font-weight:bold;font-size:14px;">Track My Appointment</a></p>
        <p style="margin:24px 0 0;font-size:14px;line-height:1.6;">Thank you for choosing TechFix.</p>
        <div style="margin-top:28px;padding-top:18px;border-top:1px solid #e5e7eb;color:#555;font-size:13px;line-height:1.7;">
          <strong style="color:#222;font-size:15px;">TechFix</strong><br>Computer &amp; Software Services<br>Sakhipur, Tangail, Bangladesh<br>
          <a href="mailto:support.techfix24@gmail.com" style="color:black;text-decoration:none;">support.techfix24@gmail.com</a><br>
          <a href="https://techfix24.netlify.app" style="color:black;text-decoration:none;">techfix24.netlify.app</a>
          <p style="margin:12px 0 0;color:#777;font-size:12px;">Reliable &bull; Professional &bull; Trusted</p>
        </div>
      </div>
    </div>
  </body></html>`;

  return { subject, text, html };
}

module.exports = { buildAppointmentStatusEmail };
