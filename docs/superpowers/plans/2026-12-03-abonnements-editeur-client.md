# Abonnements par formule et éditeur client — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the optional 100 €/month Tranquillité with a mandatory subscription per plan (49/99/150 € a month, 490/990/1 500 € a year), and give clients a content editor whose changes are validated by the founder (or published at once for notice, hours and availability), translated, built and deployed without the founder's PC.

**Architecture:** After delivery the client site's `site.json` and photos live in the studio (D1 `site_content`, R2 `sites/<project>/…`). Client edits become changesets (`content_changes`) checked against a per-plan whitelist (`src/lib/edits.ts`). Validation applies the changeset, translates the changed texts with Workers AI, and creates a `publications` row that a GitHub Actions workflow runs (`npm run site -- ci <publication>`: pull, build, deploy, export, report). Without GitHub secrets the same command runs from the PC.

**Tech Stack:** Astro 5 on Cloudflare Pages (D1, R2, Workers AI), Tailwind 4, Stripe and GitHub REST via `fetch`, Node 26 `node --test` (TypeScript read natively), `scripts/client-site.mjs` + `client-kit/`, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-03-abonnements-editeur-client-design.md`

## Global Constraints

- Budget 0 €: no new npm package. Free tiers only (Cloudflare Pages/D1/R2/Workers AI, GitHub Actions on a private repo, Stripe fees).
- Prices only in `src/lib/pricing.ts`; no page or email copies an amount.
- Mensuel 49 € / 99 € / 150 €; annuel 490 € / 990 € / 1 500 € (Quartz / Opale / Diamant). Site prices unchanged: 490 / 990 / 1 690 €.
- The subscription starts at launch (statut `livre`); first period asked with the balance.
- Copy in French, "nous", vouvoiement, short UI texts, no AI turns of phrase. No-break space before `€ h min % : ? !`; in Astro templates write `&nbsp;` (a raw U+00A0 next to `{…}` is lost at compile time).
- Schema changes only through `MIGRATIONS` in `src/lib/db.ts` (`CREATE TABLE IF NOT EXISTS`, `ALTER TABLE … ADD COLUMN`).
- Client sites stay static: Quartz ships 0 script; edited content is baked in at build time, never fetched live.
- Everything must work in dev (`DEV_MODE=1`) with no GitHub, Cloudflare account or AI binding.
- Accessibility as in Opal Deluxe: AA contrast, visible focus, keyboard, 44 px targets, `prefers-reduced-motion`.
- Tests: `npm test` (`node --test tests/`), imports with the `.ts` extension. Full check at the end of each task: `npm test` green; at the end of tasks that touch pages, `npm run build` green.

## Review Focus

1. **Version race** — the client edits from version 7 while the studio pushed version 8: the server refuses, nothing is overwritten, the client is asked to reload (tests in Task 7 and Task 10).
2. **Forged form** — a Quartz client posts `offer.groups.0.items.0.price` or `design.font`: refused whatever the browser sends (Task 10).
3. **Mixed changeset** — one save touches hours and a hero text: hours go live at once, the text waits for validation (Task 10).
4. **Dated blocks** — a notice whose end date is past, or ends before it starts, and availability entries in the past: refused at edit time, and never rendered by a build made after the date; the daily scheduled rebuild removes them (Tasks 9, 10, 12).
5. **Translation down** — Workers AI fails or is absent: the publication still goes out with the main-language text copied, and a "traduction à refaire" task appears (Task 11).

---

### Task 0: Branch

- [ ] **Step 1:** On `refonte-deluxe`, commit the verification fixes of 2026-12-02 (7 files: `Steps.astro`, admin `agents`, `clients/index`, `finances`, `apercu/[id]`, `conditions`, `confidentialite`) with message `fix: verification de l'admin et de l'espace client`, plus the spec and this plan (`docs: design et plan des abonnements et de l'editeur client`).
- [ ] **Step 2:** `git switch -c abonnements-editeur`. Run `npm test` → 57 pass.

### Task 1: Subscriptions in pricing

**Files:** Modify `src/lib/pricing.ts`. Test: create `tests/pricing.test.ts`.

