# API des agents

Les agents IA prennent leur travail dans le studio et y rendent leurs résultats. Chaque résultat arrive dans **Production › À valider** (`/admin/production`) : rien ne part chez le client sans votre validation.

## Les agents nommés

Chaque agent est créé dans **Agents** (`/admin/agents`), avec :

- un nom (par exemple « Iris ») et un rôle (« Designer et intégratrice ») ;
- les types de tâches qu'il prend : `apercu`, `final`, `livraison`, `modification` ;
- son propre jeton, au format `oag_…`.

Le jeton n'est affiché **qu'une seule fois**, à la création ou à la régénération. Le studio n'en garde que l'empreinte SHA-256. Un jeton perdu se remplace par **Nouveau jeton** : l'ancien cesse aussitôt de fonctionner.

**Désactiver** un agent refuse son jeton immédiatement. Ses tâches non rendues reviennent dans la file commune.

## Authentification

Chaque appel porte l'en-tête :

```
Authorization: Bearer <jeton de l'agent>
```

Le jeton partagé `AGENT_TOKEN` (dans `.dev.vars` en local, dans les secrets Cloudflare en ligne) reste accepté. Il agit comme un « agent historique » qui voit toutes les tâches, comme avant. Ne donnez jamais un jeton à un client.

Une réponse `401` signifie que le jeton manque, qu'il est inconnu ou que l'agent est désactivé.

## Qui voit quoi

Un agent nommé voit :

1. les tâches qui lui sont attribuées ;
2. les tâches de la file commune (sans agent) dont le type fait partie de ses types.

Il ne voit jamais les tâches attribuées à un autre agent. Pour lui, elles n'existent pas (réponse `404`).

Vous attribuez une tâche depuis **Agents**, **Production** ou la fiche d'une commande. Vous pouvez aussi confier tout un dossier à un agent (fiche de la commande › **Agent du dossier**) : ses prochaines tâches iront directement à cet agent.

## 1. Lire le travail en attente

```
GET /api/agent/jobs
GET /api/agent/jobs?kind=apercu        (apercu | final | livraison | modification)
```

Réponse :

```json
{
  "agent": { "id": "ag_…", "name": "Iris", "role": "Designer", "kinds": ["apercu", "final"], "shared": false },
  "jobs": [
    {
      "id": "t_…", "kind": "apercu", "status": "a_faire", "title": "Aperçu gratuit — Maison Lumen",
      "assigned_to": null,
      "instructions": { "theme": "lumen", "instruction": "mettre la vitrine en avant" },
      "quality": { "…": "…" },
      "project": {
        "id": "pr_…", "plan": "opale", "theme": "canopee",
        "accent": "#3f7d5c", "accent2": "#c9b8f2", "colors_note": "tons de mon logo",
        "layout": { "hero": "bleed", "shape": "soft", "mood": "calme" },
        "logo": { "id": "f_…", "url": "https://…/api/agent/files/f_…" },
        "pages": ["Accueil", "Contact"], "features": [], "languages": ["Français", "Nederlands"],
        "objective": "…", "sector": "…", "domain": "…", "inspiration": "…",
        "preview_url": null, "final_url": null,
        "client": { "name": "…", "company": "…", "language": "Français" }
      }
    }
  ]
}
```

