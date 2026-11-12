// Renvoie le stock restant pour l'afficher sur la page (« Plus que X exemplaires »).
// Réponse mise en cache 1 minute pour ne pas interroger Stripe à chaque visite.
import Stripe from 'stripe';
import { calculerStock } from '../lib/stock.js';

export const config = { path: '/api/stock' };

export default async () => {
  if (!process.env.STRIPE_SECRET_KEY) {
    return Response.json({ erreur: 'non configuré' }, { status: 503 });
  }
  try {
    const { restant, total, liens } = await calculerStock(new Stripe(process.env.STRIPE_SECRET_KEY));
    return Response.json(
      { restant, total, un: liens.un.active, plusieurs: liens.plusieurs.active },
      { headers: { 'Cache-Control': 'public, max-age=60', 'Netlify-CDN-Cache-Control': 'public, s-maxage=60' } },
    );
  } catch (err) {
    console.error('Lecture du stock impossible :', err.message);
    return Response.json({ erreur: 'indisponible' }, { status: 503 });
  }
};
