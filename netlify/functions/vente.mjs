// Vente renvoyée à Meta (Purchase + valeur), 2026-12-04.
// Appelée par un webhook de la plateforme quand un client paie (facture payée / contrat signé), pour que
// Meta voie quelles pubs mènent à des ventes, pas seulement à des prospects.
// Sécurité : en-tête x-fournia-cle (ou ?cle=) égal au secret VENTE_CLE. Sinon : 401.
// Corps attendu (JSON) : email, phone, first_name, last_name, value (dollars), currency (CAD par défaut),
// order_id (numéro de facture : sert d'identifiant, une même facture n'est comptée qu'une fois).
import { identiteHachee, envoyerMeta } from '../lib/meta.mjs';

export default async (req) => {
  if (req.method !== 'POST') return new Response(null, { status: 405 });
  const cle = process.env.VENTE_CLE;
  const recue = req.headers.get('x-fournia-cle') || new URL(req.url).searchParams.get('cle');
  if (!cle || recue !== cle) return new Response(null, { status: 401 });

  let d;
  try { d = await req.json(); } catch { return new Response(null, { status: 400 }); }
  // Montant : accepte 1250, "1250.00", "1 250,00 $" ou "1,250.00".
  let brut = String(d.value ?? '').replace(/[\s $]/g, '');
  brut = /,\d{1,2}$/.test(brut) ? brut.replace(/\./g, '').replace(',', '.') : brut.replace(/,/g, '');
  const valeur = Number(brut.replace(/[^0-9.]/g, ''));
  const facture = String(d.order_id || '').slice(0, 80);
  const user_data = identiteHachee(d);
  if (!(valeur > 0) || !facture || !user_data.em && !user_data.ph) return new Response(null, { status: 400 });

  const r = await envoyerMeta({
    event_name: 'Purchase',
    event_time: Math.floor(Date.now() / 1000),
    event_id: 'vente-' + facture,
    action_source: 'system_generated',
    user_data,
    custom_data: { value: Math.round(valeur * 100) / 100, currency: String(d.currency || 'CAD').toUpperCase().slice(0, 3), order_id: facture },
  });
  return new Response(JSON.stringify(r), { status: r.envoye ? 200 : 202, headers: { 'Content-Type': 'application/json' } });
};

export const config = { path: '/api/vente' };
