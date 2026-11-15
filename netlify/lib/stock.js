// Suivi du stock de calendriers à partir des ventes Stripe.
//
// Le stock n'est enregistré nulle part : à chaque appel, on recompte les
// calendriers vendus via les deux liens de paiement. Stripe reste donc la
// seule source de vérité, et un appel en double ne fausse jamais le compte.

// Les deux liens de paiement du site (mêmes adresses que dans index.html).
export const LIEN_1 = 'https://buy.stripe.com/cNibJ00H2eFIdU99RL14400'; // 1 calendrier
export const LIEN_2 = 'https://buy.stripe.com/9B69AS89u2X0dU9d3X14401'; // 2 calendriers ou plus

export function reglages(env = process.env) {
  return {
    stockTotal: parseInt(env.STOCK_TOTAL || '50', 10),
    maxParCommande: parseInt(env.MAX_PAR_COMMANDE || '5', 10),
  };
}

// Retrouve les objets « lien de paiement » Stripe à partir de leurs adresses.
export async function trouverLiens(stripe) {
  const liens = {};
  for await (const lien of stripe.paymentLinks.list({ limit: 100 })) {
    if (lien.url === LIEN_1) liens.un = lien;
    if (lien.url === LIEN_2) liens.plusieurs = lien;
  }
  if (!liens.un || !liens.plusieurs) {
    throw new Error('Liens de paiement introuvables dans Stripe : vérifier LIEN_1 et LIEN_2 dans netlify/lib/stock.js');
  }
  return liens;
}

// Nombre de calendriers payés via un lien (somme des quantités des commandes terminées).
// Les commandes entièrement remboursées ne comptent pas (achats test, annulations).
async function vendusParLien(stripe, lienId) {
  let total = 0;
  const sessions = stripe.checkout.sessions.list({
    payment_link: lienId,
    status: 'complete',
    limit: 100,
    expand: ['data.line_items', 'data.payment_intent.latest_charge'],
  });
  for await (const session of sessions) {
    if (session.payment_status !== 'paid') continue;
    if (session.payment_intent?.latest_charge?.refunded) continue; // remboursée en totalité
    for (const ligne of session.line_items?.data || []) total += ligne.quantity || 0;
  }
  return total;
}

// Ventes faites en direct (main propre, marché…), notées à la main dans Stripe :
// Catalogue de produits → le calendrier → Métadonnées → clé « ventes_directes » = nombre total vendu en direct.
// Modifiable à tout moment depuis le tableau de bord, sans remettre le site en ligne.
export async function ventesDirectes(stripe, liens) {
  try {
    const lignes = await stripe.paymentLinks.listLineItems(liens.un.id, { limit: 1 });
    const prix = lignes.data[0]?.price;
    const produitId = typeof prix?.product === 'string' ? prix.product : prix?.product?.id;
    if (!produitId) return 0;
    const produit = await stripe.products.retrieve(produitId);
    const n = parseInt(produit.metadata?.ventes_directes || '0', 10);
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch (err) {
    console.warn('Lecture des ventes directes impossible :', err.message);
    return 0;
  }
}

export async function calculerStock(stripe, env = process.env) {
  const { stockTotal } = reglages(env);
  const liens = await trouverLiens(stripe);
  const enLigne =
    (await vendusParLien(stripe, liens.un.id)) +
    (await vendusParLien(stripe, liens.plusieurs.id));
  const direct = await ventesDirectes(stripe, liens);
  const vendus = enLigne + direct;
  return { liens, enLigne, direct, vendus, restant: Math.max(0, stockTotal - vendus), total: stockTotal };
}

// Adapte les liens au stock restant :
//  - lien « 2 ou plus » : quantité max = min(MAX_PAR_COMMANDE, restant), désactivé s'il reste moins de 2 ;
//  - lien « 1 calendrier » : désactivé quand il n'en reste plus.
// Ne réactive jamais un lien : en cas de remboursement, on le réactive à la main dans Stripe.
export async function appliquerStock(stripe, env = process.env) {
  const { maxParCommande } = reglages(env);
  const stock = await calculerStock(stripe, env);
  const { liens, restant } = stock;
  const actions = [];

  if (liens.plusieurs.active) {
    if (restant < 2) {
      await stripe.paymentLinks.update(liens.plusieurs.id, { active: false });
      liens.plusieurs.active = false;
      actions.push('lien « 2 ou plus » désactivé');
    } else {
      const lignes = await stripe.paymentLinks.listLineItems(liens.plusieurs.id, { limit: 1 });
      const ligne = lignes.data[0];
      const maxVoulu = Math.min(maxParCommande, restant);
      const maxActuel = ligne?.adjustable_quantity?.maximum;
      if (ligne && maxActuel !== maxVoulu) {
        await stripe.paymentLinks.update(liens.plusieurs.id, {
          line_items: [{
            id: ligne.id,
            quantity: 2,
            adjustable_quantity: { enabled: true, minimum: 2, maximum: maxVoulu },
          }],
        });
        actions.push(`quantité max du lien « 2 ou plus » : ${maxVoulu}`);
      }
    }
  }

  if (liens.un.active && restant < 1) {
    await stripe.paymentLinks.update(liens.un.id, { active: false });
    liens.un.active = false;
    actions.push('lien « 1 calendrier » désactivé');
  }

  return { ...stock, actions };
}
