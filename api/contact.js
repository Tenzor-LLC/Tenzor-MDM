// Vercel serverless function: POST /api/contact
// Emails early-access requests to info@tenzorllc.com through Resend (https://resend.com).
//
// Environment variables (Vercel > Project > Settings > Environment Variables):
//   RESEND_API_KEY  required. Create in Resend after verifying the tenzorllc.com domain.
//   FORM_TO         optional. Defaults to info@tenzorllc.com
//   FORM_FROM       optional. Defaults to "Tenzor Solutions <forms@tenzorllc.com>"
//                   (must be an address on a domain verified in Resend)

const TO = process.env.FORM_TO || 'info@tenzorllc.com';
const FROM = process.env.FORM_FROM || 'Tenzor Solutions <forms@tenzorllc.com>';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const LIMITS = { name: 120, company: 160, email: 200, segment: 120, region: 200, message: 2000 };
const MIN_FILL_MS = 3000;            // Faster than this is almost certainly a bot.
const WINDOW_MS = 10 * 60 * 1000;    // Rate limit: 5 requests per IP per 10 minutes,
const MAX_PER_WINDOW = 5;            // per warm instance (best effort on serverless).
const hits = new Map();

function clean(value, max) {
  return String(value == null ? '' : value).replace(/\r\n?/g, '\n').trim().slice(0, max);
}
function oneLine(value) {
  return value.replace(/[\r\n]+/g, ' ');   // No line breaks in headers or subject.
}
function rateLimited(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > MAX_PER_WINDOW;
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
  if (rateLimited(ip)) return res.status(429).json({ error: 'Too many requests. Try again later.' });

  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch (e) { body = {}; }
  }
  body = body || {};

  // Spam checks: hidden honeypot field filled, or the form was submitted too fast.
  // Answer 200 so bots get no signal, but send nothing.
  const startedAt = Number(body.t);
  if (body.website || (startedAt && Date.now() - startedAt < MIN_FILL_MS)) {
    return res.status(200).json({ ok: true });
  }

  const data = {};
  for (const key of Object.keys(LIMITS)) data[key] = clean(body[key], LIMITS[key]);

  const missing = ['name', 'company', 'email', 'segment', 'region'].filter((k) => !data[k]);
  if (missing.length) return res.status(400).json({ error: 'Missing fields', fields: missing });
  if (!EMAIL_RE.test(data.email)) return res.status(400).json({ error: 'Invalid email', fields: ['email'] });

  if (!process.env.RESEND_API_KEY) {
    console.error('contact: RESEND_API_KEY is not set');
    return res.status(500).json({ error: 'Form is not configured' });
  }

  const text = [
    'New early access request from the Tenzor Solutions site',
    '',
    `Name:          ${data.name}`,
    `Company:       ${data.company}`,
    `Work email:    ${data.email}`,
    `What they sell: ${data.segment}`,
    `Region first:  ${data.region}`,
    '',
    'Anything else:',
    data.message || '(left blank)',
    '',
    `Submitted: ${new Date().toISOString()}`,
  ].join('\n');

  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: FROM,
        to: [TO],
        reply_to: data.email,
        subject: oneLine(`Early access: ${data.company} (${data.segment}, ${data.region})`).slice(0, 200),
        text,
      }),
    });
    if (!r.ok) {
      console.error('contact: Resend error', r.status, await r.text());
      return res.status(502).json({ error: 'Could not send' });
    }
    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error('contact: send failed', err);
    return res.status(502).json({ error: 'Could not send' });
  }
};
