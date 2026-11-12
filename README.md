# Calendrier Alta-Rocca 2027 – site de vente

Site d'une seule page pour vendre le calendrier 2027 de Christophe Melchers (A Muvrella Randonnées).
Il est fait en HTML et CSS simples, sans outil de construction : il suffit de déposer le dossier sur un hébergeur.

## Contenu du dossier

| Fichier | Rôle |
|---|---|
| `index.html` | La page de vente (présentation, galerie des 12 mois, photographe, commande, questions) |
| `merci.html` | Page affichée après un paiement réussi (à indiquer dans Stripe) |
| `mentions-legales.html`, `cgv.html`, `confidentialite.html` | Pages légales obligatoires |
| `assets/css/style.css` | Mise en page et couleurs |
| `assets/js/main.js` | Agrandissement des photos, choix de la quantité |
| `assets/img/` | Photos optimisées pour le web (format WebP) et image de partage |
| `assets/fonts/` | Polices hébergées sur le site (pas de Google Fonts : conforme RGPD) |

## 1. Infos à compléter

Tous les passages à remplir sont surlignés en jaune sur le site et marqués `[À COMPLÉTER : …]` dans le code.
Pour les retrouver :

```bash
grep -rn "À COMPLÉTER" *.html
```

- SIRET, adresse postale, e-mail (et téléphone facultatif)
- Mention de TVA : « TVA non applicable, article 293 B du CGI » si l'entreprise est en franchise de TVA
- Délai d'expédition, transporteur, zones de livraison
- Une fois le domaine choisi : dans `index.html`, mettre l'adresse complète de l'image de partage (`og:image` → `https://VOTRE-DOMAINE/assets/img/partage.jpg`) pour un bel aperçu sur Facebook et WhatsApp
- **Médiateur de la consommation** : obligatoire pour vendre à des particuliers. Il faut adhérer à un médiateur agréé (liste sur economie.gouv.fr, comptez quelques dizaines d'euros par an).

## 2. Stripe (à faire par Christophe dans son compte)

Les frais de port dépendent de la quantité (8 € pour 1, offerts dès 2). Stripe ne sait pas le faire avec un seul lien, donc on crée **deux liens de paiement** pour le même produit.

1. **Catalogue de produits → Ajouter un produit** : « Calendrier Alta-Rocca 2027 », 30 €, paiement unique, avec la photo de couverture.
2. **Lien n°1 – 1 calendrier** (Liens de paiement → Nouveau) :
   - quantité : 1, **non ajustable** ;
   - *Collecter l'adresse de livraison* : oui (pays : France) ;
   - *Frais de port* : créer un tarif « Livraison » à **8 €** ;
   - onglet *Après le paiement* → *Rediriger vers votre site* : `https://VOTRE-DOMAINE/merci.html`.
3. **Lien n°2 – 2 calendriers ou plus** :
   - *Permettre aux clients d'ajuster la quantité* : oui, **minimum 2**, maximum 10 par exemple ;
   - *Collecter l'adresse de livraison* : oui ;
   - frais de port : un tarif « Livraison offerte » à **0 €** ;
   - même redirection vers `merci.html`.
4. Copier les deux liens (`https://buy.stripe.com/…`) et les coller dans `index.html` à la place de `REMPLACER_LIEN_1_CALENDRIER` et `REMPLACER_LIEN_2_CALENDRIERS_OU_PLUS` (3 endroits, tous dans le bloc « LIENS DE PAIEMENT STRIPE »).
5. Faire un achat test en **mode test** avant de passer en mode réel.

**Stock** : la limite de paiements de Stripe compte des commandes, pas des calendriers. Il faut donc surveiller les ventes dans le tableau de bord. Quand il n'en reste plus, désactiver les deux liens.

## 3. Mise en ligne gratuite avec Netlify

1. Créer un compte sur netlify.com en se connectant avec GitHub.
2. **Add new site → Import an existing project → GitHub** puis choisir le dépôt `site_calendrier`.
3. Laisser *Build command* vide et mettre `.` dans *Publish directory*, puis **Deploy**.
   Le site est en ligne sur une adresse `xxx.netlify.app`, et chaque modification poussée sur GitHub le met à jour automatiquement.
4. **Nom de domaine** (~10 €/an, OVH, Gandi…) : dans Netlify, *Domain management → Add a domain*, puis suivre les instructions DNS chez le registrar. Le HTTPS est activé automatiquement.

## Tester en local

```bash
python3 -m http.server 8000
```
puis ouvrir http://localhost:8000.
