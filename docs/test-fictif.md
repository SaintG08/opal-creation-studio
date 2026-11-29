# Test fictif du processus complet

> Tout est inventé pour le test : entreprises, personnes, chiffres, adresses (domaines en `.example`).
> Chaque bloc montre **ce que l'agent produit réellement** et **ce que tu vois dans ta boîte de validation**.
> Client test : **Boulangerie Mie Dorée**, Ixelles — gérante : Sofia Marchal.

---

## Jour 0 (lundi) — Trouver des clients

### 🤖 Chercheur de niches → rapport

| Métier (Bruxelles) | Entreprises trouvées | Sans site | Site mauvais | Thème conseillé |
|---|---|---|---|---|
| Boulangeries, Ixelles + Etterbeek | 34 | 41 % | 26 % | Lumen |
| Barbiers, Saint-Gilles | 28 | 57 % | 18 % | Chêne |
| Instituts de beauté, Uccle | 22 | 32 % | 36 % | Nacre |

*Données fictives pour le test.*

### 🟣 Boîte de validation — fiche n° 1
> **Choisir la niche de la semaine** — 3 propositions ci-dessus.
> **Toi :** ✅ Boulangeries, Ixelles + Etterbeek

### 🤖 Prospecteur → liste (extrait de 5 sur 20)

| Entreprise | E-mail générique | Problème repéré |
|---|---|---|
| Boulangerie Mie Dorée | info@mie-doree.example | Pas de site, seulement Instagram |
| Au Pain Levé | contact@painleve.example | Site de 2014, illisible sur téléphone |
| Fournil Coquelicot | hello@coquelicot.example | Pas de site, fiche Google sans horaires |
| La Croûte Dorée | info@croute.example | Site en français uniquement |
| Pâtisserie Nuage | bonjour@nuage.example | Site lent, pas de carte des prix |

### 🤖 Rédacteur d'approche → e-mail pour Mie Dorée

> **Objet :** Une page pour vos gâteaux sur commande ?
>
> Bonjour,
>
> En cherchant des boulangeries à Ixelles, nous avons trouvé votre compte Instagram : vos gâteaux donnent envie, mais il n'existe pas encore de site où vos clients peuvent voir vos horaires et commander à l'avance.
>
> Nous avons préparé un exemple de site pour un café de quartier, pour vous donner une idée : https://opalcreationstudio.com/demos/cafe
>
> Opal Creation Studio crée et met à jour des sites pour les commerces bruxellois, dans les langues de leurs clients, et produit chaque mois des vidéos pour Instagram. Tout se fait en ligne, sans rendez-vous.
>
> Si cela vous intéresse, vous pouvez décrire votre projet en 5 minutes ici : https://opalcreationstudio.com/#contact
>
> Belle journée,
> Opal Creation Studio

+ relance J+4 (2 phrases) et relance J+10 (dernier message, courtois).

