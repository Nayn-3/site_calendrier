// Suivi du stock de calendriers à partir des ventes Stripe.
//
// Le stock n'est enregistré nulle part : à chaque appel, on recompte les
// calendriers vendus via les deux liens de paiement. Stripe reste donc la
// seule source de vérité, et un appel en double ne fausse jamais le compte.

// Les deux liens de paiement actuels du site (mêmes adresses que dans site/index.html).
export const LIEN_1 = 'https://buy.stripe.com/4gM00iexS2X05nD3tn14402'; // 1 calendrier, 29 € + 3,99 € de port
export const LIEN_2 = 'https://buy.stripe.com/aFacN4blG7dgeYd9RL14403'; // 2 calendriers ou plus, port offert

// Anciens liens (précommande à 30 €) : leurs ventes restent comptées dans le stock,
// et ils sont désactivés automatiquement s'ils sont encore actifs.
export const ANCIENS_LIENS = [
  'https://buy.stripe.com/cNibJ00H2eFIdU99RL14400',
  'https://buy.stripe.com/9B69AS89u2X0dU9d3X14401',
];

export function reglages(env = process.env) {
  return {
    stockTotal: parseInt(env.STOCK_TOTAL || '50', 10),
    maxParCommande: parseInt(env.MAX_PAR_COMMANDE || '10', 10),
  };
}

// Retrouve les objets « lien de paiement » Stripe à partir de leurs adresses.
export async function trouverLiens(stripe) {
  const liens = { anciens: [] };
  for await (const lien of stripe.paymentLinks.list({ limit: 100 })) {
    if (lien.url === LIEN_1) liens.un = lien;
    if (lien.url === LIEN_2) liens.plusieurs = lien;
    if (ANCIENS_LIENS.includes(lien.url)) liens.anciens.push(lien);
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
// Si les deux liens utilisent des produits différents, on retient la plus grande valeur
// (la métadonnée n'est à renseigner que sur un seul produit, on ne l'additionne pas).
export async function ventesDirectes(stripe, liens) {
  try {
    const produits = new Set();
    for (const lien of [liens.un, liens.plusieurs]) {
      const lignes = await stripe.paymentLinks.listLineItems(lien.id, { limit: 1 });
      const prix = lignes.data[0]?.price;
      const id = typeof prix?.product === 'string' ? prix.product : prix?.product?.id;
      if (id) produits.add(id);
    }
    let max = 0;
    for (const id of produits) {
      const produit = await stripe.products.retrieve(id);
      const n = parseInt(produit.metadata?.ventes_directes || '0', 10);
      if (Number.isFinite(n) && n > max) max = n;
    }
    return max;
  } catch (err) {
    console.warn('Lecture des ventes directes impossible :', err.message);
    return 0;
  }
}

export async function calculerStock(stripe, env = process.env) {
  const { stockTotal } = reglages(env);
  const liens = await trouverLiens(stripe);
  let enLigne = 0;
  for (const lien of [liens.un, liens.plusieurs, ...liens.anciens]) {
    enLigne += await vendusParLien(stripe, lien.id);
  }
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

  // Les anciens liens (ancien prix) ne doivent plus servir
  for (const ancien of liens.anciens) {
    if (ancien.active) {
      await stripe.paymentLinks.update(ancien.id, { active: false });
      ancien.active = false;
      actions.push('ancien lien désactivé');
    }
  }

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
