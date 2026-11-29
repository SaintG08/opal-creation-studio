// Building blocks shared by all scenes: fonts, photo or filmed clip, kinetic words, beat pulse,
// light effects and the transitions of each plan.
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { AbsoluteFill, Img, OffthreadVideo, continueRender, delayRender, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig, Easing } from 'remotion';
import type { FontPair, Level, VideoProps } from './types';

// ---------- fonts (the same pairs as the client's website) ----------
const FONT_FILES: Record<FontPair, [string, string, string, string][]> = {
  fraunces: [['Fraunces', 'fraunces-latin-600-normal.woff2', '600', 'normal']],
  cormorant: [['Cormorant Garamond', 'cormorant-garamond-latin-500-normal.woff2', '500', 'normal'], ['Cormorant Garamond', 'cormorant-garamond-latin-500-italic.woff2', '500', 'italic']],
  archivo: [['Archivo', 'archivo-latin-800-normal.woff2', '800', 'normal']],
};
const BODY: [string, string, string, string][] = [
  ['Montserrat', 'montserrat-latin-400-normal.woff2', '400', 'normal'],
  ['Montserrat', 'montserrat-latin-600-normal.woff2', '600', 'normal'],
  ['Montserrat', 'montserrat-latin-700-normal.woff2', '700', 'normal'],
];
export const HEAD_FAMILY: Record<FontPair, string> = { fraunces: "'Fraunces', Georgia, serif", cormorant: "'Cormorant Garamond', Georgia, serif", archivo: "'Archivo', 'Arial Narrow', sans-serif" };
export const HEAD_WEIGHT: Record<FontPair, number> = { fraunces: 600, cormorant: 500, archivo: 800 };
export const BODY_FAMILY = "'Montserrat', system-ui, sans-serif";

export function useFonts(font: FontPair) {
  const [handle] = useState(() => delayRender('Chargement des polices'));
  useEffect(() => {
    Promise.all([...FONT_FILES[font], ...BODY].map(([family, file, weight, style]) =>
      new FontFace(family, `url(${staticFile(`fonts/${file}`)})`, { weight, style }).load().then((f) => document.fonts.add(f))))
      .then(() => continueRender(handle))
      .catch(() => continueRender(handle)); // a missing font never blocks a render: the fallback font is used
  }, [font, handle]);
}

// ---------- helpers ----------
export const ease = Easing.bezier(0.2, 0.7, 0.2, 1);
export const snap = Easing.bezier(0.7, 0, 0.2, 1);
export const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
export const useEnter = (delay = 0, damping = 16) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: frame - delay, fps, config: { damping, mass: 0.7 } });
};
export const fadeIn = (frame: number, from: number, len = 12) => interpolate(frame, [from, from + len], [0, 1], { ...clamp, easing: ease });
export const useUnit = () => {
  const { width, height } = useVideoConfig();
  return Math.min(width, height) / 100;
};
export const isTall = () => {
  const { width, height } = useVideoConfig();
  return height > width * 1.2;
};
/** A small bump on every beat of the music (Opale, Diamant): 1 → 1.035 → 1. */
export function usePulse(bpm?: number, strength = 0.035) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (!bpm) return 1;
  const beat = (fps * 60) / bpm;
  const phase = (frame % beat) / beat;
  return 1 + strength * Math.exp(-phase * 7);
}

export function headStyle(look: VideoProps['look'], size: number): CSSProperties {
  return {
    fontFamily: HEAD_FAMILY[look.font], fontWeight: HEAD_WEIGHT[look.font], fontSize: size, lineHeight: 1.05,
    letterSpacing: look.font === 'archivo' ? '-0.02em' : '-0.01em', textTransform: look.font === 'archivo' || look.uppercase ? 'uppercase' : 'none',
    fontStyle: look.font === 'cormorant' ? 'italic' : 'normal', margin: 0, textWrap: 'balance' as any,
  };
}

