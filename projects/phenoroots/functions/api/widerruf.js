// Cloudflare Pages Function: POST /api/widerruf
// Nimmt den Online-Widerruf an (§ 356a BGB, seit 19.06.2026), schickt ihn an
// Phenoroots und bestätigt dem Kunden den Eingang mit Inhalt, Datum und Uhrzeit.
//
// Mailversand über die HTTP-API von Brevo (EU-Anbieter). Umgebungsvariablen in
// Cloudflare Pages (Einstellungen → Variablen und Geheimnisse):
//   BREVO_API_KEY  Geheimnis, API-Schlüssel aus Brevo
//   MAIL_FROM      Absender, in Brevo verifiziert, z. B. widerruf@phenoroots.de
//   MAIL_TO        Empfänger bei Phenoroots, z. B. info@phenoroots.de

const MAX = { name: 120, order: 120, email: 200, items: 2000 };

function json(body, status) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

function clean(value, max) {
  return String(value || '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max);
}

async function sendMail(env, { to, replyTo, subject, text }) {
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': env.BREVO_API_KEY, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      sender: { name: 'Phenoroots', email: env.MAIL_FROM },
      to: [{ email: to }],
      replyTo: replyTo ? { email: replyTo } : undefined,
      subject,
      textContent: text,
    }),
  });
  if (!res.ok) throw new Error('Brevo ' + res.status + ': ' + (await res.text()).slice(0, 300));
}

export async function onRequestPost({ request, env }) {
  if (!env.BREVO_API_KEY || !env.MAIL_FROM || !env.MAIL_TO) {
    return json({ ok: false, error: 'not_configured' }, 503);
  }

  let data;
  try {
    const type = request.headers.get('Content-Type') || '';
    data = type.includes('application/json')
      ? await request.json()
      : Object.fromEntries(await request.formData());
  } catch {
    return json({ ok: false, error: 'bad_request' }, 400);
  }

  // Honeypot: Menschen sehen das Feld nicht, Bots füllen es aus.
  if (clean(data.website, 200)) return json({ ok: true }, 200);

  const name = clean(data.name, MAX.name);
  const order = clean(data.order, MAX.order);
  const email = clean(data.email, MAX.email);
  const items = clean(data.items, MAX.items);

  if (!name || !order || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return json({ ok: false, error: 'invalid' }, 422);
  }

  const now = new Date();
  const received = new Intl.DateTimeFormat('de-DE', {
    timeZone: 'Europe/Berlin', dateStyle: 'long', timeStyle: 'medium',
  }).format(now) + ' Uhr (deutsche Zeit)';
  const ref = 'W-' + now.toISOString().slice(0, 10).replace(/-/g, '') + '-' +
    crypto.randomUUID().slice(0, 6).toUpperCase();

  const declaration =
    'Hiermit widerrufe ich den von mir abgeschlossenen Vertrag.\n\n' +
    'Name: ' + name + '\n' +
    'Bestellung (Nummer oder Datum): ' + order + '\n' +
    'E-Mail: ' + email + '\n' +
    'Ware(n): ' + (items || '-') + '\n\n' +
    'Eingegangen am: ' + received + '\n' +
    'Vorgangsnummer: ' + ref;

  try {
    // Zuerst an Phenoroots: Kommt diese Mail nicht an, soll der Kunde keine Bestätigung bekommen.
    await sendMail(env, {
      to: env.MAIL_TO,
      replyTo: email,
      subject: 'Widerruf ' + ref + ' – ' + order,
      text: 'Über die Widerrufsfunktion auf phenoroots.de ist ein Widerruf eingegangen.\n\n' + declaration,
    });
    await sendMail(env, {
      to: email,
      replyTo: env.MAIL_TO,
      subject: 'Eingangsbestätigung deines Widerrufs (' + ref + ')',
      text:
        'Hallo ' + name + ',\n\n' +
        'wir haben deinen Widerruf erhalten. Das hast du uns übermittelt:\n\n' +
        declaration + '\n\n' +
        'Wie es weitergeht (Rücksendung, Erstattung), steht in unserer Widerrufsbelehrung:\n' +
        'https://phenoroots.de/widerruf.html\n\n' +
        'Fragen? Antworte einfach auf diese E-Mail.\n\n' +
        'Phenoroots\nhttps://phenoroots.de/impressum.html',
    });
  } catch (err) {
    console.error(err);
    return json({ ok: false, error: 'send_failed' }, 502);
  }

  return json({ ok: true, ref, received }, 200);
}

export function onRequest() {
  return json({ ok: false, error: 'method_not_allowed' }, 405);
}
