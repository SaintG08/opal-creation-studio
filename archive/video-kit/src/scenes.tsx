// The scenes of a client video. Every scene works in 9:16, 1:1 and 16:9 and keeps its text
// away from the edges where Reels / TikTok put their buttons (top 10 %, bottom 18 %).
import { AbsoluteFill, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { BODY_FAMILY, Facets, LightSweep, Marker, Photo, Words, ease, fadeIn, headStyle, isTall, useEnter, usePulse, useUnit } from './parts';
import type { VideoProps } from './types';

type P = { v: VideoProps; len: number };
const safe = (tall: boolean) => ({ paddingTop: tall ? '12%' : '7%', paddingBottom: tall ? '20%' : '8%', paddingLeft: '8%', paddingRight: '8%' });
const body = (size: number, color: string, weight = 500) => ({ fontFamily: BODY_FAMILY, fontSize: size, fontWeight: weight, color, margin: 0, lineHeight: 1.35, textWrap: 'balance' as any });

// ---------- opening: the brand ----------
export function Intro({ v, len }: P) {
  const u = useUnit();
  const frame = useCurrentFrame();
  const s = useEnter(2);
  const line = interpolate(frame, [6, 26], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: ease });
  return (
    <AbsoluteFill style={{ background: v.look.dark, alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
      {v.level === 'diamant' && <Facets color={v.look.accent2} count={10} />}
      <div style={{ transform: `scale(${0.9 + s * 0.1})`, opacity: s }}>
        <h1 style={{ ...headStyle(v.look, u * 11), color: v.look.darkInk }}>{v.brand.name}</h1>
        <div style={{ height: u * 0.6, width: `${line * 60}%`, margin: `${u * 3}px auto`, background: v.look.accent2 }} />
        {v.brand.tagline && <p style={{ ...body(u * 3.6, v.look.darkInk, 600), letterSpacing: '0.2em', textTransform: 'uppercase', opacity: fadeIn(frame, 14) }}>{v.brand.tagline}</p>}
      </div>
      {v.level === 'diamant' && <LightSweep delay={8} duration={len - 10} />}
    </AbsoluteFill>
  );
}

// ---------- big photo with the headline ----------
export function PhotoTitle({ v, len, photo, withSub = false }: P & { photo?: string; withSub?: boolean }) {
  const u = useUnit();
  const tall = isTall();
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill>
      <Photo src={photo} from="right" />
      <AbsoluteFill style={{ background: `linear-gradient(180deg, rgba(0,0,0,0.05) 25%, rgba(0,0,0,0.72) 85%)` }} />
      {v.level === 'diamant' && <LightSweep delay={10} duration={45} color="rgba(255,255,255,0.22)" />}
      <AbsoluteFill style={{ ...safe(tall), justifyContent: 'flex-end' }}>
        {v.text.kicker && (v.level === 'quartz' ? (
          <span style={{ alignSelf: 'flex-start', ...body(u * 3.2, v.look.accentInk, 700), background: v.look.accent, padding: `${u * 1}px ${u * 2.6}px`, borderRadius: u * 0.8, letterSpacing: '0.12em', textTransform: 'uppercase', marginBottom: u * 3, opacity: fadeIn(frame, 4), transform: `translateY(${(1 - fadeIn(frame, 4)) * 20}px)` }}>
            {v.text.kicker}
          </span>
        ) : (
          <Marker color={v.look.accent} delay={4} style={{ alignSelf: 'flex-start', ...body(u * 3.2, v.look.accentInk, 700), padding: `${u * 1}px ${u * 2.6}px`, borderRadius: u * 0.8, letterSpacing: '0.12em', textTransform: 'uppercase', marginBottom: u * 3 }}>
            {v.text.kicker}
          </Marker>
        ))}
        <Words text={v.text.headline} level={v.level} delay={8} style={{ ...headStyle(v.look, u * (tall ? 9 : 7.5)), color: '#fff', textShadow: '0 4px 30px rgba(0,0,0,0.35)' }} />
        {withSub && v.text.sub && <Words text={v.text.sub} level={v.level === 'diamant' ? 'opale' : v.level} delay={24} stagger={2} style={{ ...body(u * 3.8, 'rgba(255,255,255,0.92)'), marginTop: u * 3 }} />}
      </AbsoluteFill>
    </AbsoluteFill>
  );
}

// ---------- photo + text panel ----------
export function Detail({ v, photo }: P & { photo?: string }) {
  const u = useUnit();
  const tall = isTall();
  const s = useEnter(4);
  return (
    <AbsoluteFill style={{ background: v.look.bg, flexDirection: tall ? 'column' : 'row' }}>
      <div style={{ position: 'relative', flex: tall ? '0 0 58%' : '0 0 52%', overflow: 'hidden' }}><Photo src={photo} from="left" /></div>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: tall ? '6% 8% 20%' : '6%' }}>
        <div style={{ width: u * 12, height: u * 0.7, background: v.look.accent, marginBottom: u * 3, transform: `scaleX(${s})`, transformOrigin: 'left' }} />
        <Words text={v.text.sub || v.text.headline} level={v.level} delay={6} style={{ ...headStyle(v.look, u * (tall ? 6.6 : 5.6)), color: v.look.ink }} />
      </div>
    </AbsoluteFill>
  );
}

