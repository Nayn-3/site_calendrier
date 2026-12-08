# Calendrier Alta-Rocca 2027 – site de vente

Site d'une seule page pour vendre le calendrier 2027 de Christophe Melchers (A Muvrella Randonnées).
Les pages sont en HTML et CSS simples, dans le dossier `site/`. Le dossier `netlify/` contient le petit programme qui suit le stock.

## Contenu du dossier

| Fichier | Rôle |
|---|---|
| `site/index.html` | La page de vente (présentation, galerie des 12 mois, photographe, commande, questions) |
| `site/merci.html` | Page affichée après un paiement réussi (à indiquer dans Stripe) |
| `site/mentions-legales.html`, `site/cgv.html`, `site/confidentialite.html` | Pages légales obligatoires |
| `site/assets/css/style.css` | Mise en page et couleurs |
| `site/assets/js/main.js` | Agrandissement des photos, choix de la quantité |
| `site/assets/img/` | Photos optimisées pour le web (format WebP) et image de partage |
| `site/assets/fonts/` | Polices hébergées sur le site (pas de Google Fonts : conforme RGPD) |

## 1. Infos à compléter

Toutes les informations légales sont remplies. Il reste :

- Une fois le domaine choisi : dans `site/index.html`, mettre l'adresse complète de l'image de partage (`og:image` → `https://VOTRE-DOMAINE/assets/img/partage.jpg`) pour un bel aperçu sur Facebook et WhatsApp
- Médiateur de la consommation : Société de Médiation Professionnelle (Alteritae), indiqué dans `cgv.html`. À mettre à jour en cas de changement de médiateur.

## 2. Stripe (à faire par Christophe dans son compte)

Les frais de port dépendent de la quantité (3,99 € pour 1, offerts dès 2). Stripe ne sait pas le faire avec un seul lien, donc on crée **deux liens de paiement** pour le même produit.

1. **Catalogue de produits → Ajouter un produit** : « Calendrier Alta-Rocca 2027 », 29 €, paiement unique, avec la photo de couverture.
2. **Lien n°1 – 1 calendrier** (Liens de paiement → Nouveau) :
   - quantité : 1, **non ajustable** ;
   - *Collecter l'adresse de livraison* : oui (pays : France) ;
   - *Frais de port* : créer un tarif « Livraison » à **3,99 €** ;
   - onglet *Après le paiement* → *Rediriger vers votre site* : `https://VOTRE-DOMAINE/merci.html`.
3. **Lien n°2 – 2 calendriers ou plus** :
   - *Permettre aux clients d'ajuster la quantité* : oui, **minimum 2**, maximum 10 par exemple ;
   - *Collecter l'adresse de livraison* : oui ;
   - frais de port : un tarif « Livraison offerte » à **0 €** ;
   - même redirection vers `merci.html`.
4. Les deux liens sont en place dans `site/index.html` et `netlify/lib/stock.js` (bloc « LIENS DE PAIEMENT STRIPE ») :
   - 1 calendrier (29 € + 3,99 € de port) : https://buy.stripe.com/4gM00iexS2X05nD3tn14402
   - 2 calendriers ou plus (29 € l'unité, port offert) : https://buy.stripe.com/aFacN4blG7dgeYd9RL14403
   - Anciens liens de la précommande (30 €) : listés dans `ANCIENS_LIENS` (`netlify/lib/stock.js`). Leurs ventes restent comptées dans le stock et ils sont désactivés automatiquement.
   - Pour changer de liens à l'avenir : un lien Stripe ne peut pas changer de prix, il faut en créer de nouveaux, mettre leurs adresses dans `site/index.html` et dans `LIEN_1` / `LIEN_2`, et déplacer les anciennes dans `ANCIENS_LIENS`.
5. Faire un achat test en **mode test** avant de passer en mode réel.

## Suivi automatique du stock

Le site recompte les calendriers vendus à chaque paiement et adapte les liens Stripe tout seul :

- il reste moins de 10 calendriers : la quantité maximum du lien « 2 ou plus » descend au stock restant ;
- il en reste 1 : le lien « 2 ou plus » est désactivé ;
- il n'en reste plus : les deux liens sont désactivés et la page affiche « Épuisé ».

La page affiche aussi « plus que X exemplaires » quand il en reste 20 ou moins.

Le code est dans `netlify/functions/` (`stripe-webhook.js`, `stock.js`) et `netlify/lib/stock.js`. Les tests se lancent avec `npm test`.

**Réglages Netlify** (Project configuration → Environment variables) :

| Variable | Valeur |
|---|---|
| `STRIPE_SECRET_KEY` | Clé restreinte Stripe (`rk_live_…`) |
| `STRIPE_WEBHOOK_SECRET` | Secret du webhook Stripe (`whsec_…`) |
| `STOCK_TOTAL` | Facultatif, 49 par défaut (50 imprimés − ventes en direct) |
| `MAX_PAR_COMMANDE` | Facultatif, 10 par défaut (doit correspondre au maximum réglé dans le lien n°2) |

**Clé restreinte Stripe** (Développeurs → Clés API → Créer une clé restreinte) : *Payment Links* en écriture ; *Checkout Sessions*, *PaymentIntents*, *Charges*, *Products* et *Prices* en lecture. Rien d'autre.

**Webhook Stripe** (Développeurs → Webhooks → Ajouter une destination) : adresse `https://calendriers-alta-rocca.netlify.app/api/stripe-webhook`, événement `checkout.session.completed`.

**Ventes en direct** (main propre, marché…) : elles ne passent pas par Stripe. Le stock de départ est réglé à **49** dans `netlify/lib/stock.js` (50 imprimés − 1 vendu en direct). Pour une autre vente hors site, baisser ce chiffre (une mise en ligne), ou définir la variable Netlify `STOCK_TOTAL`.

**Remboursement** : une commande remboursée en totalité n'est plus comptée (le stock affiché remonte). En revanche, un lien déjà désactivé n'est jamais réactivé automatiquement : il faut le réactiver à la main dans Stripe.

## 3. Mise en ligne gratuite avec Netlify

1. Créer un compte sur netlify.com en se connectant avec GitHub.
2. **Add new site → Import an existing project → GitHub** puis choisir le dépôt `site_calendrier`.
3. Les réglages sont lus dans `netlify.toml` (dossier publié : `site`), il suffit de cliquer sur **Deploy**.
   Le site est en ligne sur une adresse `xxx.netlify.app`, et chaque modification poussée sur GitHub le met à jour automatiquement.
4. **Nom de domaine** (~10 €/an, OVH, Gandi…) : dans Netlify, *Domain management → Add a domain*, puis suivre les instructions DNS chez le registrar. Le HTTPS est activé automatiquement.

## Tester en local

```bash
python3 -m http.server 8000 --directory site
```
puis ouvrir http://localhost:8000.

## Droits

Photographies © Christophe Melchers – A Muvrella Randonnées, tous droits réservés. Toute reproduction ou réutilisation des photos, même partielle, est interdite sans son autorisation écrite.

Les polices (Cormorant Garamond, Inter) sont sous licence SIL Open Font License (voir `site/assets/fonts/LICENSE-OFL.txt`).
