// Outils communs aux fonctions Meta (API Conversions). 2026-12-04.
import { createHash } from 'node:crypto';

export const PIXEL_ID = '2092349601673992';

const sha = (v) => createHash('sha256').update(v).digest('hex');

// Normalisation demandée par Meta avant le hachage : minuscules, sans espaces ; téléphone en chiffres
// avec l'indicatif du pays (1 pour le Canada).
export function identiteHachee(u) {
  if (!u || typeof u !== 'object') return {};
  const out = {};
  const email = typeof u.email === 'string' ? u.email.trim().toLowerCase() : '';
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { out.em = [sha(email)]; out.external_id = [sha(email)]; }
  let tel = typeof u.phone === 'string' ? u.phone.replace(/\D/g, '') : '';
  if (tel.length === 10) tel = '1' + tel;
  if (tel.length >= 11 && tel.length <= 15) out.ph = [sha(tel)];
  const nom = (v) => (typeof v === 'string' ? v.trim().toLowerCase().normalize('NFC') : '');
  if (nom(u.first_name)) out.fn = [sha(nom(u.first_name))];
  if (nom(u.last_name)) out.ln = [sha(nom(u.last_name))];
  if (Object.keys(out).length) out.country = [sha('ca')];
  return out;
}

export function lireTemoin(cookie, nom) {
  const m = (cookie || '').match(new RegExp('(?:^|;\\s*)' + nom + '=([^;]+)'));
  return m ? decodeURIComponent(m[1]) : undefined;
}

export async function envoyerMeta(evenement) {
  const jeton = process.env.META_CAPI_TOKEN;
  if (!jeton) return { envoye: false, raison: 'sans jeton' };
  const charge = { data: [evenement] };
  if (process.env.META_TEST_EVENT_CODE) charge.test_event_code = process.env.META_TEST_EVENT_CODE;
  try {
    const r = await fetch(`https://graph.facebook.com/v21.0/${PIXEL_ID}/events?access_token=${encodeURIComponent(jeton)}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(charge),
    });
    if (!r.ok) { console.error('CAPI refusé', r.status, (await r.text()).slice(0, 300)); return { envoye: false, raison: 'refusé ' + r.status }; }
    return { envoye: true };
  } catch (e) {
    console.error('CAPI injoignable', String(e).slice(0, 200));
    return { envoye: false, raison: 'injoignable' };
  }
}
