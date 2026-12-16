# Spécification : Paiement échelonné (payer petit à petit)

**Date :** 2026-12-16  
**Projet :** Maison Adjoua (`boutique-adjoua`)  
**Approche retenue :** Approche A — Intégré au flux de commande existant

---

## 1. Objectif et contexte

Permettre aux clients de **Maison Adjoua** de réserver un ou plusieurs articles en payant par versements successifs (à leur rythme, dans un délai maximal de 6 mois), puis de retirer en boutique ou recevoir leur commande uniquement lorsque le montant total est soldé.

La boutique fonctionne sans passerelle de paiement en ligne : les encaissements (Wave, Orange Money, MTN, Moov, espèces) sont confirmés manuellement par l’administrateur après échange sur WhatsApp.

### Hors-périmètre (Non-goals)
- Aucune intégration d’API de paiement en ligne automatique.
- Aucune annulation automatique par tâche planifiée à l’échéance (l’administrateur garde la main pour relancer sur WhatsApp ou annuler manuellement).
- Aucun frais ou intérêt ajouté au prix des articles.

---

## 2. Règles métier

1. **Choix du mode de paiement au checkout (`#/commande`)** :
   - **Paiement complet** (comportement actuel).
   - **Payer petit à petit** (paiement échelonné) : disponible si activé dans les réglages de la boutique.
2. **Durée et date limite** :
   - Le client choisit une durée parmi les options fixes **`1`, `2`, `3` ou `6` mois** *(choix technique : valeurs fixes plutôt que configurables pour garder les réglages simples)*.
   - **Contrainte absolue** : la durée ne peut jamais excéder **6 mois** (validé côté serveur : `1 <= durationMonths <= 6`).
   - La date limite (`due_at`) est calculée côté serveur lors de la création de la commande : `created + durationMonths mois`.
3. **Acompte minimum** :
   - Pourcentage configurable dans `/admin` → Réglages (par défaut **30 %** du total de la commande, arrondi à l’entier supérieur en FCFA).
   - Affiché au client au moment du choix, rappelé dans le message WhatsApp de confirmation et pré-rempli lors du 1er versement dans `/admin`. *(Choix technique : indicatif et non bloquant côté serveur afin de permettre à l’administrateur d’encaisser un versement libre convenu sur WhatsApp.)*
4. **Réservation et libération du stock (Approche A)** :
   - Le stock est déduit dès la création de la commande (identique au flux existant).
   - Si le client abandonne ou ne solde pas à temps, l’administrateur annule manuellement la commande dans `/admin`, ce qui remet automatiquement les articles en stock.
5. **Blocage de la remise du produit tant que non soldé** :
   - Une commande en paiement échelonné (`installment = true`) est considérée soldée uniquement lorsque `amount_paid >= total` (auquel cas `paid` passe automatiquement à `true`).
   - Le serveur **refuse** le passage au statut `expediee` ou `livree` pour une commande **échelonnée** (`installment = true`) tant que `amount_paid < total` (code HTTP `409` avec message explicite). Les commandes classiques (paiement comptant / à la livraison) conservent leur flux normal.

---

## 3. Architecture des données (PostgreSQL)

### Table `orders` (colonnes ajoutées)
- `installment boolean NOT NULL DEFAULT false`
- `duration_months integer` (nullable, `1..6` si `installment = true`)
- `min_deposit integer NOT NULL DEFAULT 0`
- `amount_paid integer NOT NULL DEFAULT 0`
- `due_at timestamptz` (nullable)

### Nouvelle table `order_payments`
- `id serial PRIMARY KEY`
- `order_id integer NOT NULL REFERENCES orders(id) ON DELETE CASCADE`
- `amount integer NOT NULL CHECK (amount > 0)`
- `method text NOT NULL DEFAULT ''` (ex. `Wave`, `Orange Money`, `MTN`, `Moov`, `Espèces`)
- `note text NOT NULL DEFAULT ''`
- `created timestamptz NOT NULL DEFAULT now()`
- Index : `order_payments_order_idx ON order_payments (order_id, created ASC)`

### Réglages (`settings` dans `server.js`)
- `installmentEnabled` (boolean, défaut `true`)
- `installmentMinPercent` (integer `5..90`, défaut `30`)

---

## 4. API Backend (`server.js`)

- **`POST /api/orders`** :
  - Accepte `installment: boolean` et `durationMonths: number`.
  - Si `installment` est `true`, vérifie que l’option est activée, valide `durationMonths` entier entre `1` et `6`, calcule `min_deposit = Math.ceil(total * percent / 100)` et `due_at`.
- **`GET /api/orders/lookup`** :
  - Retourne également `installment`, `durationMonths`, `minDeposit`, `amountPaid`, `dueAt` et `payments` (liste des versements enregistrés).
- **`GET /api/admin/orders`** :
  - Inclut les champs échelonnés et les `payments` associés à chaque commande.
- **`POST /api/admin/orders/:id/payments`** :
  - Enregistre un nouveau versement (`amount`, `method`, `note`) dans une transaction.
  - Refuse si la commande est annulée, si `amount <= 0` ou si `amount` dépasse le reste à payer (`total - amount_paid`).
  - Recalcule `amount_paid` et met à jour `paid = (amount_paid >= total)`.
- **`DELETE /api/admin/orders/:id/payments/:paymentId`** :
  - Permet de supprimer un versement saisi par erreur (sauf commande annulée) et recalcule transactionnellement `amount_paid` et `paid`.
- **`PATCH /api/admin/orders/:id`** :
  - Refuse `status` à `expediee` ou `livree` si `installment = true` et `amount_paid < total`.
  - Conserve la possibilité de basculer `paid` pour les commandes classiques (`installment = false`).
- **`GET /api/admin/stats`** :
  - Pour les commandes échelonnées non annulées, comptabilise le montant réellement encaissé (`amount_paid`) plutôt que le `total` non encore soldé, afin de ne pas gonfler le chiffre d’affaires.

---

## 5. Parcours & Interface utilisateur

### Boutique (`public/app.js` & `public/style.css`)
- **`#/commande` (`checkout`)** :
  - Section dédiée *Mode de paiement* : **Paiement complet** vs **Payer petit à petit**.
  - En mode échelonné : choix de la durée (`1 mois`, `2 mois`, `3 mois`, `6 mois`) et encart récapitulatif clair (*Acompte minimum à verser : X FCFA*, *Date limite : JJ/MM/AAAA*).
- **`#/merci/:code` (`thanks`)** :
  - Message WhatsApp pré-rempli adapté au paiement échelonné (rappel de la durée, de l’acompte minimum et de la date limite).
- **`#/suivi` (`tracking`)** :
  - Pour une commande échelonnée : jauge de progression (`amount_paid / total`), montant restant à payer, date limite, liste des versements reçus (date, montant, moyen) et bouton **« Envoyer un versement sur WhatsApp »** pré-rempli avec le code commande et le reste à payer.

### Administration (`public/admin.js`)
- **Onglet Commandes** :
  - Badge visuel dans le résumé de commande : montant payé / total (ex. `15 000 / 35 000 FCFA`) et alerte **« Échéance dépassée »** si `due_at < now()` et non soldée.
  - Dans le détail d’une commande échelonnée : historique des versements + formulaire rapide pour ajouter un versement (montant pré-rempli avec l’acompte minimum au 1er versement ou le reste à payer ensuite, moyen de paiement, note).
- **Onglet Réglages** :
  - Case à cocher pour activer/désactiver le paiement petit à petit et champ pour le pourcentage d’acompte minimum (`5 %` à `90 %`).
