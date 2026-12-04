// Événements Meta côté serveur (API Conversions), 2026-12-04.
// Le navigateur envoie le même événement au pixel ET ici, avec le même event_id : Meta garde un seul
// des deux (déduplication). Le serveur rattrape ce que les bloqueurs de pub et Safari coupent.
// Appelé seulement après « Accepter » au bandeau (window.fourniaMeta, Consentement.astro).
// Aucune donnée nominative : IP, navigateur et témoins Meta (_fbp, _fbc) seulement.
// Secret : META_CAPI_TOKEN (jeton du jeu de données, Gestionnaire d'événements). Sans lui : aucun envoi.
// Test : META_TEST_EVENT_CODE (facultatif) fait apparaître les événements dans « Tester les événements ».

const PIXEL_ID = '2092349601673992';
const PERMIS = new Set([
  'Lead', 'InitiateCheckout', 'Schedule',
  'VSL_25', 'VSL_50', 'VSL_75', 'VSL_95', 'clic_diagnostic_landing',
]);

function lireTemoin(cookie, nom) {
  const m = (cookie || '').match(new RegExp('(?:^|;\\s*)' + nom + '=([^;]+)'));
  return m ? decodeURIComponent(m[1]) : undefined;
}

export default async (req, context) => {
  if (req.method !== 'POST') return new Response(null, { status: 405 });
  const jeton = process.env.META_CAPI_TOKEN;
  if (!jeton) return new Response(null, { status: 204 });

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
  };
  const custom_data = {};
  for (const [k, v] of Object.entries(corps.custom_data || {})) {
    if (typeof v === 'string' || typeof v === 'number') custom_data[k] = String(v).slice(0, 100);
  }

  const charge = {
    data: [{
      event_name: nom,
      event_time: Math.floor(Date.now() / 1000),
      event_id: id,
      action_source: 'website',
      event_source_url: origine.slice(0, 500),
      user_data,
      custom_data,
    }],
  };
  if (process.env.META_TEST_EVENT_CODE) charge.test_event_code = process.env.META_TEST_EVENT_CODE;

  try {
    const r = await fetch(`https://graph.facebook.com/v21.0/${PIXEL_ID}/events?access_token=${encodeURIComponent(jeton)}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(charge),
    });
    if (!r.ok) console.error('CAPI refusé', r.status, (await r.text()).slice(0, 300));
  } catch (e) {
    console.error('CAPI injoignable', String(e).slice(0, 200));
  }
  return new Response(null, { status: 204 });
};

export const config = { path: '/api/evenement' };
