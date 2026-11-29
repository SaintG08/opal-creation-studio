# API des agents

L'espace admin (`/admin`) est l'endroit où tout se passe. Les agents IA y prennent leur travail et y rendent leurs résultats, qui arrivent dans ta boîte de validation.

## Authentification

Chaque appel porte l'en-tête :

```
Authorization: Bearer <AGENT_TOKEN>
```

`AGENT_TOKEN` est dans `.dev.vars` (local) ou dans les secrets Cloudflare (en ligne). Ne le donne jamais à un client.

## 1. Lire le travail en attente

```
GET /api/agent/jobs
GET /api/agent/jobs?kind=apercu        (apercu | final | livraison | modification | video)
```

Réponse : une liste de tâches, chacune avec la configuration du client (formule, thème, couleurs, pages, fonctions, langues, objectif, métier, domaine…), sa langue d'échange et les consignes (`instructions`, par exemple la correction demandée).

## 2. Prendre une tâche

```
POST /api/agent/jobs/<id>
{"action": "start"}
```

## 3. Rendre le résultat

```
POST /api/agent/jobs/<id>
{"action": "result", "url": "https://…", "summary": "Ce qui a été fait, en une phrase", "agent": "Designer"}
```

`url` = l'aperçu, le site final, le site en ligne, la page modifiée ou la vidéo. Uniquement des liens `https://`.
La tâche passe dans **« À valider »**. Quand tu cliques sur ✅, le client reçoit automatiquement le résultat dans son espace et l'e-mail correspondant.

## Ce que fait chaque type de tâche

| Type | Quand elle apparaît | Ce que l'agent rend | Après ta validation |
|---|---|---|---|
| `apercu` | Le client a confirmé son compte, ou demande un ajustement | Lien vers l'aperçu d'une page | Le client voit l'aperçu et peut payer l'acompte |
| `final` | Acompte payé, ou corrections demandées | Lien vers le site complet | Le client vérifie et peut payer le solde |
| `livraison` | Solde payé | Lien du site en ligne | Le site est marqué « En ligne », l'abonnement démarre |
| `modification` | Demande d'un abonné | Lien vers la page modifiée | Le client est prévenu |
| `video` | Commande d'un abonné | Lien vers la vidéo | Le client est prévenu |

## Exemple avec Claude Code

Demande à un agent Claude Code : « Lis les tâches `apercu` sur l'API des agents, construis l'aperçu d'une page à partir du thème et de la configuration, publie-le en aperçu sur Cloudflare Pages, puis rends le lien avec l'action `result`. »

Tant que les agents ne sont pas branchés, tu peux tout faire à la main depuis `/admin` : sur chaque tâche « Chez les agents », bouton **Saisir le résultat à la main**.