**Interfaces — Produces:**
- `type Billing = 'mois' | 'an'`; `const BILLINGS: readonly Billing[]`; `isBilling(v: unknown): v is Billing`.
- `SUBSCRIPTION` keeps only `{ name: 'Tranquillité', pitch, features }` (common features: hébergement, SSL, domaine au nom du client, sauvegardes, mises à jour techniques). Its `monthly` field is removed so the compiler lists every old use.
- `SUBSCRIPTIONS: Record<PlanId, { monthly: number; yearly: number; self: string[]; studio: string[]; newPagesPerQuarter: number }>` — cents: quartz 4900/49000, opale 9900/99000, diamant 15000/150000; `newPagesPerQuarter` 0/0/1; `self` and `studio` = the lines of the spec §5 table (French copy).
- `subscriptionPrice(plan: PlanId, billing: Billing): number` (cents per period).
- `monthlyEquivalent(plan: PlanId, billing: Billing): number` — `monthly`, or `Math.round(yearly / 12)`.
- `upgradeQuote(from: PlanId, to: PlanId): { site: number } | null` — `PLANS[to].site - PLANS[from].site`, `null` when `to` is not above `from` (order quartz < opale < diamant).
- `PLANS.opale.features`: replace "Espace d'administration simple pour vous" with "Vous modifiez prix, horaires et photos en ligne"; `PLANS.diamant.features`: replace "Espace client et administration complets" with "Vous modifiez tout votre contenu en ligne".

- [ ] **Step 1: Write the failing tests** — `subscription prices per plan` (`subscriptionPrice('quartz','mois') === 4900`, `('opale','an') === 99000`, `('diamant','an') === 150000`); `yearly is two months free` (for every plan `yearly === monthly * 10`); `monthly equivalent` (`monthlyEquivalent('diamant','an') === 12500`); `upgrade quote` (`upgradeQuote('quartz','opale')` → `{ site: 50000 }`, `('opale','diamant')` → `{ site: 70000 }`, `('diamant','opale')` → `null`, `('opale','opale')` → `null`); `isBilling` accepts `'mois'`, `'an'`, refuses `'year'`, `''`, `null`.
- [ ] **Step 2:** `node --test tests/pricing.test.ts` → FAIL (exports missing).
- [ ] **Step 3:** Implement in `src/lib/pricing.ts`.
- [ ] **Step 4:** `node --test tests/pricing.test.ts` → PASS. (`npm test` may now fail to load `finance.test.ts`; fixed in Task 3.)
- [ ] **Step 5:** Commit `feat(offre): un abonnement par formule, mensuel ou annuel`.

### Task 2: Order and configurator

**Files:** Modify `src/lib/order.ts`, `src/lib/db.ts` (migration), `src/pages/api/projet/create.ts`, `src/pages/commander.astro`, `src/scripts/commander.ts`. Test: `tests/order.test.ts`.

**Interfaces — Consumes:** Task 1. **Produces:** `OrderData.billing: Billing` (replaces `tranquillite`); `FIELD_STEP.billing = 1`; `orderColumns(d)` returns `monthly_price: SUBSCRIPTIONS[d.plan].monthly`, `billing: d.billing`, `sub_wanted: 1`. Migration `ALTER TABLE projects ADD COLUMN billing TEXT DEFAULT 'mois'`.

- [ ] **Step 1: Update the tests** — remove the `tranquillite` cases; add `billing defaults to mois` (no field → `'mois'`), `billing an is kept`, `unknown billing is an error on step 1` (`{ field: 'billing', step: 1 }`), `columns carry the plan's monthly price and the billing` (opale + an → `monthly_price === 9900`, `billing === 'an'`, `sub_wanted === 1`).
- [ ] **Step 2:** `node --test tests/order.test.ts` → FAIL.
- [ ] **Step 3:** Implement in `order.ts`, add the migration, store `billing` in `create.ts`.
- [ ] **Step 4:** Configurator: step 1 shows under each plan its subscription ("puis 99 €/mois ou 990 €/an, dès la mise en ligne", amounts from `SUBSCRIPTIONS`); a radio pair `billing` (Par mois / Par an, 2 mois offerts) replaces the Tranquillité checkbox; the summary's second block becomes "Abonnement <Formule> : <prix>/<période>, démarre à la mise en ligne". Keep "Rien à payer aujourd'hui".
- [ ] **Step 5:** `npm test` (order + pricing pass), `npm run build` OK; in the browser `/commander`: switching plan updates the subscription line; mobile bar shows both blocks.
- [ ] **Step 6:** Commit `feat(commande): abonnement de la formule choisi au mois ou a l'an`.

### Task 3: Finance with yearly billing

**Files:** Modify `src/lib/finance.ts`. Test: `tests/finance.test.ts`.

**Interfaces — Produces:** `ProjectRow` gains `plan?: string | null; billing?: string | null`; `monthlyPriceOf(p)` → `p.monthly_price` when set, else `SUBSCRIPTIONS[plan].monthly` (fallback opale); new `recurringMonthlyOf(p): number` = `monthlyEquivalent(plan, billing)` when the plan is known, else `monthlyPriceOf(p)`; `recurringTotals` and every MRR use `recurringMonthlyOf`. The `fallbackMonthly` parameters are removed.