// ---------- photo or clip filmed on site, with a slow steady zoom ----------
export const isClip = (src?: string) => !!src && /\.(mp4|webm|mov)(@[\d.]+)?$/i.test(src);
export function Photo({ src, zoom = 0.12, from = 'center', style }: { src?: string; zoom?: number; from?: 'center' | 'left' | 'right'; style?: CSSProperties }) {
  const frame = useCurrentFrame();
  const { durationInFrames, fps } = useVideoConfig();
  const p = interpolate(frame, [0, durationInFrames], [0, 1], clamp);
  const shift = from === 'left' ? -3 : from === 'right' ? 3 : 0;
  const transform = `scale(${1.02 + zoom * p}) translateX(${shift * p}%)`;
  if (!src) return <AbsoluteFill style={{ background: 'linear-gradient(135deg, #8a7f74, #3d3530)', ...style }} />;
  const fill: CSSProperties = { width: '100%', height: '100%', objectFit: 'cover', transform };
  if (isClip(src)) {
    const [file, start] = src.split('@');
    // the client's footage: muted (our music and voice play), slightly slower zoom so the motion stays natural
    return (
      <AbsoluteFill style={{ overflow: 'hidden', ...style }}>
        <OffthreadVideo src={staticFile(file)} muted startFrom={Math.round(Number(start || 0) * fps)} style={{ ...fill, transform: `scale(${1.02 + zoom * 0.5 * p})` }} />
      </AbsoluteFill>
    );
  }
  return <AbsoluteFill style={{ overflow: 'hidden', ...style }}><Img src={staticFile(src)} style={fill} /></AbsoluteFill>;
}

// ---------- words ----------
// Quartz: the sentence fades in. Opale: each word rises out of a mask (kinetic type).
// Diamant: each word turns in from 3D space.
export function Words({ text, level, delay = 0, style, stagger = 3 }: { text: string; level: Level; delay?: number; style?: CSSProperties; stagger?: number }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (level === 'quartz') {
    const o = fadeIn(frame, delay, 14);
    return <p style={{ ...style, opacity: o, transform: `translateY(${(1 - o) * 20}px)` }}>{text}</p>;
  }
  const words = text.split(/\s+/);
  return (
    <p style={{ ...style, perspective: level === 'diamant' ? 800 : undefined }}>
      {words.map((w, i) => {
        const s = spring({ frame: frame - delay - i * stagger, fps, config: { damping: level === 'diamant' ? 14 : 20, mass: 0.6 } });
        const inner: CSSProperties = level === 'diamant'
          ? { display: 'inline-block', transformOrigin: '50% 100%', transform: `rotateX(${(1 - s) * -85}deg) translateY(${(1 - s) * 30}%) scale(${0.9 + s * 0.1})`, opacity: Math.min(1, s * 1.4) }
          : { display: 'inline-block', transform: `translateY(${(1 - s) * 105}%)` };
        return (
          <span key={i} style={{ display: 'inline-block', overflow: level === 'opale' ? 'hidden' : 'visible', verticalAlign: 'bottom', paddingBottom: '0.08em', marginBottom: '-0.08em', whiteSpace: 'pre' }}>
            <span style={inner}>{w}{i < words.length - 1 ? ' ' : ''}</span>
          </span>
        );
      })}
    </p>
  );
}

/** Opale / Diamant: a bar of colour sweeps in behind a label, then the label appears on it. */
export function Marker({ children, color, delay = 0, style }: { children: ReactNode; color: string; delay?: number; style?: CSSProperties }) {
  const frame = useCurrentFrame();
  const bar = interpolate(frame, [delay, delay + 10], [0, 1], { ...clamp, easing: snap });
  const txt = fadeIn(frame, delay + 6, 8);
  return (
    <span style={{ position: 'relative', display: 'inline-block', ...style }}>
      <span style={{ position: 'absolute', inset: 0, background: color, transform: `scaleX(${bar})`, transformOrigin: 'left', borderRadius: style?.borderRadius }} />
      <span style={{ position: 'relative', opacity: txt }}>{children}</span>
    </span>
  );
}

// ---------- Diamant: light sweeping across the frame, floating facets ----------
export function LightSweep({ delay = 0, color = 'rgba(255,255,255,0.35)', duration = 40 }: { delay?: number; color?: string; duration?: number }) {
  const frame = useCurrentFrame();
  const x = interpolate(frame, [delay, delay + duration], [-60, 160], { ...clamp, easing: ease });
  return <AbsoluteFill style={{ pointerEvents: 'none', background: `linear-gradient(105deg, transparent ${x - 20}%, ${color} ${x}%, transparent ${x + 20}%)`, mixBlendMode: 'screen' }} />;
}

