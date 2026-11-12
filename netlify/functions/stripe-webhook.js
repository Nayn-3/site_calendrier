// Appelé par Stripe après chaque paiement (webhook « checkout.session.completed »).
// Recompte les ventes et adapte ou désactive les liens de paiement.
import Stripe from 'stripe';
import { appliquerStock } from '../lib/stock.js';

export const config = { path: '/api/stripe-webhook' };

export default async (req) => {
  if (req.method !== 'POST') return new Response('Méthode non autorisée', { status: 405 });

  const { STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET } = process.env;
  if (!STRIPE_SECRET_KEY || !STRIPE_WEBHOOK_SECRET) {
    console.error('Variables STRIPE_SECRET_KEY / STRIPE_WEBHOOK_SECRET manquantes');
    return new Response('Configuration manquante', { status: 500 });
  }
  const stripe = new Stripe(STRIPE_SECRET_KEY);

  // Vérifie que l'appel vient bien de Stripe
  let event;
  try {
    const corps = await req.text();
    event = await stripe.webhooks.constructEventAsync(corps, req.headers.get('stripe-signature'), STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    console.warn('Signature Stripe invalide :', err.message);
    return new Response('Signature invalide', { status: 400 });
  }

  if (event.type !== 'checkout.session.completed') {
    return new Response('Événement ignoré', { status: 200 });
  }

  try {
    const r = await appliquerStock(stripe);
    console.log(`Stock : ${r.vendus} vendus, ${r.restant} restants. ${r.actions.join(' ; ') || 'aucun changement'}`);
    return Response.json({ vendus: r.vendus, restant: r.restant, actions: r.actions });
  } catch (err) {
    // Code 500 : Stripe renverra l'événement plus tard (nouvelles tentatives automatiques)
    console.error('Erreur de mise à jour du stock :', err.message);
    return new Response('Erreur', { status: 500 });
  }
};
