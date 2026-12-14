// Événements Meta côté serveur (API Conversions), 2026-12-04.
// Le navigateur envoie le même événement au pixel ET ici, avec le même event_id : Meta garde un seul
// des deux (déduplication). Le serveur rattrape ce que les bloqueurs de pub et Safari coupent.
// Appelé seulement après « Accepter » au bandeau (window.fourniaMeta, Consentement.astro).
// Lead et InitiateCheckout : courriel, téléphone, prénom et nom du formulaire, HACHÉS ici (SHA-256)
// avant l'envoi, pour la qualité de correspondance. Les autres événements : IP, navigateur, _fbp, _fbc.
// Secret : META_CAPI_TOKEN. Sans lui : aucun envoi. Test : META_TEST_EVENT_CODE (facultatif).
import { identiteHachee, lireTemoin, envoyerMeta } from '../lib/meta.mjs';

const PERMIS = new Set([
  'Lead', 'InitiateCheckout', 'Schedule',
  'VSL_25', 'VSL_50', 'VSL_75', 'VSL_95', 'clic_diagnostic_landing', 'Visite15s',
]);
const AVEC_IDENTITE = new Set(['Lead', 'InitiateCheckout']);

export default async (req, context) => {
  if (req.method !== 'POST') return new Response(null, { status: 405 });
  if (!process.env.META_CAPI_TOKEN) return new Response(null, { status: 204 });

  let corps;
  try { corps = await req.json(); } catch { return new Response(null, { status: 400 }); }
  const nom = String(corps.event_name || '');
  const id = String(corps.event_id || '').slice(0, 100);
  if (!PERMIS.has(nom) || !id) return new Response(null, { status: 400 });

  const origine = String(corps.event_source_url || '');
  if (!/^https:\/\/(www\.)?fournia\.net\//.test(origine)) return new Response(null, { status: 400 });

  const cookie = req.headers.get('cookie');
  const user_data = {
    client_ip_address: context.ip,
    client_user_agent: req.headers.get('user-agent') || undefined,
    fbp: lireTemoin(cookie, '_fbp'),
    fbc: lireTemoin(cookie, '_fbc'),
    ...(AVEC_IDENTITE.has(nom) ? identiteHachee(corps.user) : {}),
  };
  const custom_data = {};
  for (const [k, v] of Object.entries(corps.custom_data || {})) {
    if (typeof v === 'string' || typeof v === 'number') custom_data[k] = String(v).slice(0, 100);
  }

  await envoyerMeta({
    event_name: nom,
    event_time: Math.floor(Date.now() / 1000),
    event_id: id,
    action_source: 'website',
    event_source_url: origine.slice(0, 500),
    user_data,
    custom_data,
  });
  return new Response(null, { status: 204 });
};

export const config = { path: '/api/evenement' };