### 🟣 Boîte de validation — fiche n° 2
> **20 e-mails de prospection prêts** — aperçu de chacun.
> **Toi :** ✅ 18 envoyés · ✏️ 2 corrigés (« ne pas citer Instagram pour Au Pain Levé, ils n'en ont pas »)

---

## Jour 3 — Sofia remplit le configurateur

### 👤 Configuration envoyée par Sofia

| Question | Réponse |
|---|---|
| Formule | **Opale** |
| Thème | **Lumen** (chaleureux) |
| Couleurs | Celles de mon logo (beige et doré) |
| Pages | Accueil, Nos pains & pâtisseries, Gâteaux sur commande, À propos, Galerie, Contact (6 sur 10) |
| Fonctions | Commande en ligne de gâteaux, fiche Google optimisée |
| Langues | Français, Nederlands, English |
| Délai | Avant le 15 décembre |
| Objectif | « Recevoir les commandes de gâteaux d'anniversaire sans passer mes journées au téléphone » |

**Prix affiché en direct :** création 1 990 € → **1 393 € avec le tarif de lancement (−30 %)**, puis **149 €/mois** (engagement 3 mois).

### ⚙️ Automatique → accusé de réception (envoyé tout de suite)
> Bonjour Sofia, merci pour votre demande. Nous l'étudions et vous envoyons une proposition sous 48 h. — Opal Creation Studio

### 🤖 Accueil → fiche prospect
> **Mie Dorée** · Opale · Lumen · 3 langues · délai 15/12 (dans 5 semaines : faisable en Opale).
> **Vérification :** « Commande de gâteaux » = formulaire de commande, compris dans « réservation en ligne » d'Opale. ✔
> **Note :** a demandé dans le message « Peut-on s'appeler ? » → réponse préparée selon la règle « tout par écrit ».

### 🤖 Devis et contrat → devis

| | |
|---|---|
| Création du site, formule Opale | 1 990 € |
| Tarif de lancement (−30 %) | −597 € |
| **Total création** | **1 393 €** |
| Acompte à la commande (50 %) | 696,50 € |
| Solde avant mise en ligne (50 %) | 696,50 € |
| Abonnement à partir de la mise en ligne | 149 €/mois, 3 mois minimum |
| Inclus | 6 pages, thème Lumen à vos couleurs, FR + NL + EN, commande de gâteaux en ligne, fiche Google, 4 vidéos par mois |

### 🟣 Boîte de validation — Jour 3

| 🔴 Urgent | 🟣 À valider | 🔵 Pour info |
|---|---|---|
| — | **Devis Mie Dorée** (1 393 € + 149 €/mois) | Accusé de réception envoyé à Mie Dorée |
| | **Réponse « appel »** : « Pour vous faire gagner du temps, tout se fait par écrit : vous recevez une réponse sous 48 h, et chaque échange garde une trace. » | 3 relances J+4 envoyées |

**Toi :** ✅ devis · ✅ réponse

---

## Jour 4 — Acompte et espace client

- 👤 Sofia paie **696,50 €** (lien Stripe, Bancontact).
- ⚙️ **Automatique :** espace client créé, message de bienvenue avec son lien de connexion et la liste des contenus.
- 🔵 Pour info dans ta boîte : « Acompte reçu — Mie Dorée ».

---

## Jours 4 à 10 — Les contenus

- 👤 Sofia dépose : logo, 6 photos de pains, horaires, liste de prix.
- ⚙️ **Collecte client (J+3, automatique) :** « Il manque encore : quelques phrases sur votre histoire, et 3 photos de gâteaux sur commande. »
- 👤 J+6 : Sofia envoie le reste. Contenus complets ✔.

### 🤖 Rédacteur du site → texte d'accueil (extrait)

> **FR —** Du pain au levain cuit chaque matin à Ixelles, et des gâteaux faits pour vos plus beaux moments. Commandez en ligne, récupérez en boutique.
> **NL —** Elke ochtend vers zuurdesembrood in Elsene, en taarten voor uw mooiste momenten. Bestel online, haal af in de winkel.
> **EN —** Sourdough bread baked every morning in Ixelles, and cakes made for your best moments. Order online, pick up in store.

### 🟣 Boîte de validation
> **Textes Mie Dorée — 6 pages × 3 langues.** Vérification croisée de l'IA : 0 incohérence.
> **Toi :** ✏️ « Ajouter qu'on fait aussi des gâteaux sans gluten » → l'agent corrige les 3 langues → ✅

---

## Jours 11 à 20 — Création

- 🤖 **Designer :** thème Lumen, couleurs du logo (beige #E9DCC5, doré #B8893B), typographie conservée.
- 🤖 **Développeur :** construit les 6 pages, le formulaire de commande de gâteaux (date de retrait, parfum, nombre de parts), les 3 langues.
- 🟣 **Toi :** tu peaufines et ✅ « Envoyer la première version au client ».
- 👤 **Corrections n° 1 (Sofia) :** « Mettre la photo du croissant en grand sur l'accueil ; ajouter les bûches de Noël ; le mot "taarten" me va. »
- 🤖 **Accueil :** liste claire des 3 changements → Développeur → 🟣 Toi ✅.
- 👤 **Corrections n° 2 :** « Parfait, juste le numéro de téléphone en plus gros. » → ✅

---

## Jour 26 — Contrôle et mise en ligne

### 🤖 Contrôleur et livreur → rapport

| Test | Résultat |
|---|---|
| Vitesse sur téléphone | 96/100 ✔ |
| Affichage téléphone / tablette / ordinateur | ✔ |
| Fautes (3 langues) | 2 corrigées ✔ |
| Formulaire de commande (envoi test) | ✔ |
| Liens | ✔ |
| ⚠️ Nom de domaine | **Sofia n'a pas encore acheté mie-doree.be** |

### 🔴 Blocage détecté
> Le site est prêt mais **personne n'a prévu l'achat du nom de domaine**. → Voir problème n° 1 plus bas.
> **Pour le test :** guide envoyé, Sofia achète le domaine à son nom (J+27), l'agent vérifie la connexion.

- 🟣 **Toi :** ✅ « Mettre en ligne »
- ⚙️ Lien du solde (696,50 €) → payé → site publié sur `mie-doree.example`, guide envoyé, abonnement démarré (149 €/mois).

---

## Mois 1 — La vie de l'abonnement

### Modification
- 👤 **Sofia (espace client) :** page Accueil · type Horaire · « Fermé du 24 au 26 décembre ».
- 🤖 **Accueil :** demande simple, délai Opale 48 h.
- 🤖 **Modifications :** aperçu avant/après dans les 3 langues.
- 🟣 **Toi :** ✅ → publié 2 h après la demande. ⚙️ Message : « C'est en ligne : [lien] ».

### Vidéo
- 👤 **Sofia (commander une vidéo) :** modèle Nouveauté · format 9:16 · 15 s · texte « Bûche praliné-noisette, 32 € » · 3 photos · ambiance douce · sous-titres FR + NL · publication le 10/12.
- 🤖 **Vidéo :** prépare la vidéo à partir du modèle (texte animé, zoom lent sur les photos, prix qui apparaît, logo à la fin) + légende et hashtags.
- 🟣 **Toi :** ✅ → livrée. Compteur : **1 vidéo sur 4 ce mois-ci**.

### Hors quota
- 👤 Sofia commande une 5e vidéo le 20/12.
- 🤖 **Devis :** « Votre formule comprend 4 vidéos par mois. Cette 5e vidéo est à 69 €, ou elle peut passer en janvier sans frais. »
- 🟣 **Toi :** ✅ → Sofia choisit janvier.

### Urgence
- 👤 « Le formulaire de commande ne marche plus !! »
- ⚙️ **Automatique :** « Votre demande est transmise en priorité à l'équipe. »
- 🔴 **Toi :** alerte rouge en haut de la boîte, avec le diagnostic préparé par l'agent (« le service de formulaires a atteint sa limite mensuelle d'envois »). Tu réponds par écrit et tu corriges.

---

## 📊 Ton temps sur ce client (estimation)

| Moment | Ton temps |
|---|---|
| Prospection (part de ce client) | 2 min |
| Devis, réponses, validation des textes | 20 min |
| Création et peaufinage du site (Opale) | 8 à 12 h |
| Corrections et mise en ligne | 1 h |
| **Chaque mois ensuite** (validations, 4 vidéos, modifications) | **1 h à 1 h 30** |

Avec 20 clients Opale : environ 20 à 30 h par mois de suivi, pour environ 3 000 € par mois d'abonnements. La création des sites reste la partie qui demande le plus de temps.

---

## ⚠️ Ce que le test a révélé (à corriger avant le vrai lancement)

1. **Le nom de domaine n'est prévu nulle part.** → Ajouter une étape « Votre domaine » dans les contenus : le client l'achète à son nom grâce à un guide pas à pas, ou indique celui qu'il a déjà. L'agent vérifie avant la mise en ligne.
2. **« Commande de gâteaux » n'existe pas dans le catalogue.** → Renommer la fonction en **« Réservation ou commande en ligne »** pour couvrir rendez-vous, tables, gâteaux, devis.
3. **Qui envoie les e-mails de prospection ?** → Il faut une adresse `contact@opalcreationstudio.com`. Au début : bouton « Copier » dans la boîte de validation et envoi depuis ta messagerie. Envoi automatique plus tard.
4. **Client qui ne répond plus.** → Règle : relances J+3, J+7, J+14 ; à J+30, le projet passe en pause et le délai est recalculé à son retour.
5. **3e série de corrections.** → Pas de prix défini. Proposition : 60 € la série supplémentaire.
6. **Formulaires limités.** Le service gratuit Web3Forms a une limite d'envois par mois : avec plusieurs clients, les formulaires peuvent s'arrêter (c'est l'urgence du test). → L'espace client et les formulaires des clients doivent passer par ta propre base de données (Supabase), pas par un service limité.
7. **Les messages du studio doivent exister dans 6 langues** (un client flamand reçoit tout en néerlandais). → Les 12 messages types à prévoir dans toutes les langues.
8. **Il n'existe pas encore de conditions générales de vente.** Le devis, l'acompte, les corrections, l'engagement de 3 mois, la résiliation et la propriété du site doivent être écrits dans des CGV acceptées au moment du paiement. → À rédiger avant le premier client.
9. **Les factures** doivent porter ton numéro d'entreprise et la bonne mention TVA. → Possible une fois ton statut créé (Stripe génère les factures).
10. **Paiement d'abonnement échoué.** → Stripe peut retenter automatiquement ; règle : rappel J+3, J+10, modifications suspendues à J+15, le site reste en ligne.

- [x] Ces 10 corrections ont été appliquées le 23/11 : site (FAQ, fonction renommée, nom de domaine dans la liste), page des conditions générales `/conditions`, messages types dans [messages.md](messages.md), règles dans [organisation.md](organisation.md) section 11 bis. Restent à faire par toi : faire relire les CGV, créer l'adresse e-mail, régler les factures à la création du statut.
