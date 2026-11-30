// Next.js App Router version of api/contact.js.
// Use this instead if the site lives inside the existing tenzorllc.com Next.js app:
// copy to app/api/contact/route.js. Same environment variables.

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

export async function POST(request) {
  const json = (status, obj) => Response.json(obj, { status, headers: { 'Cache-Control': 'no-store' } });
  const ip = (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';
  if (rateLimited(ip)) return json(429, { error: 'Too many requests. Try again later.' });

  let body = {};
  try { body = (await request.json()) || {}; } catch (e) { body = {}; }

  const startedAt = Number(body.t);
  if (body.website || (startedAt && Date.now() - startedAt < MIN_FILL_MS)) return json(200, { ok: true });

  const data = {};
  for (const key of Object.keys(LIMITS)) data[key] = clean(body[key], LIMITS[key]);
  const missing = ['name', 'company', 'email', 'segment', 'region'].filter((k) => !data[k]);
  if (missing.length) return json(400, { error: 'Missing fields', fields: missing });
  if (!EMAIL_RE.test(data.email)) return json(400, { error: 'Invalid email', fields: ['email'] });
  if (!process.env.RESEND_API_KEY) {
    console.error('contact: RESEND_API_KEY is not set');
    return json(500, { error: 'Form is not configured' });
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
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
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
      return json(502, { error: 'Could not send' });
    }
    return json(200, { ok: true });
  } catch (err) {
    console.error('contact: send failed', err);
    return json(502, { error: 'Could not send' });
  }
}
