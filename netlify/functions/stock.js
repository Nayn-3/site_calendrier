// Renvoie le stock restant pour l'afficher sur la page (« Plus que X exemplaires »).
// Ajuste aussi les liens de paiement au passage : une vente directe notée dans Stripe
// est prise en compte sans attendre la prochaine commande en ligne.
// Réponse mise en cache 1 minute pour ne pas interroger Stripe à chaque visite.
import Stripe from 'stripe';
import { appliquerStock } from '../lib/stock.js';

export const config = { path: '/api/stock' };

export default async () => {
  if (!process.env.STRIPE_SECRET_KEY) {
    return Response.json({ erreur: 'non configuré' }, { status: 503 });
  }
  try {
    const { restant, total, liens, actions } = await appliquerStock(new Stripe(process.env.STRIPE_SECRET_KEY));
    if (actions.length) console.log('Stock ajusté depuis /api/stock :', actions.join(' ; '));
    return Response.json(
      { restant, total, un: liens.un.active, plusieurs: liens.plusieurs.active },
      { headers: { 'Cache-Control': 'public, max-age=60', 'Netlify-CDN-Cache-Control': 'public, s-maxage=60' } },
    );
  } catch (err) {
    console.error('Lecture du stock impossible :', err.message);
    return Response.json({ erreur: 'indisponible' }, { status: 503 });
  }
};