- [ ] **Step 1: Tests** — replace imports of `SUBSCRIPTION.monthly`; add `yearly subscriptions count for a twelfth in MRR` (one diamant yearly active + one quartz monthly active → `mrr === 12500 + 4900`, `arr === mrr * 12`); keep all existing cases green with explicit `monthly_price`.
- [ ] **Step 2:** FAIL. **Step 3:** implement. **Step 4:** `npm test` → all pass.
- [ ] **Step 5:** Commit `feat(finances): revenu mensuel avec les abonnements annuels`.

### Task 4: Stripe and subscription workflow

**Files:** Modify `src/lib/stripe.ts`, `src/lib/workflow.ts`, `src/lib/brief.ts`, `src/lib/email.ts` (texts only), `src/pages/api/client/action.ts`, `src/pages/api/admin/{payment,demo}.ts`, `src/lib/env.ts`.

**Interfaces — Produces:**
- `createSubscriptionCheckout(env, o & { interval: 'month' | 'year' })`.
- `updateSubscriptionPrice(env, subId: string, o: { amount: number; interval: 'month' | 'year'; label: string }): Promise<void>` — `GET /v1/subscriptions/{id}` for the item id, then `POST /v1/subscriptions/{id}` with `items[0][id]`, `items[0][price_data][…]`, `proration_behavior=create_prorations`; dev without key: no-op.
- `subscriptionPayment(env, p)` uses `subscriptionPrice(p.plan, p.billing)`; labels "Tranquillité <Formule> (mois|an)".
- `wantSubscription(env, p, on)` keeps cancellation/resume; "off" before launch no longer exists (subscription mandatory): action `tranquillite_off` before `livre` answers an error.
- Launch (`validateTask` for delivery): always asks the first period (no `sub_wanted` branch).

- [ ] **Step 1:** Implement; replace every `SUBSCRIPTION.monthly` in these files (`npx tsc --noEmit -p .` or `npm run build` lists them).
- [ ] **Step 2:** `npm test` pass, `npm run build` OK.
- [ ] **Step 3:** Dev check: admin "Générer la démo", then a delivered project's client sees the first period at the right amount and "Payer" (simulated) activates it.
- [ ] **Step 4:** Commit `feat(abonnement): prix et periode de la formule chez Stripe`.

### Task 5: Pages and copy of the subscription

**Files:** Modify `src/pages/index.astro` (Offres scene, comparatif dialog), `src/pages/conditions.astro`, `src/pages/dashboard/{index,factures,projet,demandes}.astro`, `src/pages/admin/{index,factures,finances,demandes}.astro`, `src/pages/admin/clients/[id].astro` (subscription block: plan, billing, price; no more "Choisie / Activer à la main" wording for optional), FAQ entries in `src/content/site.json` if they mention the optional subscription.

- [ ] **Step 1:** Offres: the separate "Tranquillité facultatif" card becomes one line under each plan card ("puis 49 €/mois · ou 490 €/an") and a block "Compris dans chaque abonnement" (common features + per-plan `self` and `studio` lines + "une demande à la fois, sous 48 h ouvrables" + Diamant "1 nouvelle page par trimestre").
- [ ] **Step 2:** `/conditions`: subscription mandatory from launch; monthly or yearly; what the client edits and what the studio does per plan; 48 h, one request at a time; Diamant quota; unpaid (Stripe retries, site may go offline after 14 days); end: site offline at the end of the paid period, domain transferred on request, copy of the site downloadable 90 days.
- [ ] **Step 3:** Client "Factures et options": subscription card shows plan, period, price, next charge; cancel dialog text says the site goes offline at the end of the period and what the client keeps. No "Retirer l'option" anymore.
- [ ] **Step 4:** `grep -rn "facultati" src` returns no line about the subscription; `npm run build` OK; browser: home Offres, `/conditions`, client factures, admin client file.
- [ ] **Step 5:** Commit `feat(textes): abonnement compris dans chaque formule`.

### Task 6: Content tables and agent API

**Files:** Modify `src/lib/db.ts`, `src/lib/env.ts`. Create `src/lib/siteContent.ts`, `src/pages/api/agent/site/[id].ts`, `src/pages/api/agent/site/[id]/photo/[name].ts`, `src/pages/api/agent/site/[id]/export.ts`. Test: create `tests/siteContent.test.ts`. Docs: `docs/agents-api.md`.

