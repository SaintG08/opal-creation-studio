# BRIEF · Opal Creation Studio, page d'accueil (niveau Diamant)

## Round 2 (2026-11-28), user feedback, verbatim

> « le site est trop vide, fait quelque chose vraiment deluxe avec beaucoup de couleurs, des animations
> 3d avec des cristaux et tout ça, je trouve aussi qu'au niveau des textes c'est très vide »

What changes (this overrides "lumineux premium" below; the aesthetic family moves to **maximalist opal**):
- **Colour:** every section on its own opal ground (lavender, pink, butter, sky, mint), a moving
  aurora behind everything, coloured cards per pack, pastel highlights on key words.
- **3D everywhere:** a fixed field of iridescent double-terminated crystals behind the whole page,
  the camera travels down through it with the scroll and it leans with the pointer; the geode stays
  in the hero.
- **Text density:** new sections (what the site can do, a detailed comparison of the three packs,
  the five steps with their real timings, the six languages, the demos) and longer copy everywhere.
  Still no invented figures or testimonials.
- Kept: the grammar, the trade picker and the build peak, the tracker nav.

Interviewed in part (4 answers given in a question dialog, 2026-11-28). The other topics are
**authored decisions**, marked as such: the user asked for "mes pages deluxe en niveau diamant"
and answered the four forks below; nothing in this file is a quotation the user did not give.

The page lives inside the existing Astro site: `src/pages/index.astro` (served at `/`).
The engine is copied to `public/sc/` and loaded on the home page only.

## The eight topics

1. **Vibe.** User's choice: « Lumineux premium » (clair, pierre et nacre du logo, reflets d'opale,
   beaucoup d'air, rassurant pour des petits commerces). Authored references: a jeweller's
   window in daylight; the inside of a geode; a well-kept architect's site model.
2. **Journey (authored, follows the client's real process).** Promise · "you don't have the time or
   the agency budget" · you tell us your trade · your site builds itself · choose your level ·
   it goes online and we look after it · questions · online.
3. **Energy curve (authored).** Calm open, quieter still before the peak, loudest at the build,
   steady through the prices, calm and sure at the end.
4. **Feeling and the one moment.** User's choice: « Son site se construit ». See curve and peak.
5. **What no other site does (authored).** The visitor picks their trade and watches *that* site
   assemble under their scroll, then the choice follows them into the order form.
6. **Distance from premium-minimal.** User's choice: lumineux premium. Light ground, opal
   iridescence only inside the 3D stone and as a hairline, ink #2B2F45, no AI gradients.
7. **One world or scenes.** User's choice: « Scènes distinctes ».
8. **Assets.** User's choice: « Mes réalisations + 3D maison ». Real photos and texts from the three
   demo sites (Maison Lumen, Atelier Nacre, Chêne Clair), the logo, and a three.js opal geode
   written in code. No generated imagery, no kie.ai spend.

## Journey and feeling curve (written before the acts)

```
1  Curiosity     a cut opal turns in the light, the promise sits between the stone and the empty browser
2  Recognition   three plain lines: no time, no agency budget, templates that look like everyone else
3  Ease          one question, "what is your trade?", three real answers to tap
4  Awe (PEAK)    the blank browser builds YOUR site: plan, words, photos, colours, 6 languages, address, online
5  Confidence    three levels laid out like steps, one price each, paid once
6  Relief        the monthly option: a list of worries that get ticked off one by one
7  Clarity       questions answered, short
8  Resolve       the browser returns, small and finished, "En ligne", one button
```

**The peak.** Act 4. Visitor's sentence: *« j'ai choisi "coiffure" et en descendant j'ai vu mon
site se monter tout seul, jusqu'à l'adresse et le "En ligne" en vert »*.
It gets the largest span on the page, the only real photography above the fold of the act, and
the quiet act 3 in front of it.

**Tell-someone sentence.** *It's the site where you pick your trade and watch your own website
get built while you scroll, right up to it going online.*

**Authored silence.** None. Act 3 is quiet (one question, three answers) but never empty.

## Grammar (new, named): "Le chantier" (process walk)

- **What a section is:** a real stage of buying a site here, in the order the client lives it.
- **Nav:** the client tracker itself (Commande · Maquette · Révisions · En ligne), the same four
  steps the client will see in `/dashboard`. It advances with scroll and each step jumps.
- **Hero:** layered stone + empty browser + loose "materials" (a photo, a colour, a letter).
- **Close:** arrival at "En ligne": the finished browser, address lit, one CTA inside it.
- **Bans:** `scrub`/video, `spotlight`, `magnet`, `kinetic` chars, counters (no verified figures),
  full-bleed photography, centred copy in more than one act, section numbers.

## Score

| Act | Beat | Device | Why |
|---|---|---|---|
| 1 | Curiosity | `parallax` planes + 3D pointer | Depth from stone / copy / browser / materials moving at different rates |
| 2 | Recognition | `pin` (1.5) crossfading lines | Held frame, three plain sentences, quiet |
| 3 | Ease | `flow` + `in` | An ordinary section with one real choice in it |
| 4 | Awe | `pin` (4.2) + bespoke `--sc-p` build | The signature move. Largest span |
| 5 | Confidence | `reveal` up per level | Each level arrives as a change of state |
| 6 | Relief | `pin` (1.9) cues ticking a list | The worries get handled one by one |
| 7 | Clarity | `flow` + `in` | Administrative, compressed |
| 8 | Resolve | `pin` (1.3) close, one-value cues | Holds, never fades |

Families: parallax, pin, flow, reveal (+ bespoke). No family twice in a row.
Length about 12.5 viewport-heights over 8 acts.

## Signature move

**"Votre site se construit"**: a real HTML website inside a browser frame, assembled by scroll in
six stages (plan lines draw, words land, photos drop in from the hero's loose materials, the
colours and type switch on, the language toggles through the six languages, the address bar
types the domain and the status turns to "En ligne"). The trade chosen in act 3 decides which
site is built, and is carried into `/commander?metier=…`.

## Verification (2026-11-28, production build on the local Cloudflare preview)

- `shoot.mjs` desktop 1440×900, phone 390×844, reduced motion: 47 frames each, **no dead scroll**,
  **all cues clear 4.5:1** at their worst frame. Sheets in `lab/shots`, `lab/mobile`, `lab/reduced`.
- Fixed after the first runs: engine CSS overrode the site's button colours (now imported into
  Tailwind's base layer); trade buttons and FAQ never appeared (missing `data-sc-in` on the stagger
  parents); 3D stone too pale and hidden by the browser; phone hero art-directed separately;
  close copy now greets and holds.
- Feel check (cold, one word per act): curiosity · recognition · ease · delight (biggest change on
  the sheet, most scroll) · confidence · relief · clarity · resolve. Matches the intended curve.
- Not verified: a real phone (iOS decoder, touch scrolling, Low Power Mode), a real deployment.
