// Verified Netlify Forms submissions trigger the existing Resend branded receipt.
// The browser keeps submitting to Netlify Forms, so email failures do not discard a lead.
import { acknowledgement } from './email/acknowledgement.mjs';

const mailbox = 'info@visioncraft-labs.com';
const emailOk = (value) => typeof value === 'string' && value.length <= 254 &&
  /^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(value);
const names = ['name', 'company', 'email', 'phone', 'project', 'budget', 'timeline', 'description'];
const limits = {name:120, company:160, email:254, phone:50, project:100, budget:120, timeline:160, description:4000};
const validKey = key => typeof key === 'string' && /^re_[A-Za-z0-9_-]{20,}$/.test(key);

function fieldsFrom(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  if (data['form-name'] && data['form-name'] !== 'project-inquiry') return null;
  if (data.website) return null; // Honeypot; never acknowledge spam.
  const fields = {};
  for (const name of names) {
    const value = data[name] ?? '';
    if (typeof value !== 'string' || value.length > limits[name]) return null;
    fields[name] = value.trim();
  }
  if (!fields.name || !emailOk(fields.email) || !fields.description) return null;
  return fields;
}

async function idempotencyHash(fields) {
  const bytes = new TextEncoder().encode(JSON.stringify(fields));
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return [...digest].map(x => x.toString(16).padStart(2, '0')).join('');
}

async function sendViaResend(apiKey, message, idempotencyKey, label) {
  try {
    const result = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': 'Bearer ' + apiKey,
        'Content-Type': 'application/json',
        'Idempotency-Key': idempotencyKey
      },
      body: JSON.stringify(message),
      signal: AbortSignal.timeout(10000),
      redirect: 'error'
    });
    if (!result.ok) {
      console.error('[website-inquiry] ' + label + ' rejected by Resend (HTTP ' + result.status + ').');
      return false;
    }
    const body = await result.json().catch(() => ({}));
    if (typeof body.id !== 'string' || !body.id) {
      console.error('[website-inquiry] ' + label + ' missing Resend message ID.');
      return false;
    }
    return true;
  } catch {
    console.error('[website-inquiry] ' + label + ' delivery request failed.');
    return false;
  }
}

export default {
  async formSubmitted(event) {
    // Only Netlify-verified submissions can trigger this server-side event.
    if (Netlify.env.get('WEBSITE_INQUIRY_EMAIL_ENABLED') !== 'true') return;
    const fields = fieldsFrom(event?.data);
    if (!fields) return;

    // Supports the preferred dedicated variable while preserving legacy configuration.
    const apiKey = [
      Netlify.env.get('RESEND_API_KEY'),
      Netlify.env.get('SMTP_PASS')
    ].find(validKey);
    if (!apiKey) {
      console.error('[website-inquiry] No valid Resend key configured; the Netlify form submission remains stored.');
      return;
    }
    const hash = await idempotencyHash(fields);
    const notification = {
      from: 'VisionCraft Labs <' + mailbox + '>',
      to: [mailbox],
      reply_to: fields.email,
      subject: 'New VisionCraft Labs project enquiry — ' + fields.project,
      text: 'New website project enquiry\n\n' + names.map(name =>
        name + ': ' + (fields[name] || 'Not specified')).join('\n\n')
    };

    const notified = await sendViaResend(apiKey, notification, 'website-inquiry/notification/' + hash, 'Business notification');
    if (!notified) return; // Never promise a receipt when the studio was not notified.

    await sendViaResend(
      apiKey,
      acknowledgement(fields.name, fields.email),
      'website-inquiry/acknowledgement/' + hash,
      'Customer acknowledgement'
    );
  }
};