// ---------- the offer: price, old price struck through, deadline ----------
export function Price({ v, photo }: P & { photo?: string }) {
  const u = useUnit();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = spring({ frame: frame - 14, fps, config: { damping: v.level === 'quartz' ? 30 : 10, mass: 0.8 } });
  const strike = interpolate(frame, [6, 18], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: ease });
  const tall = isTall();
  const circle = u * (tall ? 46 : 30);
  return (
    <AbsoluteFill style={{ background: v.look.accent, alignItems: 'center', justifyContent: 'center', textAlign: 'center', ...safe(tall) }}>
      {v.level === 'diamant' && <Facets color={v.look.accent2} count={8} seed={7} />}
      {photo && (
        <div style={{ flex: 'none', width: circle, height: circle, borderRadius: '50%', overflow: 'hidden', border: `${u * 1}px solid ${v.look.accentInk}`, marginBottom: u * (tall ? 5 : 3), opacity: fadeIn(frame, 0, 10), transform: `scale(${0.85 + fadeIn(frame, 0, 14) * 0.15})`, position: 'relative' }}>
          <Photo src={photo} zoom={0.06} />
        </div>
      )}
      {v.text.oldPrice && (
        <p style={{ ...body(u * 6, v.look.accentInk, 600), opacity: 0.75, position: 'relative', display: 'inline-block' }}>
          {v.text.oldPrice}
          <span style={{ position: 'absolute', left: '-6%', right: '-6%', top: '52%', height: u * 0.7, background: v.look.accentInk, transform: `scaleX(${strike}) rotate(-8deg)`, transformOrigin: 'left' }} />
        </p>
      )}
      {v.text.price && <p style={{ ...headStyle(v.look, u * (tall ? 20 : 16)), lineHeight: 1.1, paddingBottom: u * 1.5, color: v.look.accentInk, transform: `scale(${0.4 + pop * 0.6})`, opacity: Math.min(1, pop * 1.5) }}>{v.text.price}</p>}
      <Words text={v.text.headline} level={v.level} delay={26} style={{ ...body(u * (tall ? 4.4 : 3.8), v.look.accentInk, 600), marginTop: u * 1.5, maxWidth: '90%' }} />
      {v.text.until && (
        <span style={{ ...body(u * 3.4, v.look.accent, 700), marginTop: u * 4, background: v.look.accentInk, padding: `${u * 1.2}px ${u * 3}px`, borderRadius: 999, opacity: fadeIn(frame, 36), textTransform: 'uppercase', letterSpacing: '0.08em' }}>{v.text.until}</span>
      )}
      {v.level === 'diamant' && <LightSweep delay={16} duration={36} />}
    </AbsoluteFill>
  );
}

// ---------- before / after, revealed by a sliding line ----------
export function BeforeAfter({ v, len }: P) {
  const u = useUnit();
  const frame = useCurrentFrame();
  const p = interpolate(frame, [len * 0.2, len * 0.62], [100, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: ease });
  const label = (text: string, side: 'left' | 'right', o: number) => (
    <span style={{ position: 'absolute', top: isTall() ? '13%' : '7%', [side]: '6%', ...body(u * 3.4, '#fff', 700), background: 'rgba(0,0,0,0.55)', padding: `${u * 1}px ${u * 2.4}px`, borderRadius: u * 0.8, letterSpacing: '0.12em', textTransform: 'uppercase', opacity: o }}>{text}</span>
  );
  return (
    <AbsoluteFill>
      <Photo src={v.afterPhoto} zoom={0.05} />
      <AbsoluteFill style={{ clipPath: `inset(0 ${100 - p}% 0 0)` }}><Photo src={v.beforePhoto} zoom={0.05} /></AbsoluteFill>
      <div style={{ position: 'absolute', top: 0, bottom: 0, left: `${p}%`, width: u * 0.8, background: '#fff', boxShadow: '0 0 30px rgba(0,0,0,0.4)', transform: 'translateX(-50%)' }} />
      {label(v.text.before || 'Avant', 'left', p > 8 ? 1 : 0)}
      {label(v.text.after || 'Après', 'right', p < 92 ? 1 : 0)}
      {v.level === 'diamant' && frame > len * 0.62 && <LightSweep delay={len * 0.62} duration={30} />}
    </AbsoluteFill>
  );
}

