// "Brief de production": everything about a client's order, written as a ready-to-run prompt for Claude Code.
// The founder copies it (admin › client › Brief) and pastes it in Claude Code, in the studio folder.
import { parseList } from './db';
import { PLANS, isPlan, THEMES, SUBSCRIPTION, SUBSCRIPTIONS, isBilling, subscriptionPrice, BILLING_SHORT, euro } from './pricing';
import { QUALITY_RULES, qualityFor } from './quality';

const slugify = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'client';

export function productionBrief(p: any, c: any, files: any[], task?: any) {
  const plan = isPlan(p.plan) ? PLANS[p.plan] : null;
  const theme = THEMES.find((t) => t.id === p.theme);
  const q = qualityFor(p.plan);
  const slug = slugify(c?.company || c?.name || 'client');
  const list = (xs: string[]) => (xs.length ? xs.map((x) => `- ${x}`).join('\n') : '- (aucune)');
  const photos = files.filter((f) => String(f.type).startsWith('image/'));
  const docs = files.filter((f) => !String(f.type).startsWith('image/'));
  return `# Brief de production — ${c?.company || c?.name || 'Client'}

Tu es le développeur d'Opal Creation Studio. Fabrique le site de ce client avec le kit du studio (\`client-kit/\`), en respectant le pack vendu, la charte de qualité et la langue du client. Tout le contenu va dans \`clients/${slug}/site.json\` ; ne modifie jamais le code du kit pour un seul client.

## Le client
- Entreprise : ${c?.company || '—'}
- Contact : ${c?.name || '—'} · ${c?.email || '—'}${c?.phone ? ` · ${c.phone}` : ''}
- Métier et commune : ${p.sector || '—'}
- Langue d'échange : ${c?.lang || 'Français'}
- Site actuel : ${p.current_site || 'aucun'}
- Nom de domaine souhaité : ${p.domain || 'à définir'}

## Ce qu'il a acheté
- Pack **${plan?.name || p.plan}** (${plan?.label || ''}) — ${euro(p.site_price || plan?.site || 0)}, paiement unique (aperçu gratuit, 50 % / 50 %)
${list(plan ? [...plan.features] : [])}
- Abonnement **${SUBSCRIPTION.name}** (obligatoire dès la mise en ligne) : ${isPlan(p.plan) ? `${euro(subscriptionPrice(p.plan, isBilling(p.billing) ? p.billing : 'mois'))} par ${BILLING_SHORT[isBilling(p.billing) ? p.billing : 'mois']} — le client modifie lui-même : ${SUBSCRIPTIONS[p.plan].self.join(', ')}` : '—'}

## Ce que le site doit lui apporter
> ${(p.objective || '—').replace(/\n/g, '\n> ')}

## Contenu demandé
- Style : ${theme ? `${theme.name} (${theme.mood}, démo ${theme.demo})` : p.theme}
- Couleurs souhaitées : ${p.colors || 'à proposer depuis son métier'}
- Pages (${parseList(p.pages).length} / ${plan?.maxPages ?? '?'} max) :
${list(parseList(p.pages))}
- Fonctions :
${list(parseList(p.features))}
- Langues (toutes incluses) :
${list(parseList(p.languages))}
- Sites qu'il aime : ${p.inspiration || '—'}

## Fichiers déposés par le client (espace studio › fiche projet)
${photos.length ? photos.map((f) => `- 🖼 ${f.name}`).join('\n') : '- aucune photo : utilise des photos libres de droits cohérentes, marquées à remplacer'}
${docs.length ? docs.map((f) => `- 📎 ${f.name}`).join('\n') : ''}

## Étapes
1. \`npm run site -- init ${task?.id || '<id de la tâche « Site complet »>'}\` (crée \`clients/${slug}/site.json\` depuis cette commande).
2. Dépose les photos dans \`clients/${slug}/photos/\` (hero, about, galerie).
3. Écris tous les textes dans **chaque langue** (vrais, vérifiables, aucun avis inventé, ton du métier, verbes d'action). ${p.plan === 'diamant' ? 'Diamant : rédige un vrai texte commercial (bénéfices, preuves, appel à l\'action par page).' : ''}
4. ${p.plan === 'quartz' ? 'Quartz : modèle du thème, seule la couleur d\'accent change.' : 'Opale / Diamant : remplis le bloc `design` (hero, shape, font, palette) pour un design propre au client.'}
5. \`npm run site -- build ${slug} --strict\` jusqu'à zéro erreur, puis \`npm run site -- deploy ${slug}\` et \`npm run site -- submit <tâche> <url>\`.

## Charte de qualité (bloquante)
${QUALITY_RULES.map((r, i) => `${i + 1}. ${r}`).join('\n')}

Budget ${plan?.name || ''} : page ≤ ${q.budget.max_page_weight_kb} Ko, JavaScript ≤ ${q.budget.max_javascript_kb} Ko, score mobile ≥ ${q.budget.mobile_score_min}. ${q.effects}

Réponds en français. Quand le site est rendu, résume ce que tu as fait et ce qui manque (contenus à demander au client).
`;
}
