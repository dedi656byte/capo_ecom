# Yasmine Boutique — petite boutique en ligne

Site de vente en ligne complet : catalogue, panier, commande, suivi, et un espace administrateur protégé par mot de passe pour créer et gérer les produits, les commandes et les réglages.

Technique : Node.js + Express + PostgreSQL. Aucune dépendance côté navigateur.

## Ce que fait le site

**Pour les clients** : accueil, boutique avec catégories, recherche et tri, fiche produit avec photos, panier (conservé sur l'appareil), commande (livraison ou retrait, sans paiement en ligne), puis envoi automatique du récapitulatif de commande au vendeur sur WhatsApp, suivi de commande (numéro + téléphone), infos pratiques.

**Pour vous** (`/admin`) :
- **Tableau de bord** : nouvelles commandes, chiffre d'affaires, alertes de stock bas.
- **Produits** : créer, modifier, supprimer, masquer ; jusqu'à 6 photos ; prix barré (promotion) ; stock suivi ou illimité ; mise à la une.
- **Commandes** : statuts (nouvelle → confirmée → expédiée → livrée), paiement reçu, annulation (le stock est remis), export CSV pour Excel.
- **Réglages** : nom, slogan, bandeau d'annonce, images, contacts, frais de livraison, seuil de livraison offerte, retrait. Le numéro WhatsApp est celui qui reçoit les commandes.

Les prix, frais et stocks sont **recalculés par le serveur** à chaque commande : un client ne peut pas les falsifier.

## Déployer sur Render

1. Mettez ce dossier sur GitHub (sans `node_modules`, déjà exclu par `.gitignore`).
2. Sur [render.com](https://render.com) : **New → Blueprint**, choisissez votre dépôt. Render lit `render.yaml` et crée le site et la base PostgreSQL.
3. Quand Render le demande, saisissez `ADMIN_PASSWORD` : **au moins 10 caractères**, c'est le mot de passe de `/admin`.
4. Une fois en ligne, ouvrez `/admin`, puis **Réglages** : remplacez le nom, le téléphone, le numéro WhatsApp, l'adresse et les textes d'exemple.

Au premier démarrage, 12 produits d'exemple sont chargés une seule fois. Supprimez-les ou modifiez-les depuis **Produits**.

## Limites du plan gratuit Render

- Le site s'endort après quelques minutes sans visite : la première page met environ une minute à s'afficher.
- La base PostgreSQL gratuite est supprimée après 30 jours. Pour une vraie boutique, passez la base en offre payante, sinon vous perdrez produits, photos et commandes.
- Les photos sont stockées dans la base : gardez des photos légères (elles sont réduites automatiquement à 1200 px).

## Lancer sur votre ordinateur

```bash
npm install
export DATABASE_URL=postgres://utilisateur@localhost:5432/boutique
export ADMIN_PASSWORD=un-mot-de-passe-solide
export SESSION_SECRET=une-longue-phrase-secrete
npm start      # http://localhost:3000
```

## Ce qui n'est pas inclus

- **Pas de paiement en ligne** : le client envoie sa commande au vendeur sur WhatsApp (message déjà rédigé), et le vendeur finalise la vente avec lui (paiement, livraison). Vous cochez « Paiement reçu » dans l'admin.
- **Pas d'e-mails automatiques** : prévenez vos clients par WhatsApp ou téléphone (les liens sont dans la fiche commande).
- Un seul compte administrateur.

## Sécurité

Mot de passe comparé de façon sécurisée, session signée (cookie HttpOnly, 7 jours), 8 essais de connexion par 10 minutes, 12 commandes par heure et par adresse IP, politique CSP stricte (aucun script en ligne), aucune donnée injectée comme HTML. Gardez votre `ADMIN_PASSWORD` secret et changez-le dans Render si besoin.