// ---------- announcement: title, lines, date ----------
export function Announce({ v }: P) {
  const u = useUnit();
  const frame = useCurrentFrame();
  const tall = isTall();
  return (
    <AbsoluteFill style={{ background: v.look.bg, ...safe(tall), justifyContent: 'center' }}>
      {v.level === 'diamant' && <Facets color={v.look.accent} count={7} seed={11} />}
      {v.text.kicker && <p style={{ ...body(u * 3.4, v.look.accent, 700), letterSpacing: '0.16em', textTransform: 'uppercase', marginBottom: u * 2, opacity: fadeIn(frame, 0) }}>{v.text.kicker}</p>}
      <Words text={v.text.headline} level={v.level} delay={4} style={{ ...headStyle(v.look, u * (tall ? 9.5 : 7)), color: v.look.ink }} />
      <div style={{ marginTop: u * 5, display: 'grid', gap: u * 2.4 }}>
        {(v.text.lines || []).map((l, i) => {
          const o = fadeIn(frame, 22 + i * 9, 12);
          return (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: u * 2.4, opacity: o, transform: `translateX(${(1 - o) * -30}px)` }}>
              <span style={{ width: u * 2, height: u * 2, borderRadius: v.look.font === 'archivo' ? 0 : '50%', background: v.look.accent, flex: 'none' }} />
              <span style={{ ...body(u * 4.2, v.look.ink, 600) }}>{l}</span>
            </div>
          );
        })}
      </div>
      {v.text.until && <p style={{ ...body(u * 3.4, v.look.accentInk, 700), alignSelf: 'flex-start', background: v.look.accent, padding: `${u * 1.2}px ${u * 3}px`, borderRadius: 999, marginTop: u * 5, opacity: fadeIn(frame, 30 + (v.text.lines?.length || 0) * 9) }}>{v.text.until}</p>}
    </AbsoluteFill>
  );
}

// ---------- montage: several photos, one caption each ----------
export function Montage({ v, len }: P) {
  const u = useUnit();
  const frame = useCurrentFrame();
  const tall = isTall();
  const pics = v.photos.length ? v.photos : [undefined as unknown as string];
  const each = len / pics.length;
  const i = Math.min(pics.length - 1, Math.floor(frame / each));
  const local = frame - i * each;
  const cut = v.level === 'quartz' ? fadeIn(local, 0, 8) : interpolate(local, [0, 10], [0, 1], { extrapolateRight: 'clamp', easing: ease });
  const caption = v.text.lines?.[i];
  return (
    <AbsoluteFill style={{ background: v.look.dark }}>
      <AbsoluteFill style={{ opacity: cut, transform: v.level === 'quartz' ? undefined : `scale(${1.06 - cut * 0.06})` }}>
        <Photo src={pics[i]} zoom={0.1} from={i % 2 ? 'left' : 'right'} />
      </AbsoluteFill>
      <AbsoluteFill style={{ background: 'linear-gradient(180deg, rgba(0,0,0,0.38) 0%, transparent 22%, transparent 55%, rgba(0,0,0,0.65))' }} />
      {v.level !== 'quartz' && (
        <div style={{ position: 'absolute', top: tall ? '11%' : '6%', left: '8%', right: '8%', display: 'flex', gap: u * 1 }}>
          {pics.map((_, k) => <div key={k} style={{ flex: 1, height: u * 0.5, background: k < i ? '#fff' : k === i ? `linear-gradient(90deg, #fff ${(local / each) * 100}%, rgba(255,255,255,0.35) 0)` : 'rgba(255,255,255,0.35)', borderRadius: 9 }} />)}
        </div>
      )}
      {caption && (
        <AbsoluteFill style={{ ...safe(tall), justifyContent: 'flex-end' }}>
          <p key={i} style={{ ...headStyle(v.look, u * (tall ? 7 : 5.5)), color: '#fff', opacity: fadeIn(local, 4), transform: `translateY(${(1 - fadeIn(local, 4)) * 30}px)` }}>{caption}</p>
        </AbsoluteFill>
      )}
      {v.level === 'diamant' && <LightSweep delay={i * each + 4} duration={26} color="rgba(255,255,255,0.18)" />}
    </AbsoluteFill>
  );
}

