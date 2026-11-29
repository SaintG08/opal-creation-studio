# Messages types — Opal Creation Studio

> Modèles utilisés par les agents. Le texte entre crochets `[...]` est rempli automatiquement.
> Ton : vouvoiement, « nous », phrases courtes, jamais de « je ».

## Règle des langues

- Chaque client choisit dans le configurateur sa **langue d'échange** (l'une des 6 : FR, NL, EN, ES, PT, IT).
- Ces modèles sont écrits **une seule fois, en français** (version de référence).
- Au moment d'envoyer, l'agent les **traduit automatiquement** dans la langue d'échange du client. Une seconde vérification compare la traduction au français : si le sens diffère, la fiche passe dans ta boîte de validation.
- Les e-mails de prospection sont écrits dans la langue de l'entreprise visée (néerlandais pour une entreprise flamande, par exemple).

## Qui envoie

- **Adresse :** `contact@opalcreationstudio.com`. La réception est gratuite via le routage e-mail de Cloudflare vers ta boîte personnelle. L'envoi se fait depuis ta messagerie avec « Envoyer en tant que » (réglage à vérifier dans ta messagerie).
- **Au début :** l'agent prépare le message, tu cliques sur « Copier » dans la boîte de validation et tu l'envoies. **Plus tard :** envoi automatique depuis l'espace client.
- 🟢 = part automatiquement · 🟣 = attend ta validation

---

## 0. Prospection 🟣

**Objet :** [accroche liée au problème repéré]

> Bonjour,
>
> [Une phrase sur ce que nous avons remarqué : pas de site / site illisible sur téléphone / site en une seule langue.]
>
> Nous avons préparé un exemple de site pour un [métier proche], pour vous donner une idée : [lien vers la démo du thème].
>
> Opal Creation Studio crée et met à jour des sites pour les commerces bruxellois, dans les langues de leurs clients, et produit chaque mois des vidéos pour leurs réseaux sociaux. Tout se fait en ligne, sans rendez-vous.
>
> Si cela vous intéresse, vous pouvez décrire votre projet en 5 minutes : [lien vers le formulaire].
>
> Belle journée,
> Opal Creation Studio
>
> *Vous ne souhaitez plus recevoir nos messages ? Répondez simplement « STOP ».*

**Relance J+4 :** « Bonjour, nous nous permettons de revenir vers vous au sujet de votre site. L'exemple est toujours visible ici : [lien]. Belle journée. »
**Relance J+10 (dernière) :** « Bonjour, dernier petit message de notre part : si un site vous intéresse un jour, vous pouvez décrire votre projet ici : [lien]. Nous ne vous écrirons plus. »

Règles : uniquement des adresses génériques d'entreprise (info@, contact@…), jamais d'adresse personnelle, et une adresse qui a répondu « STOP » n'est plus jamais contactée.

---

## 1. Demande reçue 🟢

> Bonjour [Prénom],
> Merci pour votre demande. Nous l'étudions et vous envoyons une proposition sous 48 h.
> Opal Creation Studio

> **Nouvel ordre (23/11) :** après la demande, le client reçoit d'abord son aperçu gratuit (e-mail « Votre aperçu est prêt »). Le récapitulatif de prix ci-dessous sert quand un projet sort du configurateur standard. Les e-mails réellement envoyés par l'espace client sont dans `src/lib/email.ts`.

## 2. Devis (projets hors configurateur) 🟣

> Bonjour [Prénom],
> Voici notre proposition pour [Entreprise] :
> — Formule [Formule], thème [Thème], [n] pages, langues : [langues]
> — Création : [prix] (acompte de [montant] à la commande, solde avant la mise en ligne)
> — Abonnement : [prix]/mois à partir de la mise en ligne[, engagement de 3 mois]
> — Délai estimé : [délai] après réception de vos contenus
>
> Pour réserver votre place, réglez l'acompte ici : [lien de paiement]. Le paiement vaut acceptation de nos conditions générales de vente : [lien].
> Opal Creation Studio

## 3. Bienvenue 🟢 (après l'acompte)

> Bonjour [Prénom],
> Bienvenue ! Votre espace client est prêt : [lien de connexion].
> Vous y trouverez la liste de ce qu'il nous faut (logo, photos, informations, nom de domaine), avec des explications pour chaque élément. Dès que tout est déposé, la création commence.
> Opal Creation Studio

## 4. Relance des contenus 🟢 (J+3, J+7, J+14)

> Bonjour [Prénom],
> Pour avancer sur votre site, il nous manque encore :
> — [élément 1]
> — [élément 2]
> Vous pouvez les déposer ici : [lien]. Votre site sera prêt environ [délai] après.
> Opal Creation Studio

**J+30 sans réponse 🟣 :** « Bonjour [Prénom], sans nouvelles de votre part, nous mettons votre projet en pause. Il reprendra dès que vous déposerez vos contenus, avec un nouveau délai. Votre acompte reste acquis. »

## 5. Première version prête 🟣

> Bonjour [Prénom],
> La première version de votre site est prête : [lien d'aperçu].
> Vous pouvez la commenter directement dans votre espace client. Deux séries de corrections sont incluses.
> Opal Creation Studio

## 6. Corrections reçues 🟢

> Bonjour [Prénom],
> Nous avons bien reçu vos corrections :
> — [changement 1]
> — [changement 2]
> Nouvelle version d'ici [délai]. [Il vous reste une série de corrections incluse.]
> Opal Creation Studio

## 7. Mise en ligne 🟣

> Bonjour [Prénom],
> Votre site est prêt à être publié. Pour le mettre en ligne, réglez le solde ici : [lien de paiement].
> Dès réception, il sera visible sur [domaine], et vous recevrez un petit guide pour tout comprendre. Votre abonnement démarre ce jour-là.
> Opal Creation Studio

## 8. Modification faite 🟣

> Bonjour [Prénom],
> C'est en ligne : [résumé du changement] sur la page [page], dans [langues].
> Voir la page : [lien]
> Opal Creation Studio

## 9. Vidéo livrée 🟣

> Bonjour [Prénom],
> Votre vidéo « [titre] » est prête : [lien de téléchargement].
> Légende proposée : « [légende] » [hashtags]
> Il vous reste [n] vidéo(s) ce mois-ci.
> Opal Creation Studio

## 10. Bilan 🟣 (trimestriel en Opale, mensuel en Diamant)

> Bonjour [Prénom],
> Votre bilan [période] :
> — [n] modifications faites, [n] vidéos livrées
> — [n] visites sur votre site, page la plus vue : [page]
> — Notre suggestion pour le mois prochain : [idée]
> Opal Creation Studio

## 11. Rappel de paiement 🟢 (J+3, J+10)

> Bonjour [Prénom],
> Le paiement de votre abonnement du [date] n'a pas pu aboutir. Vous pouvez le régulariser ici : [lien].
> Sans régularisation d'ici le [date J+15], vos modifications et vidéos seront mises en pause. Votre site reste en ligne.
> Opal Creation Studio

## 12. Fin d'abonnement 🟣

> Bonjour [Prénom],
> Votre résiliation est bien prise en compte et prendra effet le [date].
> Votre site reste en ligne et vous appartient : votre domaine et votre hébergement sont à votre nom. Nous retirerons notre accès de travail à cette date.
> Merci pour votre confiance, et à bientôt peut-être.
> Opal Creation Studio

## 13. Demande transmise en urgence 🟢

> Bonjour [Prénom],
> Votre message est transmis en priorité à l'équipe. Vous recevez une réponse très rapidement.
> Opal Creation Studio
