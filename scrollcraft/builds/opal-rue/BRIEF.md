# Opal · La rue (accueil niveau Diamant)

Brief du 30 novembre 2026. Réponses de l'utilisateur à l'interview scroll-craft : il n'avait pas d'idée et a demandé des propositions par question. Il a retenu, à chaque question, l'option recommandée. Les formulations ci-dessous sont donc celles des options qu'il a choisies.

Contexte : trois directions précédentes ont été refusées (vitrail Art nouveau, BD ligne claire, opale pastel améliorée). La consigne de l'utilisateur : « un site Diamant pour Opal Creation Studio avec les animations scroll-craft, de qualité, pour que le client ait déjà une bonne impression du site ».

## Les 8 réponses

1. **Ambiance** : vitrines la nuit. Bruxelles le soir, des vitrines de commerces qui s'allument une à une, lumière chaude et cinéma (réf. *In the Mood for Love*, *Drive*). Nos clients sont des commerces : leurs vitrines deviennent des sites.
2. **Parcours** : la démo d'abord. Le visiteur voit tout de suite un site naître pour son métier, puis nos 3 sites exemples, puis les prix, les étapes, et enfin « Mon aperçu gratuit ».
3. **Énergie** : calme et beau en arrivant, ça monte jusqu'à la démo (le moment fort), puis calme et rassurant sur les prix, et une fin forte.
4. **Le moment** : « J'ai tapé le nom de ma boutique et j'ai vu mon propre site se construire sous mes yeux. »
5. **Ce qu'aucun site ne fait** : le visiteur tape le nom de son commerce, il s'allume en néon sur une vitrine, puis devient le titre de sa maquette, qui se construit au défilement. Le nom le suit jusqu'à la commande.
6. **Distance au premium minimaliste** : riche, dense, coloré. Beaucoup à voir, des couleurs chaudes de néons et de vitrines, mais rangé et lisible.
7. **Monde** : une rue continue. Toute la page est une même rue de Bruxelles la nuit : on avance le long des vitrines, chaque section est une vitrine différente.
8. **Images** : 0 € de budget. Photos déjà dans le projet (démos café, coiffure, menuiserie) dans les vitrines, et tout le reste fait en code.

## Décisions de construction (Claude)

- **Grammaire : monde continu.** Une seule scène fixe, un seul espaceur, des fenêtres de texte. Pas de vidéo générée (budget 0 €) : la rue est une vraie scène 3D temps réel (three.js, déjà présente dans le projet). La caméra la parcourt au défilement. C'est la seule façon d'avoir un monde continu sans coutures, et sans dépense.
- **Rue bruxelloise, pas carte postale.** Maisons étroites à pignons à gradins, briques et pierre bleue, vitrines au rez-de-chaussée, pavés mouillés qui reflètent les enseignes. Pas d'Atomium, pas de Manneken-Pis.
- **Couleurs.** Nuit bleu encre, lumière de lampadaire au sodium (ambre), et des néons dans les couleurs de l'opale (lilas, rose, ciel, menthe, miel). La marque Opal devient la lumière de la rue.
- **Le nom suit le visiteur.** Saisi dans la rue, il apparaît sur l'enseigne, dans la maquette, puis dans le lien vers /commander (`?metier=…&nom=…`).

## La courbe d'émotion

| # | Étape (position dans la rue) | Émotion | Ce qui la provoque à l'écran |
|---|---|---|---|
| 1 | La rue | Calme, émerveillement | La rue la nuit, la pluie vient de s'arrêter, les vitrines brillent sur les pavés. La caméra avance lentement. Une seule phrase. |
| 2 | La vitrine vide | Curiosité, puis reconnaissance | La caméra s'arrête devant une boutique éteinte, l'enseigne est vide. « Comment s'appelle votre commerce ? » Le visiteur tape, et son nom s'allume en néon, lettre par lettre. |
| 3 | Sa vitrine | **Émerveillement (le pic)** | La caméra entre dans la vitrine, et le site de son commerce se construit à l'intérieur : le plan, ses textes avec son nom, les photos, les couleurs, les six langues, l'adresse. Puis « En ligne ». |
| 4 | Les vitrines voisines | Confiance | La caméra repart le long de trois vitrines allumées : nos trois sites exemples, à visiter. |
| 5 | Le kiosque des prix | Soulagement | Une portion calme de la rue. Trois prix clairs, payés une fois, et Tranquillité. Rien ne bouge sauf la lumière. |
| 6 | Les lampadaires | Assurance | Quatre lampadaires s'allument un à un, un par étape : aperçu gratuit, acompte, création, mise en ligne. |
| 7 | Retour à sa boutique | Résolution | La rue revient sur sa boutique : son enseigne brille, « Ouvert » s'allume, la porte est éclairée. Le bouton « Mon aperçu gratuit » est là, dans la lumière. |

Pas de silence volontaire : la portion des prix est calme, mais il y a toujours quelque chose à lire.

## Le pic

« J'ai tapé le nom de ma boutique, il s'est allumé en néon, et la caméra est entrée dans la vitrine pendant que mon site se construisait dedans. » Étape 3, la plus longue portion de rue.

## La phrase à raconter

« C'est le site où on se promène dans une rue de Bruxelles la nuit, et où ta propre boutique s'allume avec ton nom dessus. »
