# Module brume (`shared/`)

`mist-intro.ts` est l'entrée en brume d'Opal. Des voiles de brume nacrée s'écartent, des rayons de lumière aux couleurs données traversent la scène avec des halos et du pollen, puis tout s'efface. L'accueil du studio et tous les sites Diamant l'utilisent.

Le module ne dépend que de three 0.170, importé à la demande depuis l'intérieur du module : en mode léger, three n'est jamais téléchargé.

## API

```ts
import { mountMistIntro, mistVeilCss } from '@shared/mist-intro';

const intro = mountMistIntro({ container, colors, duration, lite, renderer, scene, camera, veil, skipOnInput, onProgress, onDone });
await intro.ready; // la brume est en place (ou il n'y en a pas)
await intro.done;  // la brume a disparu, tout est libéré
intro.skip();      // dissipe ce qui reste en 450 ms
intro.dispose();   // arrête tout de suite et libère tout
```

| Option | Rôle |
|---|---|
| `container` | Élément couvert par la brume (le héros, la scène de l'accueil). Il reçoit le canvas quand aucune scène n'est fournie. |
| `colors` | 2 à 5 couleurs hexadécimales. Les couleurs sombres sont éclaircies et les pastels un peu approfondis, la teinte est gardée. Moins de 2 couleurs valides : les 5 pastels du logo. |
| `duration` | Durée totale en ms, de la brume dense à rien. 3 500 par défaut, bornée entre 1 200 et 10 000. |
| `lite` | Mode léger : aucun WebGL, un fondu CSS de 300 ms. `prefers-reduced-motion` l'impose, et l'absence de WebGL 2 aussi. |
| `renderer`, `scene`, `camera` | Scène three existante, avec une `PerspectiveCamera`. Sans `scene` et `camera`, le module crée son propre canvas transparent. |
| `veil` | Élément qui couvre déjà le conteneur au premier affichage (fond : `mistVeilCss(colors)`). Le module le fond dès que la brume est dessinée. |
| `skipOnInput` | La première molette, touche, tape ou clic dissipe la brume. Vrai par défaut avec son propre canvas, faux dans une scène existante. |
| `onProgress(p)` | Progression linéaire de 0 à 1 à chaque image (déplacement de caméra, apparition de l'interface). |
| `onDone()` | Appelé une fois, à la fin (ou après `dispose`). |

`mistVeilCss(colors)` renvoie un fond CSS identique à la première image dense. Il ne touche pas au DOM : on peut l'appeler côté serveur, dans le frontmatter Astro.

Ce que le module gère seul :

- la pause quand l'onglet est caché, sans saut à la reprise ;
- le redimensionnement, avec une densité de pixels plafonnée à 1,75 (1,25 sur mobile) ;
- un calque `.mist-intro` en `position: absolute; inset: 0; pointer-events: none`, avec `z-index: var(--mist-z, 30)` (styles en ligne, compatibles avec une CSP stricte) ;
- un conteneur en `position: static` passe en `relative` le temps de l'entrée ;
- la perte du contexte WebGL termine l'entrée proprement ;
- à la fin, tout est retiré et libéré : géométries, matériaux, textures, et le renderer avec son contexte quand le module a créé son propre canvas.

## Accueil du studio (scène existante)

```ts
const intro = mountMistIntro({
  renderer, scene, camera, container: stage, colors: OPAL_COLORS, lite,
  veil: stage.querySelector('.cite-veil'),
  onProgress: (p) => dolly(p),          // la caméra avance dans la brume
  onDone: () => stage.classList.add('ui-on'),
});
await intro.ready;                       // avant le premier rendu : la cité n'apparaît jamais sans brume
skipButton.addEventListener('click', () => intro.skip(), { once: true });
```

- La scène hôte continue de faire son rendu à chaque image pendant l'entrée. Le module ne rend rien lui-même dans ce cas.
- Pendant l'entrée, le module pilote `scene.fog` (`Fog` ou `FogExp2`) : densité et couleur partent du dense et reviennent exactement aux valeurs d'origine. Ne pas animer le brouillard en même temps.
- Les voiles, rayons, halos et le pollen vivent dans un groupe qui suit la caméra (`renderOrder` 1000, sans test de profondeur). Les distances suivent `camera.near` : n'importe quelle échelle de scène convient.
- Avec un bloom, garder un seuil assez haut (0,9 ou plus) : la brume est presque blanche.
- En mode léger, la scène n'est pas créée : appeler `mountMistIntro({ container, colors, lite: true })` donne le fondu court.

## Sites Diamant (`client-kit`)

Le voile est rendu côté serveur pour couvrir le héros dès le premier affichage. Le script charge ensuite le module, qui prend le relais.

```astro
---
import { mistVeilCss } from '@shared/mist-intro';
const colors = [accent, accent2].filter(Boolean);
---
<div class="mist-veil" aria-hidden="true" data-colors={JSON.stringify(colors)} style={`background:${mistVeilCss(colors)}`}></div>
<noscript><style>.mist-veil{display:none}</style></noscript>
<style>
  .mist-veil { position: absolute; inset: 0; z-index: var(--mist-z, 30); pointer-events: none;
    animation: mist-veil-out 300ms 5s forwards; } /* filet de sécurité si le script ne charge pas */
  @keyframes mist-veil-out { to { opacity: 0; visibility: hidden; } }
</style>
<script>
  const veil = document.querySelector<HTMLElement>('.mist-veil');
  const hero = veil?.parentElement;
  if (veil && hero) {
    const colors = JSON.parse(veil.dataset.colors || '[]');
    const lite = document.documentElement.classList.contains('lite');
    import('@shared/mist-intro')
      .then(({ mountMistIntro }) => mountMistIntro({ container: hero, colors, veil, lite }))
      .catch(() => veil.remove());
  }
</script>
```

- Le voile doit être un enfant direct du héros, et le héros doit être positionné.
- La couche 3D du héros (Scene3D) peut se charger pendant l'entrée : la brume passe par-dessus. Pour économiser le GPU sur mobile, on peut attendre `intro.done` avant de la démarrer.

## Configuration Vite

`shared/` est hors de la racine du kit client. Les deux configs Astro ont besoin d'un alias, et le kit a aussi besoin de `server.fs.allow`, sinon `astro dev` refuse de servir le module.

`client-kit/astro.config.mjs` :

```js
vite: {
  resolve: {
    alias: {
      '@shared': fileURLToPath(new URL('../shared/', import.meta.url)),
      // … alias existants
    },
  },
  // remplace la liste par défaut de Vite : la racine du dépôt couvre client-kit/, shared/ et node_modules/
  server: { fs: { allow: [fileURLToPath(new URL('..', import.meta.url))] } },
},
```

`astro.config.mjs` (studio) :

```js
vite: {
  resolve: { alias: { '@shared': fileURLToPath(new URL('./shared/', import.meta.url)) } },
  server: { fs: { allow: [fileURLToPath(new URL('.', import.meta.url))] } },
},
```

Dans les deux cas, `three` se résout vers `node_modules/three` à la racine du dépôt : il n'y a qu'une copie de three dans chaque build.
