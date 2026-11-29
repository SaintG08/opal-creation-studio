# Archive

Ce qui ne fait plus partie de l'offre, gardé pour plus tard (décision du 27/11/2026 : le studio ne vend plus de vidéos).

- `video-kit/` : le kit vidéo Remotion (6 modèles, niveaux Quartz / Opale / Diamant, 3D, voix off Chatterbox, musique composée).
- `scripts/client-video.mjs` : la fabrique `npm run video -- init | still | render | submit`.
- `docs/fabrication-videos.md` : le guide.
- `video-examples/` : les vidéos test des clients exemples.

Pour le réactiver : remettre `video-kit/` et `scripts/client-video.mjs` à la racine, rajouter `"video": "node scripts/client-video.mjs"` dans `package.json`.