// ---------- values: numbered points ----------
export function Values({ v }: P) {
  const u = useUnit();
  const frame = useCurrentFrame();
  const tall = isTall();
  const lines = (v.text.lines || []).slice(0, 4);
  return (
    <AbsoluteFill style={{ background: v.look.dark, ...safe(tall), justifyContent: 'center' }}>
      {v.level === 'diamant' && <Facets color={v.look.accent2} count={8} seed={5} />}
      <div style={{ display: 'grid', gap: u * 4 }}>
        {lines.map((l, i) => {
          const o = fadeIn(frame, 4 + i * 10, 14);
          return (
            <div key={i} style={{ display: 'flex', alignItems: 'baseline', gap: u * 3, opacity: o, transform: `translateY(${(1 - o) * 30}px)` }}>
              <span style={{ ...headStyle(v.look, u * 8), color: v.look.accent2 }}>{String(i + 1).padStart(2, '0')}</span>
              <span style={{ ...headStyle(v.look, u * (tall ? 6.4 : 5)), color: v.look.darkInk }}>{l}</span>
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
}

// ---------- a customer review ----------
export function Quote({ v }: P) {
  const u = useUnit();
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: v.look.bg, ...safe(isTall()), justifyContent: 'center', textAlign: 'center', alignItems: 'center' }}>
      <p style={{ fontSize: u * 6, color: '#d99a1e', letterSpacing: '0.2em', margin: 0, opacity: fadeIn(frame, 0) }}>★★★★★</p>
      <Words text={`« ${v.text.quote || ''} »`} level={v.level} delay={6} stagger={2} style={{ ...headStyle(v.look, u * 6.4), color: v.look.ink, marginTop: u * 3, fontStyle: 'italic' }} />
      {v.text.quoteBy && <p style={{ ...body(u * 3.4, v.look.ink, 600), marginTop: u * 3, opacity: fadeIn(frame, 30) }}>— {v.text.quoteBy}</p>}
    </AbsoluteFill>
  );
}

// ---------- closing card: what to do now ----------
const lum = (hex: string) => {
  const c = hex.replace('#', ''); const n = c.length === 3 ? c.split('').map((x) => x + x).join('') : c;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
/** The button must stand out from the background: the accent if it does, else the second colour, else light. */
function ctaColors(look: VideoProps['look']) {
  const bg = [look.accent, look.accent2, look.darkInk].find((c) => /^#/.test(c) && contrast(c, look.dark) >= 2.2) || look.darkInk;
  const ink = contrast(bg, '#ffffff') >= 4.5 ? '#ffffff' : '#1d1b18';
  return { bg, ink };
}

export function Cta({ v, len }: P) {
  const u = useUnit();
  const frame = useCurrentFrame();
  const s = useEnter(6, 12);
  const pulse = usePulse(v.level === 'quartz' ? undefined : v.bpm || 100, v.level === 'diamant' ? 0.05 : 0.035);
  const btn = ctaColors(v.look);
  return (
    <AbsoluteFill style={{ background: v.look.dark, alignItems: 'center', justifyContent: 'center', textAlign: 'center', ...safe(isTall()) }}>
      {v.level === 'diamant' && <Facets color={v.look.accent2} count={12} seed={21} />}
      <p style={{ ...headStyle(v.look, u * 8), color: v.look.darkInk, opacity: fadeIn(frame, 0) }}>{v.brand.name}</p>
      {v.brand.tagline && <p style={{ ...body(u * 3.2, v.look.darkInk, 600), letterSpacing: '0.2em', textTransform: 'uppercase', opacity: 0.8 * fadeIn(frame, 4), marginTop: u * 1.5 }}>{v.brand.tagline}</p>}
      <div style={{ ...body(u * 4.4, btn.ink, 700), marginTop: u * 7, transform: `scale(${(0.8 + s * 0.2) * pulse})`, opacity: s, background: btn.bg, borderRadius: v.look.font === 'archivo' ? 0 : 999, padding: `${u * 2.6}px ${u * 6}px` }}>
        {v.text.cta}
      </div>
      {v.brand.contact && <p style={{ ...body(u * 3.4, v.look.darkInk, 500), marginTop: u * 4, opacity: fadeIn(frame, 14) }}>{v.brand.contact}</p>}
      {v.aiNote && <p style={{ ...body(u * 2.2, v.look.darkInk, 500), position: 'absolute', bottom: isTall() ? '21%' : '5%', opacity: 0.6 * fadeIn(frame, 10) }}>{v.aiNote}</p>}
      {v.level === 'diamant' && <LightSweep delay={10} duration={len - 12} />}
    </AbsoluteFill>
  );
}
