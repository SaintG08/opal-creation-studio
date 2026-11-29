// The order of the scenes and their timing. Pure TypeScript (no JSX): used by Remotion (Root, Video)
// and by the render script (node imports it to know the real length before composing the music).
//  · Opale and Diamant cut on the beat of the music (scene lengths rounded to whole beats).
//  · With a voice-over, each scene lasts at least as long as its sentence (+ a short breath).
import type { VideoProps } from './types';

export type Scene = { kind: string; from: number; len: number; extra?: Record<string, any>; voice?: number };
type Step = [kind: string, weight: number, extra?: Record<string, any>];

export const BPM: Record<string, number> = { douce: 88, energique: 116, elegante: 76 };

export function steps(v: VideoProps): Step[] {
  const short = v.seconds <= 8;
  const p = v.photos;
  const hero = v.level === 'diamant' ? 'product' : 'title';
  switch (v.template) {
    case 'promotion':
      return short ? [['price', 0.62, { photo: p[0] }], ['cta', 0.38]]
        : [[v.level === 'diamant' ? 'product' : 'photo', 0.3, { photo: p[0] }], ['price', 0.4, { photo: p[1] || p[0] }], ['cta', 0.3]];
    case 'avant-apres':
      return short ? [['before', 0.7], ['cta', 0.3]] : [['title', 0.22, { photo: v.afterPhoto }], ['before', 0.53], ['cta', 0.25]];
    case 'annonce':
      return [['announce', short ? 0.68 : 0.7], ['cta', short ? 0.32 : 0.3]];
    case 'coulisses':
      return short ? [['montage', 0.7], ['cta', 0.3]]
        : [['intro', 0.12], [v.level === 'diamant' ? 'carousel' : 'montage', 0.63], ['cta', 0.25]];
    case 'presentation':
      return [['intro', 0.09], [hero, 0.15, { photo: p[0] }], ['values', 0.2], [v.level === 'diamant' ? 'carousel' : 'montage', 0.26],
        ...(v.text.quote ? [['quote', 0.12] as Step] : []), ['cta', 0.16]];
    case 'nouveaute':
    default:
      return short ? [[hero, 0.62, { photo: p[0], withSub: true }], ['cta', 0.38]]
        : [['intro', 0.14], [hero, 0.34, { photo: p[0] }], ['detail', 0.26, { photo: p[1] || p[0] }], ['cta', 0.26]];
  }
}

export const overlapOf = (v: VideoProps) => (v.level === 'quartz' ? 10 : v.level === 'opale' ? 12 : 14);

export function timeline(v: VideoProps, fps = 30): { scenes: Scene[]; total: number } {
  const list = steps(v);
  const overlap = overlapOf(v);
  const beat = v.level === 'quartz' ? 0 : (fps * 60) / (v.bpm || BPM.douce);
  const sum = list.reduce((n, s) => n + s[1], 0);
  const wanted = Math.round(v.seconds * fps);
  const usable = wanted + overlap * (list.length - 1);
  // 1. share of the requested length, 2. at least the voice line, 3. on the beat
  const lens = list.map(([, w], i) => {
    let len = (usable * w) / sum;
    const voice = v.voice?.[i];
    if (voice) len = Math.max(len, (voice.dur + 0.45) * fps + overlap);
    if (beat) len = Math.max(beat * 2, Math.round(len / beat) * beat);
    return Math.round(len);
  });
  let at = 0;
  const scenes = list.map(([kind, , extra], i) => {
    const s: Scene = { kind, from: at, len: lens[i], extra, voice: v.voice?.[i] ? i : undefined };
    at += lens[i] - overlap;
    return s;
  });
  const total = at + overlap;
  return { scenes, total };
}
