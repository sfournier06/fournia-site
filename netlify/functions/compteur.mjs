// Compteur anonyme du parcours (2026-12-08). Compte ce que le pixel et GA4 ne voient pas : les visiteurs
// qui ignorent ou refusent le bandeau. AUCUNE donnée personnelle : pas de témoin, pas d'IP conservée,
// pas d'identifiant, pas d'empreinte. On garde seulement : le jour, l'étape, la source (meta / autre).
// Chaque passage = une entrée vide dans le stockage Netlify Blobs « compteur » (clé jour/etape/source/aléatoire),
// additionnées à la lecture (scripts/compteur-rapport.mjs). Les robots déclarés sont ignorés.
import { getStore } from '@netlify/blobs';

const ETAPES = new Set([
  'arrivee', 'reste_15s', 'defile_50', 'vsl_autoplay', 'vsl_lecture', 'vsl_25', 'vsl_50', 'vsl_75', 'vsl_95',
  'clic_diagnostic', 'form_vu', 'formulaire_qualifie', 'formulaire_non_qualifie', 'clic_reserver', 'reservation',
  // Bandeau de témoins sur la landing (2026-12-14) : choix compté sans rien de personnel, pour connaître le taux d'acceptation.
  'consent_affiche', 'consent_oui', 'consent_non', 'consent_deja_oui', 'consent_deja_non',
  // Visite15s réellement envoyée à Meta (visiteur resté 15 s ET « oui » au bandeau).
  'meta_visite15s',
]);
const ROBOT = /bot|crawl|spider|slurp|preview|headless|lighthouse|facebookexternalhit|meta-externalagent/i;

export default async (req) => {
  if (req.method !== 'POST') return new Response(null, { status: 405 });
  if (ROBOT.test(req.headers.get('user-agent') || '')) return new Response(null, { status: 204 });
  let d;
  try { d = JSON.parse(await req.text()); } catch { return new Response(null, { status: 400 }); }
  const etape = String(d.etape || '');
  if (!ETAPES.has(etape)) return new Response(null, { status: 400 });
  const source = d.source === 'meta' ? 'meta' : 'autre';
  const jour = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Toronto' });
  // Nom de la pub (utm_content), 4e segment de la clé (2026-12-14). « macro » = Meta n'a pas remplacé {{ad.name}}.
  const brut = String(d.pub || '');
  const pub = brut.includes('{') ? 'macro' : (brut.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').slice(0, 60) || '-');
  try {
    await getStore('compteur').set(`${jour}/${etape}/${source}/${pub}/${crypto.randomUUID()}`, '');
  } catch (e) {
    console.error('compteur', String(e).slice(0, 200));
  }
  return new Response(null, { status: 204 });
};

export const config = { path: '/api/compteur' };
