# RightRoam Backend

Backend Node.js/Express complet, implémentant exactement les routes attendues
par l'app cliente RightRoam v2 (`src/services/api.ts`).

## Stack

- Express + Helmet + CORS
- SQLite (`better-sqlite3`) — zéro configuration pour démarrer ; voir
  "Passer à Postgres" ci-dessous pour la production à grande échelle
- Stripe (côté serveur — clé secrète, jamais exposée au client)
- JWT pour les sessions, bcrypt pour les mots de passe
- Zod pour la validation des entrées
- Jest + Supertest pour les tests (13 tests, tous exécutés et passants)

## Démarrage

```bash
npm install
cp .env.example .env
# éditez .env : JWT_SECRET, STRIPE_SECRET_KEY, STRIPE_PUBLISHABLE_KEY
npm run dev
```

## Tests

```bash
npm test
```

13 tests couvrent :
- refus d'un mauvais mot de passe (régression du bug de la v1)
- verrouillage de compte après 5 tentatives, **côté serveur** (pas seulement
  côté client — un attaquant appelant l'API directement est aussi bloqué)
- refus d'activer un abonnement si Stripe ne confirme pas explicitement le
  succès du paiement
- refus si le PaymentIntent confirmé n'appartient pas à l'utilisateur qui
  fait la demande
- isolation des données : un utilisateur ne voit jamais les voyages d'un
  autre
- validation des dates de voyage (retour avant départ = refusé)

## Sécurité du paiement

Les montants (`PLAN_PRICES_CENTS` dans `src/services/stripeService.js`)
sont fixés **côté serveur**. Le client envoie un `planId`, jamais un
montant — impossible de falsifier le prix payé depuis l'app.

La confirmation d'un paiement (`POST /payment/confirm`) revérifie toujours
le statut réel du PaymentIntent auprès de Stripe avant d'activer quoi que ce
soit ; on ne fait jamais confiance à une simple affirmation du client.

## Déploiement sur Railway

1. Poussez ce dossier dans un repo Git dédié au backend (séparé de l'app
   mobile).
2. Sur Railway : "New Project" → "Deploy from GitHub repo".
3. Ajoutez les variables d'environnement du `.env.example` dans l'onglet
   "Variables" de Railway.
4. Railway détecte automatiquement `npm start`.
5. Le fichier SQLite est stocké sur le disque du conteneur : ajoutez un
   volume persistant Railway monté sur le dossier `data/` pour ne pas
   perdre les données à chaque redéploiement.

## Passer à Postgres (recommandé au-delà d'un usage réduit)

SQLite convainc pour démarrer vite, mais un seul fichier ne scale pas bien
avec plusieurs instances. Pour Postgres :
1. Remplacez `better-sqlite3` par `pg` (ou un ORM comme Prisma/Drizzle).
2. Adaptez `src/db/init.js` pour ouvrir une connexion Postgres au lieu d'un
   fichier SQLite — le reste du code (routes, services) n'a pas besoin de
   changer si vous gardez une interface `db.prepare(...).get/.all/.run`
   compatible, ou migrez chaque requête vers la syntaxe de votre client
   Postgres.

## Ce qui reste à brancher vous-même

- Un vrai canal de notification pour les messages de `/support/messages`
  (aujourd'hui juste stockés en base) — Zendesk, Intercom, ou une file
  interne vers vos avocats partenaires.
- Un webhook Stripe (`checkout.session.completed` / `payment_intent.succeeded`)
  en complément de `/payment/confirm`, pour gérer les cas où l'app se ferme
  avant que le client ait pu appeler `/confirm` lui-même.
- Une vraie vérification manuelle des avocats inscrits (`status:
  pending_verification` dans la table `lawyers`) — ce backend enregistre la
  demande, il ne l'approuve pas automatiquement.
