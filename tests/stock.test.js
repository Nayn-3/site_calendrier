// Tests de la logique de stock avec un faux client Stripe (aucun appel réseau).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appliquerStock, LIEN_1, LIEN_2, ANCIENS_LIENS } from '../netlify/lib/stock.js';

function fauxStripe({ ventesUn = [], ventesPlusieurs = [], ventesAnciens = [], anciensActifs = false, max = 5, actifs = [true, true], direct }) {
  const liens = [
    { id: 'plink_autre', url: 'https://buy.stripe.com/autre', active: true },
    { id: 'plink_1', url: LIEN_1, active: actifs[0] },
    { id: 'plink_2', url: LIEN_2, active: actifs[1] },
    { id: 'plink_ancien_1', url: ANCIENS_LIENS[0], active: anciensActifs },
    { id: 'plink_ancien_2', url: ANCIENS_LIENS[1], active: anciensActifs },
  ];
  // une vente = un nombre (quantité) ou { q, rembourse: true }
  const session = (v) => {
    const q = typeof v === 'number' ? v : v.q;
    return {
      payment_status: 'paid',
      payment_intent: { latest_charge: { refunded: typeof v === 'object' && !!v.rembourse } },
      line_items: { data: [{ quantity: q }] },
    };
  };
  const sessions = { plink_1: ventesUn.map(session), plink_2: ventesPlusieurs.map(session), plink_ancien_1: ventesAnciens.map(session) };
  const appels = [];
  const iter = (arr) => ({ async *[Symbol.asyncIterator]() { yield* arr; } });
  return {
    appels,
    paymentLinks: {
      list: () => iter(liens),
      listLineItems: async () => ({ data: [{ id: 'li_1', price: { product: 'prod_1' }, adjustable_quantity: { enabled: true, minimum: 2, maximum: max } }] }),
      update: async (id, params) => { appels.push({ id, params }); return {}; },
    },
    products: {
      retrieve: async () => ({ metadata: direct === undefined ? {} : { ventes_directes: String(direct) } }),
    },
    checkout: {
      sessions: {
        list: (p) => {
          assert.equal(p.status, 'complete');
          return iter(sessions[p.payment_link] || []);
        },
      },
    },
  };
}

const env = { STOCK_TOTAL: '50', MAX_PAR_COMMANDE: '5' };

test('stock large : rien ne change', async () => {
  const s = fauxStripe({ ventesUn: [1, 1, 1], ventesPlusieurs: [2, 3] });
  const r = await appliquerStock(s, env);
  assert.equal(r.vendus, 8);
  assert.equal(r.restant, 42);
  assert.deepEqual(s.appels, []);
});

test('il en reste 3 : quantité max du lien 2 réduite à 3', async () => {
  const s = fauxStripe({ ventesUn: Array(37).fill(1), ventesPlusieurs: [5, 5] });
  const r = await appliquerStock(s, env);
  assert.equal(r.restant, 3);
  assert.equal(s.appels.length, 1);
  assert.equal(s.appels[0].id, 'plink_2');
  assert.equal(s.appels[0].params.line_items[0].adjustable_quantity.maximum, 3);
});

test('il en reste 1 : lien 2 désactivé, lien 1 actif', async () => {
  const s = fauxStripe({ ventesUn: Array(39).fill(1), ventesPlusieurs: [5, 5] });
  const r = await appliquerStock(s, env);
  assert.equal(r.restant, 1);
  assert.deepEqual(s.appels, [{ id: 'plink_2', params: { active: false } }]);
});

test('épuisé (et même dépassé) : les deux liens désactivés', async () => {
  const s = fauxStripe({ ventesUn: Array(41).fill(1), ventesPlusieurs: [5, 5] });
  const r = await appliquerStock(s, env);
  assert.equal(r.vendus, 51);
  assert.equal(r.restant, 0);
  assert.deepEqual(s.appels.map((a) => [a.id, a.params.active]), [['plink_2', false], ['plink_1', false]]);
});

test('liens déjà désactivés : aucun appel inutile', async () => {
  const s = fauxStripe({ ventesUn: Array(50).fill(1), actifs: [false, false] });
  await appliquerStock(s, env);
  assert.deepEqual(s.appels, []);
});

test('lien introuvable : erreur explicite', async () => {
  const s = fauxStripe({});
  s.paymentLinks.list = () => ({ async *[Symbol.asyncIterator]() {} });
  await assert.rejects(() => appliquerStock(s, env), /introuvables/);
});

test('les commandes remboursées ne comptent pas', async () => {
  const s = fauxStripe({ ventesUn: [1, { q: 1, rembourse: true }], ventesPlusieurs: [{ q: 3, rembourse: true }, 2] });
  const r = await appliquerStock(s, env);
  assert.equal(r.vendus, 3);
  assert.equal(r.restant, 47);
});

test('les ventes directes notées dans Stripe sont décomptées', async () => {
  const s = fauxStripe({ ventesUn: [1, 1], ventesPlusieurs: [2], direct: 3 });
  const r = await appliquerStock(s, env);
  assert.equal(r.enLigne, 4);
  assert.equal(r.direct, 3);
  assert.equal(r.restant, 43);
});

test('ventes directes : valeur absente ou invalide = 0', async () => {
  for (const direct of [undefined, 'abc', '-2']) {
    const r = await appliquerStock(fauxStripe({ ventesUn: [1], direct }), env);
    assert.equal(r.direct, 0);
    assert.equal(r.restant, 49);
  }
});

test('les ventes directes peuvent épuiser le stock et couper les liens', async () => {
  const s = fauxStripe({ ventesUn: Array(45).fill(1), direct: 5 });
  const r = await appliquerStock(s, env);
  assert.equal(r.restant, 0);
  assert.equal(r.liens.un.active, false);
  assert.equal(r.liens.plusieurs.active, false);
});

test('erreur de lecture du produit : on continue sans les ventes directes', async () => {
  const s = fauxStripe({ ventesUn: [1] });
  s.products.retrieve = async () => { throw new Error('permission'); };
  const r = await appliquerStock(s, env);
  assert.equal(r.restant, 49);
});

test('les ventes des anciens liens (précommande) restent comptées', async () => {
  const s = fauxStripe({ ventesUn: [1], ventesPlusieurs: [2], ventesAnciens: [1, 1, 3] });
  const r = await appliquerStock(s, env);
  assert.equal(r.enLigne, 8);
  assert.equal(r.restant, 42);
  assert.deepEqual(s.appels, []); // anciens liens déjà inactifs : rien à faire
});

test('les anciens liens encore actifs sont désactivés', async () => {
  const s = fauxStripe({ anciensActifs: true });
  const r = await appliquerStock(s, env);
  assert.deepEqual(s.appels.map((a) => [a.id, a.params.active]), [['plink_ancien_1', false], ['plink_ancien_2', false]]);
  assert.ok(r.actions.includes('ancien lien désactivé'));
});

test('quantité max par défaut : 10', async () => {
  const s = fauxStripe({ max: 10 });
  await appliquerStock(s, { STOCK_TOTAL: '50' });
  assert.deepEqual(s.appels, []);
});