**Interfaces — Produces:**
- Tables: `site_content (project_id TEXT PRIMARY KEY, slug TEXT, json TEXT, version INTEGER, updated_at INTEGER, updated_by TEXT)`.
- `canWrite(current: number | null, expected: number | null | undefined): boolean` — true when nothing stored yet, or `expected === current`.
- `getContent(env, projectId): Promise<{ slug: string; site: any; version: number } | null>`.
- `saveContent(env, projectId, o: { slug: string; site: any; expected: number | null; by: string }): Promise<{ ok: true; version: number } | { ok: false; current: number }>` — single `UPDATE … WHERE version = ?` (or `INSERT`) so two writers cannot both win.
- `photoKey(projectId, name)` → `sites/<projectId>/photos/<name>`; `exportKey(projectId, version)` → `sites/<projectId>/export/site-<version>.zip`; `PHOTO_NAME = /^[a-z0-9][a-z0-9-]{0,60}\.(jpe?g|png|webp)$/`.
- Agent API (Bearer, `authenticateAgent`): `GET /api/agent/site/<id>` → `{ slug, version, site, photos: string[] }`; `PUT` body `{ slug, version, site }` → 200 `{ version }` or 409 `{ current }`; `GET|PUT /api/agent/site/<id>/photo/<name>` (PUT checks the bytes with the existing image sniffing, 10 Mo); `PUT /api/agent/site/<id>/export?version=N` (zip ≤ 25 Mo, keeps the last 3).

- [ ] **Step 1: Tests** — `canWrite(null, null)` true; `canWrite(7, 7)` true; `canWrite(8, 7)` false; `canWrite(7, undefined)` false; `photo names` accept `hero.webp`, refuse `../x.jpg`, `a.svg`, `A.JPG`.
- [ ] **Step 2:** FAIL. **Step 3:** implement. **Step 4:** PASS.
- [ ] **Step 5:** Dev check with curl and the shared `AGENT_TOKEN`: PUT version null → 1; PUT expected 0 → 409.
- [ ] **Step 6:** Commit `feat(contenu): contenu des sites clients au studio`.

### Task 7: Factory commands push, pull

**Files:** Modify `scripts/client-site.mjs`, `docs/fabrication-sites.md`.

**Interfaces — Produces:** `npm run site -- push <slug>` (reads `site.json` `project_id`, sends content with `expected` from `clients/<slug>/.version`, uploads every file of `photos/`, writes the new `.version`; 409 → message "Le client a modifié son contenu : lancez pull d'abord." and exit 1); `pull <slug> [--project <id>]` (creates the folder when missing, writes `site.json`, downloads photos, writes `.version`). `.version` is added to `.gitignore`.

- [ ] **Step 1:** Implement; then in dev with `clients/exemple-nacre` and a project id from `/admin/clients`: set `project_id`, `push` → version 1; `push` again → version 2; edit `.version` to 1 and `push` → refused; `pull` restores version 2.
- [ ] **Step 2:** Guide: "Après la livraison, le contenu vit au studio : `pull` avant de toucher au site, `push` après."
- [ ] **Step 3:** Commit `feat(fabrique): push et pull du contenu avec le studio`.

### Task 8: Publications and translation

**Files:** Modify `src/lib/db.ts`, `src/lib/env.ts` (`AI?`, `GITHUB_DISPATCH_TOKEN?`, `GITHUB_REPO?`), `wrangler.jsonc` (`"ai": { "binding": "AI" }`). Create `src/lib/translate.ts`, `src/lib/publish.ts`, `src/pages/api/agent/publications/index.ts`, `src/pages/api/agent/publications/[id].ts`, `src/pages/api/agent/publications/due.ts`. Test: create `tests/translate.test.ts`, `tests/publish.test.ts`.

