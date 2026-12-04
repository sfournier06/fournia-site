// Formulaire du diagnostic -> contact dans la plateforme (SaaS AI System), 2026-12-04.
// But : la plateforme connaît la personne dès le formulaire, pour la relancer si elle ne réserve pas
// (workflow « Formulaire sans réservation », étiquette diagnostic-qualifie). La personne remplit ce
// formulaire pour être contactée : c'est la finalité annoncée. Netlify Forms garde sa copie.
// Secrets : SAAS_PRIVATE_INTEGRATION_TOKEN et SAAS_LOCATION_ID. Sans eux : aucun envoi.

const API = 'https://services.leadconnectorhq.com';

function propre(v, max = 120) {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

export default async (req) => {
  if (req.method !== 'POST') return new Response(null, { status: 405 });
  const jeton = process.env.SAAS_PRIVATE_INTEGRATION_TOKEN;
  const location = process.env.SAAS_LOCATION_ID;
  if (!jeton || !location) return new Response(null, { status: 204 });

  let d;
  try { d = await req.json(); } catch { return new Response(null, { status: 400 }); }
  if (propre(d['bot-field'])) return new Response(null, { status: 204 });

  const courriel = propre(d.courriel, 200).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(courriel)) return new Response(null, { status: 400 });

  const qualifie = d.qualifie === 'oui';
  const tags = ['diagnostic-formulaire', qualifie ? 'diagnostic-qualifie' : 'diagnostic-non-qualifie'];
  const source = propre(d.utm_source, 40).toLowerCase().replace(/[^a-z0-9-]/g, '');
  if (source) tags.push('source-' + source);
  if (propre(d.utm_medium, 20) === 'paid') tags.push('pub-payante');

  const contact = {
    locationId: location,
    firstName: propre(d.prenom, 60) || undefined,
    lastName: propre(d.nom, 60) || undefined,
    email: courriel,
    phone: propre(d.telephone, 30) || undefined,
    companyName: propre(d.entreprise, 120) || undefined,
    source: 'fournia.net diagnostic' + (propre(d.de, 40) ? ' (' + propre(d.de, 40) + ')' : ''),
  };
  const entetes = { Authorization: `Bearer ${jeton}`, Version: '2021-07-28', 'Content-Type': 'application/json', Accept: 'application/json' };

  try {
    // 1) Créer ou mettre à jour le contact (sans toucher à ses étiquettes existantes).
    const r = await fetch(`${API}/contacts/upsert`, { method: 'POST', headers: entetes, body: JSON.stringify(contact) });
    if (!r.ok) { console.error('Plateforme refusée (upsert)', r.status, (await r.text()).slice(0, 300)); return new Response(null, { status: 204 }); }
    const id = (await r.json())?.contact?.id;
    // 2) Ajouter les étiquettes : c'est l'ajout de diagnostic-qualifie qui déclenche le workflow de relance.
    if (id) {
      const t = await fetch(`${API}/contacts/${id}/tags`, { method: 'POST', headers: entetes, body: JSON.stringify({ tags }) });
      if (!t.ok) console.error('Plateforme refusée (tags)', t.status, (await t.text()).slice(0, 300));
    }
  } catch (e) {
    console.error('Plateforme injoignable', String(e).slice(0, 200));
  }
  return new Response(null, { status: 204 });
};

export const config = { path: '/api/lead' };
