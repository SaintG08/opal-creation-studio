// Interactive demo of the home page: pick a trade, see a real site made with our themes,
// scrolling by itself inside a browser frame. React island (framer-motion, lucide-react).
import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Coffee, Scissors, Hammer, Lock, Languages, Gauge } from 'lucide-react';

const DEMOS = [
  { id: 'cafe', label: 'Café', icon: Coffee, url: 'maison-lumen.be', img: '/img/realisations/cafe-full.webp', h: 2157, href: '/demos/cafe', pack: 'Quartz', tint: 'bg-butter-soft text-butter-ink border-butter' },
  { id: 'coiffure', label: 'Coiffure', icon: Scissors, url: 'atelier-nacre.be', img: '/img/realisations/coiffure-full.webp', h: 2196, href: '/demos/coiffure', pack: 'Opale', tint: 'bg-pink-soft text-pink-ink border-pink' },
  { id: 'artisan', label: 'Menuiserie', icon: Hammer, url: 'chene-clair.be', img: '/img/realisations/artisan-full.webp', h: 2427, href: '/demos/artisan', pack: 'Diamant', tint: 'bg-sky-soft text-sky-ink border-sky' },
] as const;

export default function HeroDemo() {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const reduce = useReducedMotion();
  const d = DEMOS[i];
  // the frame shows 640 px wide captures; the visible window is 640 × 460 (ratio kept by CSS).
  // translateY in % is relative to the image's own height: scroll until its bottom meets the frame's bottom
  const travel = ((d.h - 460) / d.h) * 100;

  // next trade every 7 s, unless the visitor is interacting
  useEffect(() => {
    if (paused || reduce) return;
    const t = setTimeout(() => setI((n) => (n + 1) % DEMOS.length), 7000);
    return () => clearTimeout(t);
  }, [i, paused, reduce]);

  return (
    <div className="relative" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div className="mb-4 flex flex-wrap items-center gap-2" role="tablist" aria-label="Exemples de sites par métier">
        {DEMOS.map((x, n) => {
          const Icon = x.icon;
          return (
            <button key={x.id} role="tab" aria-selected={n === i} onClick={() => { setI(n); setPaused(true); }}
              className={`relative inline-flex h-9 items-center gap-2 rounded-full border px-3.5 text-[13.5px] font-medium transition-colors ${n === i ? 'border-ink bg-ink text-white' : 'border-line bg-white text-ink-2 hover:border-stone'}`}>
              <Icon className="size-4" aria-hidden="true" />{x.label}
            </button>
          );
        })}
      </div>

      <div className="overflow-hidden rounded-2xl border border-line bg-white" style={{ boxShadow: 'var(--shadow-float)' }}>
        <div className="flex h-10 items-center gap-3 border-b border-line bg-paper px-3.5">
          <span className="flex gap-1.5" aria-hidden="true"><i className="size-2.5 rounded-full bg-stone" /><i className="size-2.5 rounded-full bg-stone" /><i className="size-2.5 rounded-full bg-stone" /></span>
          <span className="flex h-6 flex-1 items-center gap-1.5 rounded-md border border-line bg-white px-2.5 text-[12px] text-muted">
            <Lock className="size-3" aria-hidden="true" />{d.url}
          </span>
        </div>
        <div className="relative aspect-[640/460] overflow-hidden bg-paper">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.a key={d.id} href={d.href} className="absolute inset-0 block" aria-label={`Ouvrir la démo ${d.label}`}
              initial={{ opacity: 0, scale: 1.02 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.45, ease: [0.2, 0.7, 0.2, 1] }}>
              <motion.img src={d.img} alt={`Site de démonstration : ${d.label}`} width={640} height={d.h} className="w-full"
                initial={{ y: '0%' }} animate={{ y: reduce ? '0%' : `-${travel}%` }}
                transition={{ duration: 6.5, ease: [0.45, 0, 0.25, 1], delay: 0.6 }} />
            </motion.a>
          </AnimatePresence>
        </div>
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={d.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.25 }}
          className="absolute -bottom-5 left-5 flex items-center gap-2 rounded-xl border border-line bg-white px-3 py-2 text-[12.5px]" style={{ boxShadow: 'var(--shadow-card)' }}>
          <span className={`rounded-md border px-1.5 py-0.5 font-medium ${d.tint}`}>{d.pack}</span>
          <span className="flex items-center gap-1 text-muted"><Languages className="size-3.5" aria-hidden="true" />6 langues</span>
          <span className="flex items-center gap-1 text-muted"><Gauge className="size-3.5" aria-hidden="true" />léger et rapide</span>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