export function Facets({ color, count = 9, seed = 3 }: { color: string; count?: number; seed?: number }) {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  let s = seed;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280), s / 233280);
  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      {Array.from({ length: count }, (_, i) => {
        const x = rnd() * width, y = rnd() * height, size = 30 + rnd() * 90, speed = 0.3 + rnd() * 0.8, rot = rnd() * 360;
        const drift = Math.sin((frame / 30) * speed + i) * 18;
        return (
          <div key={i} style={{
            position: 'absolute', left: x, top: y + drift - frame * speed * 0.6, width: size, height: size,
            transform: `rotate(${rot + frame * speed}deg)`, opacity: 0.15 + rnd() * 0.35,
            background: `linear-gradient(135deg, ${color}, rgba(255,255,255,0.6))`, clipPath: 'polygon(50% 0, 100% 50%, 50% 100%, 0 50%)',
          }} />
        );
      })}
    </AbsoluteFill>
  );
}

// ---------- transitions (how a scene comes in) ----------
// Quartz: fade. Opale: colour wipe, circle reveal, push, zoom blur (in turn).
// Diamant: 3D cube turn, light flash, zoom through (in turn). The scene before simply holds under.
const OPALE_IN = ['wipe', 'circle', 'push', 'zoomblur'] as const;
const DIAMANT_IN = ['cube', 'flash', 'zoomthrough'] as const;

export function Shot({ children, level, len, edge = 12, index = 0, accent = '#000', last = false }: { children: ReactNode; level: Level; len: number; edge?: number; index?: number; accent?: string; last?: boolean }) {
  const frame = useCurrentFrame();
  const { width } = useVideoConfig();
  const p = index === 0 ? 1 : interpolate(frame, [0, edge], [0, 1], { ...clamp, easing: snap });
  const out = last ? interpolate(frame, [len - 12, len], [1, 0], clamp) : 1;
  if (level === 'quartz' || index === 0) {
    return <AbsoluteFill style={{ opacity: Math.min(level === 'quartz' ? p : 1, out) }}>{children}</AbsoluteFill>;
  }
  const kind = level === 'opale' ? OPALE_IN[(index - 1) % OPALE_IN.length] : DIAMANT_IN[(index - 1) % DIAMANT_IN.length];
  switch (kind) {
    case 'wipe': {
      // a panel of the brand colour crosses the frame; the new scene is revealed behind it
      const w = interpolate(frame, [0, edge * 1.6], [0, 1], { ...clamp, easing: snap });
      return (
        <AbsoluteFill style={{ opacity: out }}>
          <AbsoluteFill style={{ clipPath: `inset(0 ${100 - Math.min(100, w * 140)}% 0 0)` }}>{children}</AbsoluteFill>
          <AbsoluteFill style={{ background: accent, transform: `translateX(${-100 + w * 200}%)` }} />
        </AbsoluteFill>
      );
    }
    case 'circle':
      return <AbsoluteFill style={{ opacity: out, clipPath: `circle(${p * 75}% at 50% 55%)` }}>{children}</AbsoluteFill>;
    case 'push':
      return <AbsoluteFill style={{ opacity: out, transform: `translateY(${(1 - p) * 100}%)` }}>{children}</AbsoluteFill>;
    case 'zoomblur':
      return <AbsoluteFill style={{ opacity: Math.min(out, p * 1.6), transform: `scale(${1.35 - p * 0.35})`, filter: `blur(${(1 - p) * 18}px)` }}>{children}</AbsoluteFill>;
    case 'cube':
      // the new scene arrives as the next face of a cube turning in space
      return (
        <AbsoluteFill style={{ perspective: width * 1.6, opacity: out }}>
          <AbsoluteFill style={{ transformOrigin: '0% 50%', transform: `rotateY(${(1 - p) * 88}deg) translateZ(0)`, filter: `brightness(${0.6 + p * 0.4})` }}>{children}</AbsoluteFill>
        </AbsoluteFill>
      );
    case 'flash': {
      const flash = interpolate(frame, [0, edge * 0.5, edge * 1.4], [0, 1, 0], clamp);
      return (
        <AbsoluteFill style={{ opacity: out }}>
          <AbsoluteFill style={{ opacity: Math.min(1, p * 2), transform: `scale(${1.12 - p * 0.12})` }}>{children}</AbsoluteFill>
          <AbsoluteFill style={{ background: `radial-gradient(circle at 60% 40%, #fff 0%, ${accent} 45%, transparent 75%)`, opacity: flash * 0.9, mixBlendMode: 'screen' }} />
        </AbsoluteFill>
      );
    }
    case 'zoomthrough':
    default:
      return <AbsoluteFill style={{ opacity: Math.min(out, p * 1.4), transform: `scale(${0.6 + p * 0.4}) rotate(${(1 - p) * -6}deg)`, filter: `blur(${(1 - p) * 10}px)` }}>{children}</AbsoluteFill>;
  }
}
