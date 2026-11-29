# Fabriquer les vidéos des clients

Les vidéos mensuelles des abonnés sont fabriquées par le **kit vidéo** (`video-kit/`, Remotion).
Chaque vidéo reprend les couleurs, les polices, le nom et les photos du site du client (`clients/<client>/site.json` et `photos/`).
Elle a **sa propre musique**, composée pour elle par `video-kit/tools/compose.mjs`. Tout est synthétisé, donc aucun droit d'auteur n'est à payer, et deux vidéos n'ont jamais la même mélodie.

## Les 4 commandes

À lancer dans le dossier `opal-creation-studio`. Le dossier de chaque fiche « Vidéo » de l'espace studio les affiche déjà remplies.

1. `npm run video -- init <tâche>` lit la commande du client et crée `clients/<client>/videos/<tâche>/video.json`, avec :
   - le modèle, le format, la durée, l'ambiance et la langue des sous-titres ;
   - le texte demandé par le client ;
   - les photos de son site proposées.

   Les textes à écrire sont marqués `TODO`, y compris la légende et les hashtags.
2. Complète `video.json`. Les textes sont courts, car ce sont les sous-titres à l'écran :
   - le texte principal fait 70 caractères au maximum ;
   - les lignes font 42 caractères au maximum.

   Choisis ensuite les photos (dans `clients/<client>/photos/` ou dans `photos/` à côté du fichier), puis vérifie une image : `npm run video -- still <client> <tâche> [seconde]`.
3. `npm run video -- render <client> <tâche>` compose la musique, prépare les photos et rend la vidéo `<client>-<tâche>-9x16.mp4`, avec `legende.txt` à côté. Compte environ 1 à 2 minutes pour 15 secondes de vidéo.
4. `npm run video -- submit <client> <tâche>` dépose la vidéo et la légende dans les fichiers du client. La fiche arrive dans ta boîte de validation, et le bouton « Valider et livrer la vidéo » prévient le client.

## Les modèles

| Modèle (commande du client) | Ce que la vidéo montre |
|---|---|
| Nouveauté | Le nom de l'entreprise, la photo avec le titre, un détail, puis l'appel à l'action |
| Promotion | La photo, le prix barré puis le nouveau prix, la date limite, puis l'appel à l'action |
| Avant / après | La transformation dévoilée par une ligne qui glisse (`beforePhoto`, `afterPhoto`) |
| Annonce | Un titre, les lignes de l'info (horaires, fermeture…) et la date |
| Coulisses | 3 à 6 photos enchaînées, chacune avec sa phrase, et une barre de progression comme en story |
| Présentation (Diamant) | 45 s : le nom, la promesse, les points forts numérotés, un montage, un avis client et l'appel à l'action |

Pour 7 secondes, les scènes d'ouverture sont retirées : on va droit au message.

## Ce qui change selon la formule

| | Quartz | Opale | Diamant |
|---|---|---|---|
| Style | Images et animations simples | Motion design dynamique | Motion design de luxe, avec de la 3D |
| Texte | La phrase apparaît en fondu | Chaque mot sort d'un masque, étiquettes balayées par une bande de couleur | Chaque mot pivote depuis l'espace |
| Passages | Fondu | Volet de couleur, ouverture en cercle, poussée, zoom flou | Cube 3D, éclair de lumière, zoom traversant |
| Rythme | Libre | Coupes sur le temps de la musique, bouton qui bat la mesure | Comme Opale |
| 3D | — | — | Produit en vitrine (photo en carte brillante qui tourne, reflet au sol, éclats), carrousel de photos dans l'espace |
| Voix off | — | Oui (si le client la veut) | Oui, plus expressive |
| Formats | 9:16 | 9:16 et 1:1 | 9:16, 1:1 et 16:9 |

## Les vidéos et photos du client

Le client peut joindre jusqu'à 12 photos ou séquences filmées à sa commande. Il peut aussi les déposer dans « Vos contenus », jusqu'à 95 Mo par vidéo.
- **Ce que fait `init`** : il les télécharge dans `media/` et les met en premier, devant les photos du site.
- **Commencer une séquence plus tard** : écris `"media/clip.mov@3.5"` pour la démarrer à 3,5 s.
- **Préparation au rendu** : les séquences passent en H.264, 1920 px au maximum, 20 s au maximum, sans le son d'origine. Notre musique et la voix jouent par-dessus.
- **Une séquence filmée reste en 2D** : la 3D de Diamant s'applique aux photos. Une scène 3D qui reçoit une séquence filmée passe automatiquement en version 2D, pour que la vidéo garde son mouvement.

## La voix off (Opale, Diamant)

- **Le moteur** : Chatterbox Multilingual, gratuit, sur ton ordinateur, avec ta carte graphique. Il parle les 6 langues du studio. C'est la voix intégrée du modèle : on n'imite jamais une vraie personne.
- **Une phrase par scène**, dans `voice.lines` :
  - `init` prépare une ligne par scène et indique de quelle scène il s'agit ;
  - une ligne vide veut dire « pas de voix sur cette scène » ;
  - écris les nombres en toutes lettres (« quatre-vingt-dix-neuf euros ») : le contrôle refuse les chiffres.
- **Le calage** : chaque scène dure au moins le temps de sa phrase, puis la musique est composée sur la longueur finale.
- **La musique** descend à 30 % sous la voix, puis remonte.
- **Transparence (loi européenne sur l'IA)** : la légende se termine par « Voix générée par IA » dans la langue de la vidéo, la carte de fin l'écrit en petit, et Chatterbox ajoute un filigrane inaudible à l'audio.
- **Le temps** : compte environ 30 s par phrase en plus du rendu.

Toutes les vidéos ont aussi en commun :
- **Les zones des boutons** : le texte reste hors des bords où Reels et TikTok placent leurs boutons (le haut sur 10 %, le bas sur 18 %).
- **Le bouton final** : sa couleur est choisie pour bien se voir sur le fond.
- **Le son** : la musique est réglée à −16 LUFS, le volume habituel des réseaux sociaux. Elle monte en 0,5 s et s'éteint sur la dernière 1,5 s.

## Les ambiances

| Ambiance | Musique |
|---|---|
| Douce | Fa majeur, 88 battements par minute, nappes chaudes et cloches de verre |
| Énergique | Sol majeur, 116 battements par minute, pulsation et grosse caisse |
| Élégante | La mineur, 76 battements par minute, lente et aérée |

Les vidéos test sont dans `clients/exemple-*/videos/test-*/` (une par formule).