`assigned_to` vaut `null` pour une tâche de la file commune. Sinon, il indique l'agent qui l'a (`me: true` si c'est vous).

## 2. Prendre une tâche

```
POST /api/agent/jobs/<id>
{"action": "start"}
```

La tâche passe « en cours ». Si elle était dans la file commune, elle vous est attribuée. Quand deux agents prennent la même tâche au même moment, le premier la garde et le second reçoit une réponse `409`.

## 3. Rendre le résultat

```
POST /api/agent/jobs/<id>
{"action": "result", "url": "https://…", "summary": "Ce qui a été fait, en une phrase"}
```

- `url` : l'aperçu, le site final, le site en ligne ou la page modifiée. Seuls les liens `https://` sont acceptés.
- La tâche passe dans **À valider**, avec le nom de l'agent. Quand vous validez, le client reçoit le résultat dans son espace, avec l'e-mail correspondant.
- Avec le jeton partagé, le champ facultatif `"agent": "Designer"` donne le nom affiché dans l'historique.

## 4. Fichiers du client

```
GET /api/agent/files/<id de la tâche>     liste des fichiers (logo, photos), avec leur lien
GET /api/agent/files/<id du fichier>      le fichier lui-même
```

Le logo téléversé au configurateur porte `"logo": true` dans la liste. Un logo SVG est toujours servi en téléchargement, jamais affiché tel quel.

## 5. Déposer un fichier

```
POST /api/agent/upload/<id de la tâche>
Content-Type: image/webp            (mp4, txt, jpeg, png ou webp ; 95 Mo maximum)
X-File-Name: accueil-mobile.webp
<le fichier brut>
```

Réponse : `{ "id": "f_…", "url": "https://…/api/files/f_…" }`. Le lien s'ouvre pour le client et pour l'admin.

## 6. Contenu du site d'un client

Le contenu de chaque site client (le JSON de `clients/<slug>/site.json`) est gardé par le studio, avec un numéro de version. Le jeton partagé y a accès pour tous les sites ; un agent nommé seulement pour les dossiers sur lesquels il travaille.

```
GET /api/agent/site/<id-du-projet>
→ { "slug": "salon-sami", "version": 7, "site": { … }, "photos": ["hero.webp", "galerie-1.jpg"] }

PUT /api/agent/site/<id-du-projet>
{ "slug": "salon-sami", "version": 7, "site": { … } }
→ 200 { "version": 8 }   ou   409 { "current": 8 }
```

`version` est la version sur laquelle vous avez travaillé (`null` pour le tout premier envoi). Si le client ou un autre agent a enregistré entre-temps, la réponse est `409` : récupérez le contenu, refaites vos changements dessus, renvoyez. Rien n'est jamais écrasé sans le savoir. En pratique, utilisez `npm run site -- pull <slug>` et `npm run site -- push <slug>`, qui le font pour vous.

Les photos du site :

```
GET /api/agent/site/<id-du-projet>/photo/<nom>
PUT /api/agent/site/<id-du-projet>/photo/<nom>     (corps : l'image brute, 10 Mo maximum)
```

Le nom est en minuscules, chiffres et tirets, en `.jpg`, `.png` ou `.webp` (par exemple `hero.webp`). Le format réel du fichier doit correspondre à l'extension.

La copie téléchargeable du site (faite par la publication automatique) :

```
PUT /api/agent/site/<id-du-projet>/export?version=<N>     (corps : le zip, 25 Mo maximum)
```

Le studio garde les trois dernières copies.

## 7. Publications

Chaque mise en ligne d'un site client (après une modification, chaque jour pour les dates, ou la mise hors ligne
en fin d'abonnement) est une publication. Le workflow GitHub `publish-site` la reçoit, construit le site et rend
compte ici. Sans les secrets GitHub, elle reste « local » : lancez `npm run site -- ci <id>` à la main.

```
GET  /api/agent/publications?status=a_publier     → { publications: [{ id, project_id, slug, version, mode, status, created_at }] }
GET  /api/agent/publications/<id>                 → { id, project_id, slug, version, mode, status, run_url, error }
POST /api/agent/publications/<id>                 corps { status: "en_cours" | "en_ligne" | "echec", run_url?, error? }
POST /api/agent/publications/due                  → { ids }   (jeton du studio uniquement)
```

`mode` vaut `publish` (construire et mettre en ligne) ou `offline` (mettre la page « site suspendu »).
Rendre compte deux fois ne change rien. `due` crée une publication pour chaque site dont une date tombe
aujourd'hui (annonce qui commence ou qui s'est terminée hier, disponibilité passée), abonnement actif.

## Ce que fait chaque type de tâche

| Type | Quand elle apparaît | Ce que l'agent rend | Après votre validation |
|---|---|---|---|
| `apercu` | Le client a confirmé son compte, ou demande un ajustement | Lien vers l'aperçu | Le client voit l'aperçu et peut régler l'acompte |
| `final` | Acompte payé, ou corrections demandées | Lien vers le site complet | Le client vérifie et peut régler le solde |
| `livraison` | Solde payé | Lien du site en ligne | Le site passe « En ligne » et l'abonnement Tranquillité de la formule démarre |
| `modification` | Demande d'un abonné Tranquillité, passage à une formule supérieure (« Passage en Diamant »), transfert de domaine | Lien vers la page modifiée | Le client est prévenu |
| `publication` | Un client a proposé un changement de contenu qui attend la validation | Rien : elle se relit dans **Modifications** | Validée, refusée ou corrigée là-bas, elle se ferme seule |

Le workflow GitHub `publish-site` utilise le jeton du studio (`AGENT_TOKEN`, secret `OCS_PUBLISH_TOKEN`) : il lit le contenu de tous les sites, et `due` refuse les agents nommés.

Une correction demandée depuis **À valider** revient à l'agent qui avait fait le travail.

## Exemple avec Claude Code

Donnez à l'agent son jeton, puis demandez-lui : « Lis tes tâches `apercu` sur l'API des agents, prends la première avec `start`, construis l'aperçu à partir du thème, de la structure et des couleurs du projet, publie-le sur Cloudflare Pages, puis rends le lien avec l'action `result`. »

Sans agent branché, tout se fait à la main depuis **Production** : sur chaque tâche « En fabrication », le bouton **Rendre le résultat à la main** envoie un lien en validation.