**Interfaces — Consumes:** Task 6. **Produces:**
- Table `publications (id TEXT PRIMARY KEY, project_id TEXT, version INTEGER, mode TEXT, status TEXT, run_url TEXT, error TEXT, created_at INTEGER, finished_at INTEGER)`; `mode` `publish | offline`; `status` `a_publier | local | en_cours | en_ligne | echec`.
- Table `content_changes (id TEXT PRIMARY KEY, project_id TEXT, base_version INTEGER, changes TEXT, fast INTEGER, status TEXT, reason TEXT, validated_by TEXT, publication_id TEXT, created_at INTEGER, decided_at INTEGER)`; `status` `en_attente | validee | refusee | publiee | annulee | echec` (created here because `finishPublication` updates it; filled from Task 10 on).
- `M2M_LANG: Record<Lang, string>` (fr french, nl dutch, en english, es spanish, pt portuguese, it italian — confirm the accepted codes in the Workers AI docs for `@cf/meta/m2m100-1.2b` via context7 before coding).
- `type Translator = (text: string, from: string, to: string) => Promise<string>`; `aiTranslator(env): Translator | null`; `devTranslator: Translator` → `` `[${to}] ${text}` ``.
- `translateInto(site: any, paths: string[], main: string, langs: string[], tr: Translator): Promise<{ site: any; failed: boolean }>` — for each path whose value is a language object (or a plain string to turn into one), fills every other language; on any throw, copies the main text and sets `failed`.
- `createPublication(env, projectId: string, mode: 'publish' | 'offline'): Promise<{ id: string; status: string }>` — dispatches `POST https://api.github.com/repos/${GITHUB_REPO}/dispatches` `{ event_type: 'publish-site', client_payload: { publication: id } }` when both GitHub secrets exist (status `a_publier`), else status `local`.
- `finishPublication(env, id, r: { status: 'en_cours' | 'en_ligne' | 'echec'; run_url?: string; error?: string })` — on `en_ligne`: linked `content_changes` (Task 10) move to `publiee`, event + email to the client "Votre modification est en ligne"; on `echec`: event + message to the admin only.
- `datedRebuildsDue(sites: { projectId: string; site: any }[], todayKey: string): string[]` (pure) — projects whose `notice.from`, `notice.to` + 1 day, or an `availability[].date` + 1 day equals `todayKey` (`YYYY-MM-DD`, Brussels).
- Agent API: `GET /api/agent/publications?status=…`, `GET /api/agent/publications/<id>` (with slug and version), `POST /api/agent/publications/<id>` (body = `finishPublication` arg), `POST /api/agent/publications/due` (creates a `publish` publication for each `datedRebuildsDue` project with an active subscription, returns their ids).

- [ ] **Step 1: Tests** — translate: fills `nl` and `en` for `hero.title` from `fr`; plain string value becomes `{ fr, nl, en }`; a throwing translator gives `failed: true` and copies `fr`; paths for prices/hours (strings without language object at hours) are left untouched when listed as non-translatable by the caller. publish: `datedRebuildsDue` returns a project whose notice ends yesterday, one whose notice starts today, one with availability dated yesterday, and not one with nothing dated today.
- [ ] **Step 2:** FAIL. **Step 3:** implement. **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(publication): file de publication, traduction automatique`.

### Task 9: Notice and availability blocks in the kit

**Files:** Modify `client-kit/src/lib/site.ts`, `client-kit/src/lib/i18n.ts` (UI words), `client-kit/src/layouts/Site.astro` (notice band on every page), `client-kit/src/components/Blocks.astro` (availability list), `client-kit/src/pages/[...path].astro` (availability on home and contact when present), `scripts/lib/completeness.mjs`, `clients/exemple-nacre/site.json` (one availability example). Test: `tests/completeness.test.ts`.

**Interfaces — Produces:**
- `notice?: { text: L; from?: string; to?: string; tone?: 'info' | 'fermeture' | 'promotion' }` (dates `YYYY-MM-DD`); `noticeActive(notice, todayKey): boolean` in `site.ts`.
- `availability?: { title?: L; items: { label: L; date?: string; places?: number; full?: boolean }[] }`; `visibleAvailability(items, todayKey)` drops dated items before today.
- `checkSite` errors: notice `to` before `from`; availability `places` negative or not an integer.

- [ ] **Step 1: Tests** (`completeness.test.ts` imports the two helpers from `client-kit/src/lib/site.ts` only if it has no Astro imports; otherwise put them in `scripts/lib/dated.mjs` shared by both) — notice active between dates inclusive, inactive the day after `to`; past availability items hidden; `checkSite` flags `to < from`.
- [ ] **Step 2:** FAIL. **Step 3:** implement; the band is plain HTML/CSS (no script, Quartz stays at 0 JS), tone colours from the theme tokens, AA contrast.
- [ ] **Step 4:** PASS; `npm run site -- build exemple-nacre` OK; preview shows the band and the availability list.
- [ ] **Step 5:** Commit `feat(kit): bandeau d'annonce et disponibilites`.

### Task 10: Edit rules and changesets

**Files:** Create `src/lib/edits.ts`. Test: create `tests/edits.test.ts`.

