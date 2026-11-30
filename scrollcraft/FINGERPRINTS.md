# Fingerprints

Every site you build with **scroll-craft** gets one row here, appended after it
ships. The registry exists so your next build can prove it is a different page
rather than a re-skin of one you already made.

This file is **yours**. It starts empty on purpose: the gate is about not
repeating *yourself*, so it has nothing to say until you have built something.

The rules and the gate live in the skill's
`references/uniqueness.md`. Short version:

**A new build must differ from EVERY row below on at least 4 of the 6
dimensions.** Four against each row individually, not four on average across the
table. If a planned build fails, change the plan. Never edit a row to make room
for it.

The six dimensions are: **grammar**, **nav treatment**, **hero device**,
**act-sequence shape**, **close pattern**, **signature move**.

Dimension 6 is free, because a signature move is unique by definition. So the
gate really asks for three more out of the remaining five, and a build that
changes only grammar and world will fail it.

---

## The registry

| Build | Grammar | Nav treatment | Hero device | Act-sequence shape | Close pattern | Signature move | World | Port |
|---|---|---|---|---|---|---|---|---|
| opal-home (2026-11-28) | "Le chantier" (process walk, new): sections are the real stages of buying a site | Fixed bar whose centre is the client's own 4-step tracker (métier · maquette · prix · en ligne), filling with scroll, each step jumps | Natural-flow layered hero: three.js opal geode (far, recedes) / copy / empty browser (mid) / loose materials: photo, "Aa", swatch (front) | parallax › pin(1.6) › flow › pin(4.4, peak) › reveal › pin(2) › flow › pin(1.3); 8 acts, ~13.3 vh | The finished browser of the chosen trade, address lit, "En ligne", greet-and-hold copy + one button beside it | Pick a trade, then a real HTML site assembles in a browser under the scroll (plan lines, words, photos, colours, 6 languages, typed address, "En ligne"); the trade follows into /commander | Light stone #F3F4F7, ink #2B2F45, opal iridescence only in the 3D stone and 1px lines; Geist | Astro `/` (preview 4322) |
| opal-home round 2 (2026-11-28, supersedes the row above on the same URL) | Same "Le chantier" | Same tracker bar | Same layered geode hero, plus chips and a trades ribbon | parallax › pin(1.6) › flow › pin(4.4, peak) › flow (bento) › reveal + table › pan(3.6, five steps) › pin(2) › flow (languages) › flow (demos, tilt) › flow (FAQ) › pin(1.3); 12 acts, ~20 vh | Same | Same build, plus a fixed three.js field of iridescent double-terminated crystals the camera travels down through with the page scroll | Maximalist opal: a pastel ground per section, drifting aurora, coloured cards, marker highlights; Geist | Astro `/` |
| opal-rue (2026-11-30, remplace les deux lignes opal-home sur la même URL) | Monde continu (une seule scène fixe, un espaceur, fenêtres de texte) en 3D temps réel three.js au lieu de vidéos | Carte de la rue : une ligne de rue, un point sodium qui avance, 7 arrêts cliquables (menu sur téléphone) | Plan d'établissement oblique le long d'une rue bruxelloise la nuit, pignons à gradins, pavés mouillés en miroir, texte en bas à gauche | 1 monde, 7 arrêts, 11,8 vh de piste ; pic de 1,55 vh (poussée dans la vitrine) | Grue : la caméra s'élève et regarde la rue derrière elle, le nom du visiteur en rose néon dans le titre, bouton sodium | Le nom tapé s'allume en néon (enseigne et enseigne drapeau) puis devient le titre du site qui se construit dans la vitrine, et part prérempli vers /commander | Nuit bleu encre, sodium ambre, néons pastel opale ; Cormorant Garamond + Geist ; 0 € (photos des démos, tout le reste en canvas) | Astro `/` |

---

## What is taken

Add a bullet here whenever a build claims something a later build should avoid
reusing: a grammar, a nav treatment, a close pattern, a signature move, an
act-count-and-length band. The shared columns are what the next build inherits
as a constraint, so writing them down is the whole point.

- **Grammar "Le chantier"** (the page walks the real purchase process) and **nav = the client tracker**.
- **Signature: a site that builds itself in a browser frame under the scroll**, driven by a visitor choice.
- **Hero: 3D brand mark behind an empty browser with loose materials in front.**
- **Shape band: 8 acts around 13.3 vh with the peak a 4.4 pin in act 4.**

---

## Appending a row

After shipping, add one line to the table and one bullet to **What is taken** if
the build claimed something new. Fill every column. Say what the build shares
with existing rows.

Rows are append-only. A build that has been superseded stays in the table,
because the space it occupies is still occupied.

---

## Worked example

The skill's author kept a registry of twelve builds across eight page grammars.
If you want to see what a filled-in table looks like, and which shapes tend to
collide, read `EXAMPLES.md` in the scroll-craft repository. Treat it as
illustration only: those rows are somebody else's builds and they do **not**
constrain yours.