**Interfaces — Consumes:** Task 1 (`PlanId`). **Produces:**
- `type SectionId = 'notice' | 'hours' | 'contact' | 'availability' | 'offer' | 'news' | 'photos' | 'texts' | 'faq' | 'reviews' | 'shop'`.
- `SECTIONS: Record<SectionId, { label: string; plans: PlanId[]; fast: boolean }>` — per spec §7 table; `fast` true for `notice`, `hours`, `availability`.
- `sectionsFor(plan: PlanId): SectionId[]`.
- `LIMITS = { title: 90, short: 280, paragraph: 900, items: { offer: 40, gallery: 60, shop: 20, news: 30, faq: 30, reviews: 30, availability: 40 } }`.
- `type Change = { path: string; before: unknown; after: unknown }`.
- `readSection(site: any, section: SectionId, lang: string): Record<string, unknown>` — the form's initial values in the main language.
- `buildChangeset(site: any, section: SectionId, values: Record<string, unknown>, plan: PlanId, lang: string, todayKey: string): { ok: true; changes: Change[] } | { ok: false; errors: { field: string; message: string }[] }` — refuses a section not in `sectionsFor(plan)`; validates (no HTML `<`/`>`, lengths, `https://` links, phone `^[+0-9 ().-]{6,20}$`, email, shop `buy_url` must start with `https://buy.stripe.com/`, notice dates valid and `to ≥ from ≥ todayKey - 0`, availability places integer ≥ 0); text fields write only `[lang]` inside the language object.
- `applyChanges(site: any, changes: Change[]): any` (pure, deep copy).
- `splitFast(changes: Change[]): { fast: Change[]; slow: Change[] }` (by the section of the path's first key: `notice`, `hours`, `availability`).
- `translatablePaths(changes: Change[], lang: string): string[]` — paths ending in `.<lang>` (texts), never hours/prices/phones.
- Uses the `content_changes` table created in Task 8.

- [ ] **Step 1: Tests** — `quartz cannot edit offer` (`buildChangeset(site,'offer',…,'quartz')` → error); `opale edits a price` (one change at `offer.groups.0.items.1.price`); `hours change has before and after`; `HTML is refused`; `link must be https`; `non-Stripe buy_url refused`; `notice ending before it starts refused`; `notice ending yesterday refused`; `61st gallery image refused`; `splitFast separates hours from hero text`; `translatablePaths keeps hero.title.fr, drops hours.mon and offer…price`; `applyChanges does not mutate the input`.
- [ ] **Step 2:** FAIL. **Step 3:** implement. **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(editeur): regles de modification par formule`.

### Task 11: Validate, publish, cancel (server side)

**Files:** Create `src/lib/contentFlow.ts`. Test: create `tests/contentFlow.test.ts` (pure parts).

**Interfaces — Consumes:** Tasks 6, 8, 10. **Produces:**
- `submitChanges(env, project, section, values, lang): Promise<{ ok: true; published: boolean; pending: boolean } | { ok: false; errors | conflict }>` — loads content, `buildChangeset`, `splitFast`; fast part → `approveChange(…, 'auto')` at once; slow part → merged into the client's open `en_attente` changeset if any (re-based on the current version), else a new one + event + admin notification. The form posts the `version` it was read from; `isStale` → `conflict` (flash "Votre contenu a changé entre-temps : rechargez la page"), nothing saved.
- `approveChange(env, changeId, by: 'auto' | 'studio', edited?: Change[]): Promise<{ publicationId: string }>` — applies on the current content, translates `translatablePaths` (`aiTranslator` or `devTranslator` in dev; `failed` → task "Traduction à refaire" kind `modification`), `saveContent` (+1), `createPublication(…, 'publish')`, status `validee`.
- `refuseChange(env, changeId, reason: string)` — reason required, email + event to the client.
- `revertChange(env, changeId)` — for a fast change already online: applies the `before` values as a new studio changeset and publishes; status `annulee`.
- Pure helper tested: `mergePending(open: Change[], incoming: Change[]): Change[]` (same path → keep the original `before`, newest `after`).

- [ ] **Step 1: Tests** for `mergePending` (same path twice keeps first `before`, last `after`; different paths concatenated) and for the pure rule `isStale(baseVersion: number, currentVersion: number): boolean` (`baseVersion !== currentVersion`).
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5:** Commit `feat(editeur): validation, publication et annulation des modifications`.

### Task 12: GitHub Actions publication and the `ci` command

**Files:** Modify `scripts/client-site.mjs`. Create `.github/workflows/publish-site.yml`, `scripts/offline-page.mjs`.

**Interfaces — Consumes:** Tasks 6, 7, 8. **Produces:**
- `npm run site -- ci <publicationId>`: `GET` the publication → `POST` `en_cours` (with `run_url` from `GITHUB_SERVER_URL/GITHUB_REPOSITORY/actions/runs/GITHUB_RUN_ID` when set) → `pull` → mode `publish`: `build` (runs `check --strict`) / mode `offline`: `offline-page.mjs` writes `dist/index.html` + `404.html` (brand name, accent colour, "Site momentanément indisponible", no script) → deploy (when `CLOUDFLARE_API_TOKEN` is set: `wrangler pages project create ocs-<slug> --production-branch main` ignoring "already exists", then `pages deploy`; else print "déploiement sauté (pas de jeton Cloudflare)") → zip `dist` with `tar -a -cf` (Windows) / `zip -r` (Linux) and `PUT` it as export (publish mode only) → `POST` `en_ligne`, or `echec` with the last 40 lines of output on any error.
- `npm run site -- publish` (no argument): runs `ci` for every publication in status `local` (the PC fallback).
- Workflow: `on: repository_dispatch: types: [publish-site]` and `schedule: - cron: '15 3 * * *'`; job: checkout, `actions/setup-node` (Node 26, npm cache), `npm ci`, then for dispatch `npm run site -- ci ${{ github.event.client_payload.publication }}`, for schedule `curl -X POST …/api/agent/publications/due` then `ci` for each id; env `OCS_STUDIO`, `AGENT_TOKEN: ${{ secrets.OCS_PUBLISH_TOKEN }}`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`; `concurrency: publish-${{ github.event.client_payload.publication || 'daily' }}`.

- [ ] **Step 1:** Implement.
- [ ] **Step 2:** Dev check end to end on the PC: a validated change (Task 13 not needed: call `approveChange` through a temporary admin request or use Task 13 if done) leaves a `local` publication; `npm run site -- publish` builds, skips deploy, uploads the export, marks `en_ligne`; with `--mode offline` the dist contains the offline page only.
- [ ] **Step 3:** `actionlint` is not installed: check the YAML by reading it once more against the GitHub docs (context7) for `repository_dispatch` payload and `schedule`.
- [ ] **Step 4:** Commit `feat(publication): GitHub Actions publie les sites clients`.

### Task 13: Client editor page

**Files:** Create `src/pages/dashboard/contenu.astro`, `src/pages/api/client/contenu.ts`, `src/pages/api/client/photo.ts`. Modify the client menu in `src/layouts/Console.astro` (entry "Modifier mon contenu" with icon `PencilLine`), `src/pages/api/client/action.ts` (`BACK` accepts `/dashboard/contenu`).

**Interfaces — Consumes:** Tasks 10, 11, 6.

- [ ] **Step 1:** Page: visible when status `livre`; locked card with "Activer mon abonnement" when the subscription is not active; else one collapsible section per `sectionsFor(plan)` (keyboard accessible `<details>`), each a `<form method="POST" action="/api/client/contenu">` pre-filled by `readSection`, with "Enregistrer" (fast sections: "Mettre en ligne", note "en ligne en quelques minutes") or "Envoyer au studio" (others, note "nous validons sous 48 h ouvrables"); repeatable rows (prices, news, FAQ, products, availability) with add / remove / move up buttons that work without JS through `intent` submit buttons, and a small progressive script for instant add/remove; a line "Les autres langues sont traduites automatiquement".
- [ ] **Step 2:** Photos: upload through `/api/client/photo` (existing `saveUpload` checks, then copy to `photoKey`, name `slugify(original)-<4 random>.ext`), then pick it in the photos section.
- [ ] **Step 3:** "Vos modifications": list of the client's `content_changes` with status badge (Envoyée, Validée, En ligne, Refusée + motif, Annulée) and date.
- [ ] **Step 4:** `npm run build`; browser as a delivered Opale test client: change hours → "En ligne" after `npm run site -- publish`; change a price → "Envoyée"; as Quartz: only notice, hours, contact sections; post a forged `section=offer` with curl → error flash; mobile 375 px without horizontal scroll.
- [ ] **Step 5:** Commit `feat(espace-client): modifier mon contenu`.

### Task 14: Admin validation box

**Files:** Create `src/pages/admin/modifications.astro`, `src/pages/api/admin/modifications.ts`. Modify the admin menu in `src/layouts/Console.astro` (entry "Modifications" with pending counter), `src/pages/admin/index.astro` (pending count tile), `src/pages/admin/clients/[id].astro` (content version, last publication with status and run link, buttons "Mettre hors ligne" / "Remettre en ligne").

**Interfaces — Consumes:** Task 11 (`approveChange`, `refuseChange`, `revertChange`), Task 8 (`createPublication`).

- [ ] **Step 1:** List: pending first (oldest first, client, plan, section labels), then "Publié directement" (fast, last 30 days) with "Annuler", then failed publications with their error.
- [ ] **Step 2:** Detail dialog: per change, label, before / after side by side (texts, photos as thumbnails from R2), editable "after" fields for "Corriger puis publier"; buttons Valider et publier, Corriger puis publier, Refuser (reason required).
- [ ] **Step 3:** Each pending changeset is also a `tasks` row kind `publication` (label "Modification du contenu"), closed when decided, so Production and agents see it; add `publication` to `AGENT_KINDS`/labels if the agents page lists kinds.
- [ ] **Step 4:** `npm run build`; browser: validate the pending price change → publication `local` → `npm run site -- publish` → client sees "En ligne"; refuse one with a reason → client sees it; cancel a fast hours change → previous hours republished.
- [ ] **Step 5:** Commit `feat(admin): boite de validation des modifications`.

### Task 15: Requests, plan change, end of subscription

**Files:** Modify `src/pages/dashboard/demandes.astro`, `src/pages/admin/demandes.astro`, `src/pages/api/admin/task.ts`, `src/pages/dashboard/factures.astro`, `src/pages/api/client/action.ts`, `src/lib/workflow.ts` (`paymentPaid` for kind `upgrade`, `expireSubscriptions` → offline publication), `src/lib/db.ts` (`ALTER TABLE tasks ADD COLUMN scope TEXT`). Create `src/pages/api/client/export.ts`. Test: `tests/requests.test.ts`.

**Interfaces — Produces:** `pagesUsedThisQuarter(tasks: { kind: string; scope?: string | null; created_at: number; title: string }[], nowMs: number): number` (tasks marked `scope = 'nouvelle_page'` in the Brussels calendar quarter); `quarterKey(ms: number): string` (`2026-T4`).

- [ ] **Step 1: Tests** — `quarterKey` at 31 Dec 23:30 UTC is `2027-T1` in Brussels; two `nouvelle_page` tasks in Q4 and one in Q3 → 2 for a Q4 date.
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 3b (pages):**
  - Client Demandes: header from `SUBSCRIPTIONS[plan].studio`, "une demande à la fois, sous 48 h ouvrables", link to "Modifier mon contenu"; Diamant counter "Nouvelle page incluse ce trimestre : n / 1"; a request marked out of scope shows "Cette demande relève de la formule <X>" + "Changer de formule", or "Sur devis".
  - Admin Demandes: per request, buttons "Nouvelle page" (sets `scope = nouvelle_page`, warns when the quota is used) and "Hors formule" (sets `scope = hors_formule`, message to the client).
  - Client Factures: "Changer de formule" lists higher plans with `upgradeQuote` and the new subscription price; confirm → payment kind `upgrade` → checkout; `paymentPaid` for `upgrade`: `plan`, `monthly_price`, `updateSubscriptionPrice`, task "Passage en <Formule>", event.
  - After cancellation (`resiliation_prevue`, `resilie` and up to 90 days after `sub_ended_at`): "Télécharger mon site" (`/api/client/export` streams the latest export zip of the client's own project) and "Demander le transfert de mon domaine" (`clientRequest`).
  - `expireSubscriptions`: when a subscription becomes `resilie`, `createPublication(…, 'offline')`. Admin client file shows "Impayé depuis N jours" from 14 days of `impaye`.
- [ ] **Step 5:** `npm run build`; browser: upgrade Opale → Diamant in dev (simulated payment) changes plan and subscription; export download works after cancellation; admin marks a request "Hors formule" and the client sees the upgrade button.
- [ ] **Step 6:** Commit `feat(abonnement): demandes cadrees, changement de formule, fin d'abonnement`.

### Task 16: Docs and full verification

**Files:** Modify `docs/fabrication-sites.md` (hosting on the studio's Cloudflare account, `push`/`pull`/`publish`/`ci`, GitHub secrets), `docs/agents-api.md`, `docs/espaces.md`, `README.md` (secrets list).

- [ ] **Step 1:** Docs, including the founder's one-time setup (spec §14).
- [ ] **Step 2:** `npm test` all pass; `npm run build` OK; `npm run site -- demos` OK (Quartz demo still 0 script).
- [ ] **Step 3:** Browser pass on desktop and 375 px: home Offres, `/commander`, client Factures, client Contenu (Quartz, Opale, Diamant test clients), admin Modifications, admin client file. No console error.
- [ ] **Step 4:** Commit `docs: abonnements, editeur et publication des sites clients`.
